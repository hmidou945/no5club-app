import { createHash } from "node:crypto";
import { ApiError, apiError, bearer, json, supabase } from "../../lib/supabase-server";
import { syncClaudeMailbox } from "../../lib/claude-mailbox";
import { signedFile } from "../../lib/member-admin-server";
import { validateCreator } from "../../../integrations/claude-desktop/creator-tools.mjs";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    // Integration remains unavailable until deliberately enabled in production.
    if (process.env.CLAUDE_SALES_ENABLED !== "true")
      throw new ApiError(503, "Claude Sales connection is not enabled.");
    const token = bearer(request);
    if (!/^n5claude_[A-Za-z0-9_-]{43}$/.test(token))
      throw new ApiError(401, "Invalid Claude connection.");
    const reader = request.body?.getReader();
    if (!reader) throw new ApiError(400, "Request required.");
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 25000) {
        await reader.cancel();
        throw new ApiError(413, "Request too large.");
      }
      chunks.push(value);
    }
    let payload;
    try {
      payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      throw new ApiError(400, "Invalid request.");
    }
    if (!payload || typeof payload.tool !== "string" ||
        !payload.arguments || typeof payload.arguments !== "object" || Array.isArray(payload.arguments))
      throw new ApiError(400, "Invalid request.");
    if (payload.tool === "search_creators" || payload.tool === "get_creator") {
      const key = request.headers.get("X-N5-Creator-Key") ?? "";
      try {
        if (process.env.CLAUDE_CREATOR_SEARCH_ENABLED !== "true" || !/^n5creator_[A-Za-z0-9_-]{43}$/.test(key))
          throw new ApiError(403, "Creator access denied.");
        try { validateCreator(payload.tool, payload.arguments); }
        catch { throw new ApiError(400, "Invalid Creator filters."); }
        const response = await supabase("/rest/v1/rpc/claude_creator_read", {
          method: "POST", body: JSON.stringify({
            p_token_hash: createHash("sha256").update(token).digest("hex"),
            p_creator_hash: createHash("sha256").update(key).digest("hex"),
            p_tool: payload.tool, p_args: payload.arguments,
          }),
        }, undefined, true);
        if (!response.ok) {
          const failure = await response.json().catch(() => ({}));
          if (failure.code === "42501") throw new ApiError(403, "Creator access denied.");
          throw new ApiError(503, "Creator search unavailable.");
        }
        const matches: (Record<string, unknown> & {photo_path: string | null})[] = await response.json();
        const profiles = await Promise.all(matches.map(async ({photo_path, ...fields}) => ({
          ...fields, photo_url: photo_path ? await signedFile(photo_path) ?? null : null,
        })));
        if (payload.tool === "get_creator") return json({data: profiles[0] ? {...profiles[0], collaboration_history:null} : null});
        return json({data:profiles});
      } catch (error) {
        console.warn("Creator read refused", {tool:payload.tool, timestamp:new Date().toISOString(), count:0});
        throw error;
      }
    }
    const response = await supabase("/rest/v1/rpc/claude_sales_call", {
      method: "POST",
      body: JSON.stringify({
        p_token_hash: createHash("sha256").update(token).digest("hex"),
        p_tool: payload.tool,
        p_args: payload.arguments,
      }),
    }, undefined, true);
    if (!response.ok) {
      const failure = await response.json().catch(() => ({}));
      if (failure.code === "42501") throw new ApiError(403, "Connection or lead access denied.");
      if (["22023", "22P02", "22007", "22008", "23502", "23505", "23514"].includes(failure.code))
        throw new ApiError(400, "Invalid fields, duplicate lead, or contact restriction. Ask a human to check.");
      throw new ApiError(503, "Sales connection temporarily unavailable.");
    }
    const data = await response.json();
    if (["create_draft", "update_draft", "delete_draft", "sync_draft"].includes(payload.tool) && data?.mailbox_pending) {
      let mailbox = "pending";
      if (process.env.CLAUDE_MAILBOX_ENABLED === "true") {
        try {
          if ((await syncClaudeMailbox(data.id)).processed === 1) mailbox = "checked";
        } catch {
          // The CRM operation is already committed. Keep the revision queued.
        }
      }
      if (payload.tool === "sync_draft" && mailbox === "checked") {
        const refreshed = await supabase("/rest/v1/rpc/claude_sales_call", {
          method: "POST",
          body: JSON.stringify({
            p_token_hash: createHash("sha256").update(token).digest("hex"),
            p_tool: payload.tool, p_args: payload.arguments,
          }),
        }, undefined, true);
        if (refreshed.ok) return json({ data: { ...await refreshed.json(), mailbox } });
      }
      return json({ data: { ...data, mailbox } });
    }
    return json({ data });
  } catch (error) {
    return apiError(error);
  }
}

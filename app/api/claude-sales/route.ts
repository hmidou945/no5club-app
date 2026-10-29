import { createHash } from "node:crypto";
import { ApiError, apiError, bearer, json, supabase } from "../../lib/supabase-server";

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
    return json({ data: await response.json() });
  } catch (error) {
    return apiError(error);
  }
}

import { timingSafeEqual } from "node:crypto";
import { ApiError, apiError, bearer, json } from "../../../lib/supabase-server";
import { syncClaudeMailbox } from "../../../lib/claude-mailbox";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const secret = process.env.CLAUDE_MAILBOX_SYNC_SECRET;
    if (!secret || secret.length < 32) throw new ApiError(503, "Draft synchronization is disabled.");
    const provided = Buffer.from(bearer(request));
    const expected = Buffer.from(secret);
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected))
      throw new ApiError(401, "Invalid synchronization credentials.");
    return json(await syncClaudeMailbox());
  } catch (error) {
    return apiError(error);
  }
}

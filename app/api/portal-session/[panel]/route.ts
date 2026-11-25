import { cookies } from "next/headers";
import { ApiError, apiError, json, sameOrigin, supabase } from "../../../lib/supabase-server";

type Context = { params: Promise<{ panel: string }> };

async function handle(request: Request, context: Context) {
  try {
    sameOrigin(request);
    const { panel } = await context.params;
    if (!["admin", "sales"].includes(panel)) throw new ApiError(404, "Unknown panel.");
    const jar = await cookies();
    const name = "n5-" + panel;
    const path = "/api/portal-session/" + panel;
    const options = { path, httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const };
    if (request.method === "DELETE") {
      jar.set(name, "", { ...options, maxAge: 0 });
      return json({ ok: true });
    }
    const input = await request.json();
    let token = input.refresh_token;
    let persistent = input.remember === true;
    let session;
    if (input.restore === true) {
      const saved = jar.get(name)?.value;
      if (!saved) return json({ session: null });
      persistent = saved.startsWith("1.");
      const result = await supabase("/auth/v1/token?grant_type=refresh_token", {
        method: "POST", body: JSON.stringify({ refresh_token: saved.slice(2) }),
      });
      if (!result.ok) {
        if (result.status === 400 || result.status === 401) jar.set(name, "", { ...options, maxAge: 0 });
        throw new ApiError(result.status, "Session could not be restored.");
      }
      session = await result.json();
      token = session.refresh_token;
      delete session.refresh_token;
    }
    if (typeof token !== "string" || !token || token.length > 3000) throw new ApiError(400, "Invalid session.");
    jar.set(name, (persistent ? "1." : "0.") + token, { ...options, ...(persistent ? { maxAge: 30 * 86400 } : {}) });
    return json({ session });
  } catch (error) { return apiError(error); }
}
export const POST = handle;
export const DELETE = handle;

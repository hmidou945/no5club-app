import {
  ApiError,
  apiError,
  bearer,
  database,
  json,
  requireUser,
  sameOrigin,
  supabase,
} from "../../../lib/supabase-server";

export const runtime = "nodejs";
const tables = new Set([
  "sales_profiles",
  "sales_leads",
  "sales_activities",
  "sales_reminders",
  "sales_assignment_history",
  "sales_audit_log",
]);
const functions = new Set([
  "sales_bind_current_profile",
  "sales_claim_lead",
  "sales_reassign_lead",
  "sales_log_activity",
  "sales_complete_reminder",
  "sales_cancel_reminder",
  "sales_reschedule_reminder",
]);

async function handle(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    if (request.method !== "GET") sameOrigin(request);
    const { path } = await context.params;
    const route = path.join("/");
    const auth =
      ["auth/token", "auth/signup"].includes(route) &&
      request.method === "POST";
    const rest =
      path[0] === "rest" &&
      ((path.length === 2 && tables.has(path[1])) ||
        (path.length === 3 && path[1] === "rpc" && functions.has(path[2])));
    if (!auth && !rest) throw new ApiError(404, "Not found.");
    const token = rest ? bearer(request) : undefined;
    if (rest) {
      const { user } = await requireUser(request);
      if (
        user.factors?.some((factor) => factor.status === "verified") &&
        JSON.parse(Buffer.from(token!.split(".")[1], "base64url").toString())
          .aal !== "aal2"
      )
        throw new ApiError(
          403,
          "Please verify your authenticator code.",
          "mfa_required",
        );
    }
    const url = new URL(request.url);
    const body = request.method === "GET" ? undefined : await request.text();
    if (body && body.length > 150000)
      throw new ApiError(413, "Request too large.");
    if (route === "auth/signup") {
      const payload = JSON.parse(body || "{}");
      const email = String(payload.email || "")
        .toLowerCase()
        .trim();
      const [operators, employees] = await Promise.all([
        database<unknown[]>(
          `member_operators?email=eq.${encodeURIComponent(email)}&active=eq.true&select=email`,
        ),
        database<unknown[]>(
          `sales_profiles?email=eq.${encodeURIComponent(email)}&active=eq.true&select=id`,
        ),
      ]);
      if (!operators.length && !employees.length)
        throw new ApiError(
          403,
          "An active employee profile must be created by an administrator first.",
        );
    }
    const upstreamPath = auth
      ? `/auth/v1/${path[1]}`
      : `/rest/v1/${path.slice(1).map(encodeURIComponent).join("/")}`;
    const response = await supabase(
      `${upstreamPath}${url.search}`,
      {
        method: request.method,
        headers: {
          Prefer: request.headers.get("prefer") || "return=representation",
          "Content-Type": "application/json",
        },
        body,
      },
      token,
    );
    const result = await response.text();
    if (!response.ok && auth)
      return json(
        {
          error:
            "Sign-in or account creation failed. Check your details and account confirmation.",
        },
        response.status,
      );
    if (!response.ok && rest)
      return json(
        {
          error: "The operation could not be completed.",
          code: response.status,
        },
        response.status,
      );
    return new Response(result || null, {
      status: response.status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;

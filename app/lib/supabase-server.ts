import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export const SUPABASE_URL =
  process.env.SUPABASE_URL || "https://fotjydzlbfmyqkviywjo.supabase.co";
const publishableKey = () =>
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_OxbF0TcwrFz4eyHqueyPPQ_lgpgBxud";
const secretKey = () => {
  const key =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key)
    throw new ApiError(
      503,
      "The service is temporarily unavailable. Please try again later.",
    );
  return key;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

export type Operator = {
  email: string;
  role: "founder_admin" | "operations";
  auth_user_id?: string;
  active: boolean;
};
export type AuthUser = {
  id: string;
  email?: string;
  factors?: { id: string; factor_type: string; status: string }[];
};

export function bearer(request: Request) {
  const value = request.headers.get("authorization") || "";
  if (!value.startsWith("Bearer ") || value.length > 16000)
    throw new ApiError(401, "Please sign in.");
  return value.slice(7);
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function apiError(error: unknown) {
  if (error instanceof ApiError)
    return json({ error: error.message, code: error.code }, error.status);
  console.error(
    "N5 service error",
    error instanceof Error ? error.name : "UnknownError",
  );
  return json(
    { error: "The service is temporarily unavailable. Please try again." },
    503,
  );
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const host =
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    new URL(request.url).host;
  if (
    new URL(origin).host !== host ||
    !/^https?:$/.test(new URL(origin).protocol)
  )
    throw new ApiError(403, "Request not allowed.");
}

export async function supabase(
  path: string,
  init: RequestInit = {},
  token?: string,
  privileged = false,
) {
  const key = privileged ? secretKey() : publishableKey();
  const headers = new Headers(init.headers);
  headers.set("apikey", key);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  else if (key.startsWith("eyJ")) headers.set("Authorization", `Bearer ${key}`);
  if (typeof init.body === "string" && !headers.has("Content-Type"))
    headers.set("Content-Type", "application/json");
  return fetch(`${SUPABASE_URL}${path}`, {
    ...init,
    headers,
    cache: "no-store",
    signal: init.signal || AbortSignal.timeout(30000),
  });
}

export async function database<T = Record<string, unknown>[]>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await supabase(`/rest/v1/${path}`, init, undefined, true);
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    console.error(
      "N5 database request failed",
      response.status,
      detail.code || "",
    );
    throw new ApiError(
      503,
      "The database is temporarily unavailable. Please try again.",
    );
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}

export async function requireUser(request: Request) {
  const token = bearer(request);
  const response = await supabase("/auth/v1/user", {}, token);
  if (!response.ok)
    throw new ApiError(401, "Your session has expired. Please sign in again.");
  return { token, user: (await response.json()) as AuthUser };
}

export async function requireOperator(
  request: Request,
  founderOnly = false,
  allowMfaSetup = false,
) {
  const { token, user } = await requireUser(request);
  const rows = await database<Operator[]>(
    `member_operators?select=email,role,active,auth_user_id&email=eq.${encodeURIComponent((user.email || "").toLowerCase())}&active=eq.true&limit=1`,
  );
  const operator = rows[0];
  if (!operator || (operator.auth_user_id && operator.auth_user_id !== user.id))
    throw new ApiError(403, "An active member-admin profile is required.");
  if (founderOnly && operator.role !== "founder_admin")
    throw new ApiError(403, "Founder/Admin access is required.");
  if (
    !allowMfaSetup &&
    user.factors?.some((factor) => factor.status === "verified")
  ) {
    let assurance = "";
    try {
      assurance = JSON.parse(
        Buffer.from(token.split(".")[1], "base64url").toString(),
      ).aal;
    } catch {
      /* Supabase has already verified the token. */
    }
    if (assurance !== "aal2")
      throw new ApiError(
        403,
        "Please verify your authenticator code.",
        "mfa_required",
      );
  }
  return { token, user, operator };
}

export async function audit(
  operator: Operator | null,
  action: string,
  form?: string,
  memberId?: string,
  details: Record<string, unknown> = {},
) {
  await database("member_audit_log", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      actor_email: operator?.email || "system",
      actor_role: operator?.role || "system",
      action,
      form,
      member_id: memberId || null,
      details,
    }),
  });
}

export function memberTable(form: string) {
  if (form === "creator") return "creator_applications";
  if (form === "business") return "business_requests";
  throw new ApiError(400, "Invalid member type.");
}

export function uuid(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  )
    throw new ApiError(400, "Invalid record.");
  return value;
}

export function opaqueHash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function verifyCron(request: Request) {
  const expected = process.env.PRIVACY_CRON_SECRET;
  const provided =
    request.headers.get("authorization")?.replace(/^Bearer /, "") || "";
  if (
    !expected ||
    expected.length < 32 ||
    provided.length !== expected.length ||
    !timingSafeEqual(Buffer.from(expected), Buffer.from(provided))
  )
    throw new ApiError(401, "Not authorised.");
}

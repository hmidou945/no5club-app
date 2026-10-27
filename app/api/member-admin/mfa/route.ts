import {
  ApiError,
  apiError,
  audit,
  json,
  requireOperator,
  sameOrigin,
  supabase,
  uuid,
} from "../../../lib/supabase-server";

export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const { user } = await requireOperator(request, false, true);
    return json({
      factors: (user.factors || [])
        .filter((item) => item.factor_type === "totp")
        .map(({ id, status }) => ({ id, status })),
    });
  } catch (error) {
    return apiError(error);
  }
}
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const { user, token, operator } = await requireOperator(
      request,
      false,
      true,
    );
    const body = await request.json();
    if (body.action === "enroll") {
      const verified = user.factors?.some((item) => item.status === "verified");
      if (
        verified &&
        JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString())
          .aal !== "aal2"
      )
        throw new ApiError(403, "Verify your existing authenticator first.");
      const response = await supabase(
        "/auth/v1/factors",
        {
          method: "POST",
          body: JSON.stringify({
            factor_type: "totp",
            friendly_name: `N5 CLUB ${Date.now()}`,
            issuer: "N5 CLUB",
          }),
        },
        token,
      );
      if (!response.ok)
        throw new ApiError(
          400,
          "Authenticator setup is unavailable. Please retry or contact the founder.",
        );
      const result = await response.json();
      await audit(operator, "begin_mfa_enrollment");
      const qr = result.totp?.qr_code;
      if (qr?.startsWith("<svg"))
        result.totp.qr_code = `data:image/svg+xml;base64,${Buffer.from(qr).toString("base64")}`;
      return json(result);
    }
    if (body.action !== "verify" || !/^\d{6}$/.test(String(body.code || "")))
      throw new ApiError(400, "Enter the six-digit authenticator code.");
    const factor = uuid(body.factorId);
    if (!user.factors?.some((item) => item.id === factor))
      throw new ApiError(
        403,
        "This authenticator does not belong to your account.",
      );
    const challenge = await supabase(
      `/auth/v1/factors/${factor}/challenge`,
      { method: "POST", body: "{}" },
      token,
    );
    if (!challenge.ok)
      throw new ApiError(400, "Could not start verification. Please retry.");
    const { id } = await challenge.json();
    const response = await supabase(
      `/auth/v1/factors/${factor}/verify`,
      {
        method: "POST",
        body: JSON.stringify({ challenge_id: id, code: body.code }),
      },
      token,
    );
    if (!response.ok)
      throw new ApiError(400, "The authenticator code is invalid or expired.");
    await audit(operator, "verify_mfa");
    return json(await response.json());
  } catch (error) {
    return apiError(error);
  }
}

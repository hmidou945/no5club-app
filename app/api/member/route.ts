import {
  ApiError,
  apiError,
  database,
  json,
  opaqueHash,
  sameOrigin,
} from "../../lib/supabase-server";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const body = await request.json();
    if (
      typeof body.token !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(body.token)
    )
      throw new ApiError(400, "This review link is invalid or expired.");
    const hash = opaqueHash(body.token);
    const tokens = await database<{ form: string }[]>(
      `member_privacy_tokens?select=form&token_hash=eq.${hash}&used_at=is.null&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&limit=1`,
    );
    if (!tokens.length)
      throw new ApiError(
        400,
        "This review link is invalid or expired. Contact contact@n5club.ae for a new link.",
      );
    const settings = await database<{ policy_version: string }[]>(
      "member_privacy_settings?select=policy_version&id=eq.true",
    );
    if (body.action === "preview")
      return json({
        form: tokens[0].form,
        policyVersion: settings[0].policy_version,
      });
    if (
      !["confirm", "withdraw_contact", "withdraw_privacy"].includes(body.action)
    )
      throw new ApiError(400, "Invalid request.");
    if (
      body.action === "confirm" &&
      (body.consent?.privacy !== true ||
        body.policyVersion !== settings[0].policy_version ||
        (tokens[0].form === "creator" && body.consent?.adult !== true))
    )
      throw new ApiError(
        400,
        "Please confirm the required privacy and age choices.",
      );
    await database("rpc/member_apply_privacy_choice", {
      method: "POST",
      body: JSON.stringify({
        p_hash: hash,
        p_action: body.action,
        p_version: body.policyVersion || null,
        p_contact: body.consent?.contact === true,
        p_adult: body.consent?.adult === true,
      }),
    });
    return json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}

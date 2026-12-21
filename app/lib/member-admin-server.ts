import "server-only";
import { randomBytes } from "node:crypto";
import {
  ApiError,
  database,
  opaqueHash,
  supabase,
  SUPABASE_URL,
} from "./supabase-server";

export type MemberRecord = Record<string, unknown> & { id: string };

export function memberFiles(member: MemberRecord) {
  const insights =
    member.insights && typeof member.insights === "object"
      ? (member.insights as Record<string, unknown>)
      : {};
  return [
    ...new Set(
      [
        member.profile_photo_path,
        member.rate_card_path,
        insights.rate_card_path,
        ...(Array.isArray(member.insight_file_paths)
          ? member.insight_file_paths
          : []),
        ...(Array.isArray(insights.insight_file_paths)
          ? insights.insight_file_paths
          : []),
      ].filter(
        (value): value is string =>
          typeof value === "string" &&
          /^(profile-photos|insight-files|rate-cards)\//.test(value) &&
          !value.includes(".."),
      ),
    ),
  ];
}

export async function signedFile(path: string, expiresIn = 300) {
  const response = await supabase(
    `/storage/v1/object/sign/creator-uploads/${path.split("/").map(encodeURIComponent).join("/")}`,
    { method: "POST", body: JSON.stringify({ expiresIn }) },
    undefined,
    true,
  );
  if (!response.ok) return undefined;
  const result = await response.json();
  const signed = result.signedURL || result.signedUrl;
  if (typeof signed !== "string") return undefined;
  if (signed.startsWith("/storage/v1/")) return `${SUPABASE_URL}${signed}`;
  if (signed.startsWith("/")) return `${SUPABASE_URL}/storage/v1${signed}`;
  if (signed.startsWith(`${SUPABASE_URL}/storage/v1/`)) return signed;
  return undefined;
}

export async function withFiles(member: MemberRecord) {
  const photoPath =
    typeof member.profile_photo_path === "string"
      ? member.profile_photo_path
      : "";
  return {
    ...member,
    profile_photo_url: photoPath ? await signedFile(photoPath) : undefined,
  };
}

export async function removeFiles(paths: string[]) {
  if (!paths.length) return;
  const response = await supabase(
    "/storage/v1/object/creator-uploads",
    { method: "DELETE", body: JSON.stringify({ prefixes: paths }) },
    undefined,
    true,
  );
  if (!response.ok)
    throw new ApiError(
      503,
      "The files could not be deleted. The member record has been kept; please retry.",
    );
}

export async function reviewToken(
  form: string,
  memberId: string,
  purpose: "review" | "retention",
) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + 45 * 86400000).toISOString();
  await database("member_privacy_tokens", {
    method: "POST",
    body: JSON.stringify({
      form,
      member_id: memberId,
      purpose,
      token_hash: opaqueHash(token),
      expires_at: expires,
    }),
  });
  return token;
}

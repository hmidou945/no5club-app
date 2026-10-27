import { randomUUID } from "node:crypto";
import { PRIVACY_POLICY_VERSION, isAdultDate } from "../../lib/privacy";
import {
  ApiError,
  apiError,
  database,
  json,
  opaqueHash,
  sameOrigin,
  supabase,
  uuid,
} from "../../lib/supabase-server";

export const runtime = "nodejs";
const creatorFields = new Set([
  "first_name",
  "last_name",
  "email",
  "phone",
  "date_of_birth",
  "location",
  "nationality",
  "cultural_background",
  "languages",
  "creator_types",
  "interests",
  "platforms",
  "social_handles",
  "followers",
  "insights",
  "collaboration_types",
  "advertiser_permit_number",
  "advertiser_permit_expiry",
]);
const businessFields = new Set([
  "company_name",
  "contact_name",
  "email",
  "phone",
  "category",
  "needs",
  "budget",
  "notes",
]);
const imageTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);
let uploadsInProgress = 0;

async function readForm(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data"))
    throw new ApiError(400, "Invalid form data.");
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "No form data received.");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    bytes += chunk.value.length;
    if (bytes > 48 * 1024 * 1024) {
      await reader.cancel();
      throw new ApiError(413, "The total upload is too large.");
    }
    chunks.push(chunk.value);
  }
  return new Response(Buffer.concat(chunks), {
    headers: { "Content-Type": request.headers.get("content-type")! },
  }).formData();
}

async function upload(file: File, folder: string, id: string, paths: string[]) {
  if (file.size === 0 || file.size > 12 * 1024 * 1024)
    throw new ApiError(400, "Each upload must be between 1 byte and 12 MB.");
  const extension =
    imageTypes.get(file.type) ||
    (file.type === "application/pdf" && folder !== "profile-photos"
      ? "pdf"
      : "");
  if (!extension)
    throw new ApiError(
      400,
      "Use JPG, PNG or WEBP images, or a PDF rate card/insights file.",
    );
  const bytes = Buffer.from(await file.arrayBuffer());
  const valid =
    extension === "png"
      ? bytes
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : extension === "jpg"
        ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
        : extension === "webp"
          ? bytes.subarray(0, 4).toString() === "RIFF" &&
            bytes.subarray(8, 12).toString() === "WEBP"
          : bytes.subarray(0, 5).toString() === "%PDF-";
  if (!valid)
    throw new ApiError(400, "The file format does not match its content.");
  const path = `${folder}/${id}/${randomUUID()}.${extension}`;
  const response = await supabase(
    `/storage/v1/object/creator-uploads/${path}`,
    {
      method: "POST",
      headers: { "Content-Type": file.type, "x-upsert": "false" },
      body: bytes,
    },
    undefined,
    true,
  );
  if (!response.ok)
    throw new ApiError(
      503,
      "The file could not be uploaded. Your answers have been kept; please try again.",
    );
  paths.push(path);
  return path;
}

export async function POST(request: Request) {
  if (uploadsInProgress >= 4)
    return json(
      { error: "The upload service is busy. Please try again shortly." },
      503,
    );
  uploadsInProgress++;
  const uploaded: string[] = [];
  try {
    sameOrigin(request);
    const size = Number(request.headers.get("content-length") || 0);
    if (size > 48 * 1024 * 1024)
      throw new ApiError(413, "The total upload is too large.");
    const data = await readForm(request);
    const metadata = String(data.get("metadata") || "");
    if (metadata.length > 100000)
      throw new ApiError(413, "The form is too large.");
    const input = JSON.parse(metadata || "{}");
    const form = input.form;
    if (form !== "creator" && form !== "business")
      throw new ApiError(400, "Invalid registration type.");
    if (
      input.consent?.privacy !== true ||
      input.policyVersion !== PRIVACY_POLICY_VERSION
    )
      throw new ApiError(
        400,
        "Please read and accept the current Privacy Policy.",
      );
    if (form === "creator" && input.consent?.adult !== true)
      throw new ApiError(400, "Please confirm you are 18 years or older.");
    const allowed = form === "creator" ? creatorFields : businessFields;
    const raw = input.payload;
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw new ApiError(400, "Invalid registration.");
    const payload: Record<string, unknown> = Object.fromEntries(
      Object.entries(raw).filter(([key]) => allowed.has(key)),
    );
    for (const [key, value] of Object.entries(payload)) {
      if (typeof value === "string") {
        if (value.length > (key === "notes" ? 6000 : 500))
          throw new ApiError(400, "A form field is too long.");
        payload[key] = value.trim();
      }
    }
    if (
      typeof payload.email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)
    )
      throw new ApiError(400, "Please enter a valid email address.");
    if (
      typeof payload.phone !== "string" ||
      payload.phone.replace(/\D/g, "").length < 7
    )
      throw new ApiError(400, "Please enter a valid phone number.");
    const required =
      form === "creator"
        ? [
            "first_name",
            "last_name",
            "date_of_birth",
            "nationality",
            "location",
          ]
        : ["company_name", "contact_name", "budget"];
    if (
      required.some(
        (field) =>
          typeof payload[field] !== "string" || !String(payload[field]).trim(),
      )
    )
      throw new ApiError(400, "Please complete the required fields.");
    if (form === "creator" && !isAdultDate(String(payload.date_of_birth)))
      throw new ApiError(400, "N°5 CLUB is only for people aged 18 or older.");
    if (form === "creator") {
      const backgrounds = payload.cultural_background;
      if (
        !Array.isArray(backgrounds) ||
        backgrounds.some(
          (value) => typeof value !== "string" || value.length > 80,
        )
      )
        throw new ApiError(400, "Invalid cultural background selection.");
      const sensitiveBackground = backgrounds.some(
        (value) => value !== "Prefer not to say",
      );
      if (backgrounds.includes("Prefer not to say") && backgrounds.length > 1)
        throw new ApiError(
          400,
          "Choose a cultural background or Prefer not to say.",
        );
      if (sensitiveBackground && input.culturalConsent !== true)
        throw new ApiError(
          400,
          "Please confirm cultural-background consent, or leave that optional field blank.",
        );
      payload.consent_cultural_background =
        sensitiveBackground && input.culturalConsent === true;
      if (
        payload.advertiser_permit_expiry &&
        !/^\d{4}-\d{2}-\d{2}$/.test(String(payload.advertiser_permit_expiry))
      )
        throw new ApiError(400, "Please enter a valid permit expiry date.");
      if (!payload.advertiser_permit_expiry)
        payload.advertiser_permit_expiry = null;
    }
    const policy = await database<{ policy_version: string }[]>(
      "member_privacy_settings?select=policy_version&id=eq.true",
    );
    if (policy[0]?.policy_version !== PRIVACY_POLICY_VERSION)
      throw new ApiError(
        409,
        "The Privacy Policy has changed. Please refresh the policy and confirm it again.",
        "policy_changed",
      );
    const requestHash = opaqueHash(
      `${request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"}:${new Date().toISOString().slice(0, 13)}`,
    );
    const permitted = await database<boolean>("rpc/member_allow_registration", {
      method: "POST",
      body: JSON.stringify({ p_hash: requestHash }),
    });
    if (!permitted)
      throw new ApiError(429, "Too many submissions. Please try again later.");
    const id = uuid(input.submissionId);
    const table =
      form === "creator" ? "creator_applications" : "business_requests";
    const existing = await database<{ id: string }[]>(
      `${table}?select=id&id=eq.${id}&limit=1`,
    );
    if (existing.length) return json({ ok: true });
    if (form === "creator") {
      const photo = data.get("profilePhoto");
      if (!(photo instanceof File))
        throw new ApiError(400, "Please upload a profile photo.");
      const insights = data.getAll("insightFiles");
      if (
        insights.length > 8 ||
        insights.some((file) => !(file instanceof File))
      )
        throw new ApiError(400, "Upload no more than 8 insights files.");
      payload.profile_photo_path = await upload(
        photo,
        "profile-photos",
        id,
        uploaded,
      );
      const insightPaths: string[] = [];
      for (const file of insights)
        insightPaths.push(
          await upload(file as File, "insight-files", id, uploaded),
        );
      const rateCard = data.get("rateCard");
      const ratePath =
        rateCard instanceof File
          ? await upload(rateCard, "rate-cards", id, uploaded)
          : null;
      payload.insight_file_paths = insightPaths;
      payload.rate_card_path = ratePath;
      const insightsPayload =
        payload.insights &&
        typeof payload.insights === "object" &&
        !Array.isArray(payload.insights)
          ? (payload.insights as Record<string, unknown>)
          : {};
      payload.insights = {
        ...insightsPayload,
        insight_file_paths: insightPaths,
        rate_card_path: ratePath,
      };
    }
    Object.assign(payload, {
      id,
      consent_privacy: true,
      consent_contact: form === "creator" && input.consent.contact === true,
      age_confirmed_18: form === "creator" ? true : null,
      privacy_policy_version: PRIVACY_POLICY_VERSION,
      registration_state: "complete",
    });
    await database(table, {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify(payload),
    });
    return json({ ok: true }, 201);
  } catch (error) {
    if (uploaded.length) {
      try {
        const cleanup = await supabase(
          "/storage/v1/object/creator-uploads",
          { method: "DELETE", body: JSON.stringify({ prefixes: uploaded }) },
          undefined,
          true,
        );
        if (!cleanup.ok)
          await database("member_file_deletions", {
            method: "POST",
            headers: { Prefer: "resolution=ignore-duplicates" },
            body: JSON.stringify(
              uploaded.map((object_path) => ({ object_path })),
            ),
          });
      } catch {
        console.error("N5 upload cleanup queued or awaiting orphan cleanup");
      }
    }
    if (error instanceof SyntaxError)
      return json({ error: "Invalid form data." }, 400);
    return apiError(error);
  } finally {
    uploadsInProgress--;
  }
}

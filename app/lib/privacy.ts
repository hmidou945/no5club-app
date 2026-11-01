// Unique acceptance revision; the supplied public document is labelled 1.0.
export const PRIVACY_POLICY_VERSION = "1.0-2026-11-01-collaboration-content-ai";
export const PRIVACY_EFFECTIVE_DATE = "26 October 2026";
export const PURPOSE_NOTE = "Used to match you with suitable collaborations.";

export type ConsentChoices = {
  privacy: boolean;
  contact: boolean;
  adult: boolean;
};

export const emptyConsent = (): ConsentChoices => ({
  privacy: false,
  contact: false,
  adult: false,
});

export function isAdultDate(value: string, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const birth = new Date(`${value}T00:00:00Z`);
  if (
    !Number.isFinite(birth.getTime()) ||
    birth.toISOString().slice(0, 10) !== value
  )
    return false;
  const cutoff = new Date(
    Date.UTC(now.getUTCFullYear() - 18, now.getUTCMonth(), now.getUTCDate()),
  );
  return birth <= cutoff && birth.getUTCFullYear() >= 1900;
}

export const sensitiveMemberFields = [
  "date_of_birth",
  "nationality",
  "cultural_background",
] as const;

export const creatorExportFields = [
  "id",
  "created_at",
  "first_name",
  "last_name",
  "email",
  "phone",
  "location",
  "creator_types",
  "interests",
  "platforms",
  "social_handles",
  "followers",
  "languages",
  "collaboration_types",
  "status",
  "consent_privacy",
  "consent_contact",
  "privacy_policy_version",
  "consented_at",
  "advertiser_permit_number",
  "advertiser_permit_expiry",
  "date_of_birth",
  "nationality",
  "cultural_background",
] as const;

export const businessExportFields = [
  "id",
  "created_at",
  "company_name",
  "contact_name",
  "email",
  "phone",
  "category",
  "needs",
  "budget",
  "notes",
  "status",
  "consent_privacy",
  "privacy_policy_version",
  "consented_at",
] as const;

export function csvCell(value: unknown) {
  let text =
    value == null
      ? ""
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
  // Prevent spreadsheet software from interpreting member-supplied values as formulas.
  if (/^[\s]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

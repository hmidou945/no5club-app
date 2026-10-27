import {
  creatorExportFields,
  businessExportFields,
  csvCell,
  sensitiveMemberFields,
  isAdultDate,
} from "../../../lib/privacy";
import {
  memberFiles,
  removeFiles,
  reviewToken,
  signedFile,
  withFiles,
  type MemberRecord,
} from "../../../lib/member-admin-server";
import {
  ApiError,
  apiError,
  audit,
  database,
  json,
  memberTable,
  requireOperator,
  sameOrigin,
  supabase,
  uuid,
} from "../../../lib/supabase-server";
import { zipSync, strToU8 } from "fflate";
import {
  emailConfigured,
  runPrivacyRetention,
  sendEmailTest,
} from "../../../lib/retention-server";

export const runtime = "nodejs";
const creatorColumns = [
  "id",
  "created_at",
  "first_name",
  "last_name",
  "email",
  "phone",
  "location",
  "languages",
  "creator_types",
  "interests",
  "platforms",
  "social_handles",
  "followers",
  "insights",
  "collaboration_types",
  "profile_photo_path",
  "insight_file_paths",
  "rate_card_path",
  "status",
  "internal_notes",
  "advertiser_permit_number",
  "advertiser_permit_expiry",
  "consent_privacy",
  "consent_contact",
  "privacy_policy_version",
  "consented_at",
  "age_confirmed_18",
  "registration_state",
  "last_member_activity_at",
  "retention_reminded_at",
];
const editable = [
  "first_name",
  "last_name",
  "email",
  "phone",
  "location",
  "languages",
  "creator_types",
  "interests",
  "platforms",
  "social_handles",
  "followers",
  "insights",
  "collaboration_types",
  "status",
  "internal_notes",
  "advertiser_permit_number",
  "advertiser_permit_expiry",
  "company_name",
  "contact_name",
  "category",
  "needs",
  "budget",
  "notes",
  "date_of_birth",
  "nationality",
  "cultural_background",
];
const statuses = [
  "new",
  "reviewed",
  "shortlisted",
  "contacted",
  "accepted",
  "rejected",
];

export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    const { operator, user } = await requireOperator(request);
    const { path } = await context.params;
    if (path.join("/") === "session")
      return json({ operator, user: { id: user.id, email: user.email } });
    if (path.join("/") !== "dashboard") throw new ApiError(404, "Not found.");
    const select =
      operator.role === "founder_admin" ? "*" : creatorColumns.join(",");
    const [creators, businesses, tasks, operators, logs] = await Promise.all([
      database<MemberRecord[]>(
        `creator_applications?select=${select}&order=created_at.desc`,
      ),
      database<MemberRecord[]>(
        "business_requests?select=*&order=created_at.desc",
      ),
      database("member_privacy_tasks?status=eq.pending&order=created_at.asc"),
      operator.role === "founder_admin"
        ? database("member_operators?select=email,role,active&order=email")
        : [],
      operator.role === "founder_admin"
        ? database("member_audit_log?select=*&order=created_at.desc&limit=100")
        : [],
    ]);
    await audit(operator, "read_member_list", undefined, undefined, {
      creator_ids: creators.map((item) => item.id),
      business_ids: businesses.map((item) => item.id),
    });
    return json({
      operator,
      creators: await Promise.all(creators.map(withFiles)),
      businesses,
      tasks,
      operators,
      audit: logs,
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    sameOrigin(request);
    const { operator } = await requireOperator(request);
    const { path } = await context.params;
    if (path.join("/") !== "action") throw new ApiError(404, "Not found.");
    const raw = await request.text();
    if (raw.length > 100000) throw new ApiError(413, "Request too large.");
    const body = JSON.parse(raw);
    const founder = operator.role === "founder_admin";
    if (body.action === "maintenance_status") {
      if (!founder)
        throw new ApiError(403, "Founder/Admin access is required.");
      const jobs = await database(
        "member_privacy_job?select=last_completed_at,last_result&id=eq.true",
      );
      return json({
        emailConfigured: emailConfigured(),
        automaticRetentionEnabled: process.env.PRIVACY_CRON_ENABLED === "true",
        jobs,
      });
    }
    if (body.action === "retention_preview") {
      if (!founder)
        throw new ApiError(403, "Founder/Admin access is required.");
      return json(await runPrivacyRetention(false));
    }
    if (body.action === "email_test") {
      if (!founder)
        throw new ApiError(403, "Founder/Admin access is required.");
      const recipient = String(body.recipient || "").trim().toLowerCase();
      if (
        body.confirm !== true ||
        recipient.length > 254 ||
        !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(recipient)
      )
        throw new ApiError(400, "Confirm a valid test recipient.");
      if (!emailConfigured())
        throw new ApiError(503, "The private SMTP configuration is incomplete.");
      const recent = await database<unknown[]>(
        `member_audit_log?select=id&actor_email=eq.${encodeURIComponent(operator.email)}&action=eq.email_test_requested&created_at=gt.${encodeURIComponent(new Date(Date.now() - 60000).toISOString())}&limit=1`,
      );
      if (recent.length)
        throw new ApiError(429, "Please wait one minute before another email test.");
      await audit(operator, "email_test_requested", undefined, undefined, { recipient });
      await sendEmailTest(recipient);
      try {
        await audit(operator, "email_test_accepted", undefined, undefined, { recipient });
      } catch {
        console.error("N5 email test result log unavailable");
      }
      return json({ accepted: true });
    }
    if (body.action === "set_operator") {
      if (!founder)
        throw new ApiError(403, "Founder/Admin access is required.");
      const email = String(body.email || "")
        .trim()
        .toLowerCase();
      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !["founder_admin", "operations"].includes(body.role) ||
        typeof body.active !== "boolean"
      )
        throw new ApiError(400, "Invalid operator profile.");
      if (
        email === operator.email &&
        (body.role !== "founder_admin" || !body.active)
      )
        throw new ApiError(
          400,
          "You cannot remove your own Founder/Admin access.",
        );
      await audit(operator, "change_operator_access", undefined, undefined, {
        email,
        role: body.role,
        active: body.active,
      });
      await database("member_operators?on_conflict=email", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({ email, role: body.role, active: body.active }),
      });
      return json({ ok: true });
    }
    if (body.action === "complete_task") {
      const id = uuid(body.taskId);
      await audit(
        operator,
        "complete_external_privacy_task",
        undefined,
        undefined,
        { task_id: id },
      );
      await database(`member_privacy_tasks?id=eq.${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: "completed",
          completed_at: new Date().toISOString(),
          completed_by: operator.email,
        }),
      });
      return json({ ok: true });
    }
    const form = String(body.form || "");
    const table = memberTable(form);
    if (body.action === "export_csv") {
      const allowed =
        form === "creator"
          ? ([...creatorExportFields] as string[])
          : ([...businessExportFields] as string[]);
      const fields: string[] = Array.isArray(body.fields)
        ? body.fields.filter(
            (field: unknown): field is string =>
              typeof field === "string" &&
              allowed.includes(field) &&
              (founder ||
                !(sensitiveMemberFields as readonly string[]).includes(field)),
          )
        : [];
      if (!fields.length || fields.length !== body.fields.length)
        throw new ApiError(400, "Select valid export fields.");
      const ids = Array.isArray(body.ids) ? body.ids.map(uuid) : [];
      if (ids.length === 0 || ids.length > 1000)
        throw new ApiError(400, "Select between 1 and 1000 members.");
      const rows = await database<MemberRecord[]>(
        `${table}?select=${fields.join(",")}&id=in.(${ids.join(",")})&order=created_at.desc`,
      );
      await audit(operator, "export_csv", form, undefined, {
        fields,
        member_ids: ids,
        count: rows.length,
      });
      const csv = [
        fields.map(csvCell).join(","),
        ...rows.map((row) =>
          fields.map((field) => csvCell(row[field])).join(","),
        ),
      ].join("\r\n");
      return new Response("\uFEFF" + csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="n5club-${form}-${new Date().toISOString().slice(0, 10)}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }
    const id = uuid(body.id);
    const rows = await database<MemberRecord[]>(`${table}?id=eq.${id}&limit=1`);
    const member = rows[0];
    if (!member) throw new ApiError(404, "Member not found.");
    if (body.action === "file_url") {
      if (
        form !== "creator" ||
        typeof body.path !== "string" ||
        !memberFiles(member).includes(body.path)
      )
        throw new ApiError(
          403,
          "This file does not belong to the selected member.",
        );
      await audit(operator, "open_member_file", form, id, {
        object_path: body.path,
      });
      const url = await signedFile(body.path);
      if (!url) throw new ApiError(503, "The file is temporarily unavailable.");
      return json({ url, expiresIn: 300 });
    }
    if (body.action === "view") {
      await audit(operator, "view_member", form, id);
      return json({ ok: true });
    }
    if (body.action === "update") {
      const patch = body.patch;
      if (
        !patch ||
        typeof patch !== "object" ||
        Array.isArray(patch) ||
        Object.keys(patch).some(
          (field) =>
            !editable.includes(field) ||
            (!founder &&
              (sensitiveMemberFields as readonly string[]).includes(field)),
        )
      )
        throw new ApiError(403, "Some fields cannot be edited with your role.");
      if (patch.status && !statuses.includes(patch.status))
        throw new ApiError(400, "Invalid status.");
      if (patch.date_of_birth && !isAdultDate(patch.date_of_birth))
        throw new ApiError(400, "The creator must be 18 years or older.");
      if (
        patch.cultural_background &&
        !member.consent_cultural_background &&
        patch.cultural_background.some(
          (value: string) => value !== "Prefer not to say",
        )
      )
        throw new ApiError(
          400,
          "The member must explicitly consent before cultural background is recorded.",
        );
      for (const value of Object.values(patch))
        if (typeof value === "string" && value.length > 10000)
          throw new ApiError(400, "A field is too long.");
      await audit(operator, "edit_member", form, id, {
        fields: Object.keys(patch),
      });
      await database(`${table}?id=eq.${id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      return json({ ok: true });
    }
    if (
      body.action === "withdraw_contact" ||
      body.action === "withdraw_cultural"
    ) {
      const patch =
        body.action === "withdraw_contact"
          ? { consent_contact: false }
          : form === "creator"
            ? { cultural_background: [], consent_cultural_background: false }
            : null;
      if (!patch) throw new ApiError(400, "Not applicable.");
      await audit(operator, body.action, form, id);
      await database(`${table}?id=eq.${id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      return json({ ok: true });
    }
    if (body.action === "individual_export") {
      if (!founder)
        throw new ApiError(
          403,
          "Founder/Admin access is required for a complete personal-data export.",
        );
      const consents = await database(
        `member_consent_records?form=eq.${form}&member_id=eq.${id}&order=recorded_at`,
      );
      await audit(operator, "export_individual", form, id);
      const files: Record<string, Uint8Array> = {};
      const manifest: Record<string, string> = {};
      let bytes = 0;
      for (const [index, path] of memberFiles(member).entries()) {
        const response = await supabase(
          `/storage/v1/object/authenticated/creator-uploads/${path.split("/").map(encodeURIComponent).join("/")}`,
          {},
          undefined,
          true,
        );
        if (!response.ok)
          throw new ApiError(
            503,
            "A member file is unavailable. Please retry the complete export.",
          );
        bytes += Number(response.headers.get("content-length") || 0);
        if (bytes > 128 * 1024 * 1024)
          throw new ApiError(
            413,
            "The files exceed the archive size limit. Download the supporting files individually.",
          );
        const buffer = new Uint8Array(await response.arrayBuffer());
        if (
          buffer.length +
            Object.values(files).reduce(
              (total, file) => total + file.length,
              0,
            ) >
          128 * 1024 * 1024
        )
          throw new ApiError(
            413,
            "The archive is too large. Download the files individually.",
          );
        const name = `files/${index + 1}-${path
          .split("/")
          .at(-1)!
          .replace(/[^a-zA-Z0-9_.-]/g, "_")}`;
        files[name] = buffer;
        manifest[path] = name;
      }
      files["member.json"] = strToU8(
        JSON.stringify({ member, consents, files: manifest }, null, 2),
      );
      return new Response(zipSync(files, { level: 0 }) as BodyInit, {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="n5club-member-${id}.zip"`,
          "Cache-Control": "no-store",
        },
      });
    }
    if (body.action === "delete") {
      if (!founder || body.confirm !== "DELETE")
        throw new ApiError(
          403,
          "Founder/Admin access and deletion confirmation are required.",
        );
      await audit(operator, "delete_member_requested", form, id);
      await removeFiles(memberFiles(member));
      await database(`${table}?id=eq.${id}`, { method: "DELETE" });
      await audit(operator, "delete_member_completed", form, id);
      return json({ ok: true });
    }
    if (body.action === "review_link") {
      if (!founder)
        throw new ApiError(403, "Founder/Admin access is required.");
      const purpose = body.purpose === "retention" ? "retention" : "review";
      const token = await reviewToken(form, id, purpose);
      await audit(operator, "create_member_review_link", form, id, { purpose });
      return json({
        url: `https://n5club.ae/membership#token=${token}`,
        email: member.email,
      });
    }
    if (body.action === "reminder_sent") {
      if (!founder || body.confirm !== true)
        throw new ApiError(
          403,
          "Confirm that the reminder email was actually sent.",
        );
      await audit(operator, "confirm_retention_email_sent", form, id);
      await database(`${table}?id=eq.${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          retention_reminded_at: new Date().toISOString(),
        }),
      });
      return json({ ok: true });
    }
    throw new ApiError(400, "Unknown action.");
  } catch (error) {
    return apiError(error);
  }
}

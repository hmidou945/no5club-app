import "server-only";
import nodemailer from "nodemailer";
import { audit, database, ApiError } from "./supabase-server";
import {
  memberFiles,
  removeFiles,
  reviewToken,
  type MemberRecord,
} from "./member-admin-server";

export function emailConfigured() {
  return Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD,
  );
}
export function monthsBefore(months: number, now = new Date()) {
  const result = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, 1),
  );
  const last = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(now.getUTCDate(), last));
  return result.toISOString();
}

function smtpTransport() {
  if (!emailConfigured())
    throw new ApiError(
      503,
      "Configure Hostinger SMTP before automatic reminders can run.",
    );
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 465),
    secure: Number(process.env.SMTP_PORT || 465) === 465,
    requireTLS: Number(process.env.SMTP_PORT || 465) !== 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
    connectionTimeout: 15000,
    socketTimeout: 20000,
  });
}

export async function sendEmailTest(recipient: string) {
  const transport = smtpTransport();
  try {
    const result = await transport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: recipient,
      subject: "N5 CLUB - Email delivery test",
      text: "This is the single email delivery test requested by the N5 CLUB administrator. No member data is included and automatic reminders have not been enabled.\n\nN5 CLUB\nhttps://n5club.ae/privacy",
    });
    if (!result.accepted?.length)
      throw new ApiError(503, "The mail server did not accept the test email.");
  } catch (failure) {
    if (failure instanceof ApiError) throw failure;
    const code = (failure as { code?: string }).code;
    throw new ApiError(
      503,
      code === "EAUTH"
        ? "SMTP authentication failed. Check the private mailbox password in Hostinger."
        : "The email test could not be confirmed. Check delivery before trying again.",
    );
  } finally {
    transport.close();
  }
}

async function sendReminder(
  member: MemberRecord,
  form: string,
  purpose: "review" | "retention",
) {
  const transport = smtpTransport();
  const token = await reviewToken(form, member.id, purpose);
  const link = `https://n5club.ae/membership#token=${token}`;
  try {
    await transport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: String(member.email),
      subject:
        purpose === "retention"
          ? "N°5 CLUB membership reminder"
          : "N°5 CLUB Privacy Policy confirmation",
      text:
        purpose === "retention"
          ? `Your N°5 CLUB profile has been inactive. Inactive creator profiles are deleted after 24 months and no earlier than 30 days after this reminder. To keep your membership active, review your choices here:\n\n${link}\n\nYou can request a copy, correction or deletion of your data at contact@n5club.ae.\n\nN°5 CLUB\nhttps://n5club.ae/privacy`
          : `Please read the current N°5 CLUB Privacy Policy and confirm your membership choices here:\n\n${link}\n\nContacting you about collaborations remains optional.\n\nFor help, or to request a copy, correction or deletion of your data, email contact@n5club.ae.\n\nhttps://n5club.ae/privacy`,
    });
  } finally {
    transport.close();
  }
}

export async function runPrivacyRetention(execute = false) {
  const settings = await database<
    { policy_version: string; server_access_only: boolean }[]
  >(
    "member_privacy_settings?select=policy_version,server_access_only&id=eq.true",
  );
  if (!settings[0]?.server_access_only)
    throw new ApiError(
      409,
      "Finish the privacy migration before running retention.",
    );
  const [inactive, incompleteCreators, incompleteBusinesses, pending, orphans] =
    await Promise.all([
      database<MemberRecord[]>(
        `creator_applications?registration_state=eq.complete&last_member_activity_at=lt.${encodeURIComponent(monthsBefore(23))}&order=last_member_activity_at.asc&limit=50`,
      ),
      database<MemberRecord[]>(
        `creator_applications?registration_state=eq.incomplete&created_at=lt.${encodeURIComponent(monthsBefore(6))}&limit=50`,
      ),
      database<MemberRecord[]>(
        `business_requests?registration_state=eq.incomplete&created_at=lt.${encodeURIComponent(monthsBefore(6))}&limit=50`,
      ),
      database<{ object_path: string; attempts: number }[]>(
        "member_file_deletions?select=object_path,attempts&order=requested_at.asc&limit=100",
      ),
      database<{ object_path: string }[]>("rpc/member_orphan_uploads", {
        method: "POST",
        body: "{}",
      }),
    ]);
  const grace = new Date(Date.now() - 30 * 86400000).toISOString();
  const expired = inactive.filter(
    (item) =>
      String(item.last_member_activity_at) < monthsBefore(24) &&
      typeof item.retention_reminded_at === "string" &&
      item.retention_reminded_at < grace,
  );
  const reminders = inactive.filter((item) => !item.retention_reminded_at);
  const summary = {
    execute,
    emailReady: emailConfigured(),
    retentionRemindersDue: reminders.length,
    expiredProfiles: expired.length,
    incompleteRegistrations:
      incompleteCreators.length + incompleteBusinesses.length,
    orphanFiles: orphans.length,
    pendingFileDeletions: pending.length,
    remindersSent: 0,
    profilesDeleted: 0,
    filesDeleted: 0,
    errors: 0,
  };
  if (!execute) return summary;
  if (process.env.PRIVACY_CRON_ENABLED !== "true")
    throw new ApiError(409, "Automatic retention is not enabled.");
  const locked = await database<boolean>("rpc/member_claim_privacy_job", {
    method: "POST",
    body: "{}",
  });
  if (!locked)
    throw new ApiError(409, "Another privacy job is already running.");
  try {
    for (const member of reminders) {
      try {
        await sendReminder(member, "creator", "retention");
        await database(`creator_applications?id=eq.${member.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            retention_reminded_at: new Date().toISOString(),
          }),
        });
        await audit(null, "send_retention_reminder", "creator", member.id);
        summary.remindersSent++;
      } catch {
        summary.errors++;
      }
    }
    for (const [form, members] of [
      ["creator", expired],
      ["creator", incompleteCreators],
      ["business", incompleteBusinesses],
    ] as const) {
      const table =
        form === "creator" ? "creator_applications" : "business_requests";
      for (const member of members) {
        try {
          // Recheck eligibility immediately before removal so a renewed membership is preserved.
          const row = await database<MemberRecord | null>(
            "rpc/member_claim_retention_delete",
            {
              method: "POST",
              body: JSON.stringify({ p_form: form, p_id: member.id }),
            },
          );
          if (!row) continue;
          await audit(null, "retention_delete_requested", form, row.id);
          try {
            await removeFiles(memberFiles(row));
            await database(
              `${table}?id=eq.${row.id}&registration_state=eq.deleting`,
              { method: "DELETE" },
            );
          } catch (failure) {
            await database(
              `${table}?id=eq.${row.id}&registration_state=eq.deleting`,
              {
                method: "PATCH",
                body: JSON.stringify({
                  registration_state: row.registration_state,
                }),
              },
            );
            throw failure;
          }
          await audit(null, "retention_delete_completed", form, row.id);
          summary.profilesDeleted++;
        } catch {
          summary.errors++;
        }
      }
    }
    const paths = [
      ...new Set([
        ...pending.map((item) => item.object_path),
        ...orphans.map((item) => item.object_path),
      ]),
    ];
    for (const path of paths) {
      try {
        await removeFiles([path]);
        await database(
          `member_file_deletions?object_path=eq.${encodeURIComponent(path)}`,
          { method: "DELETE" },
        );
        summary.filesDeleted++;
      } catch {
        summary.errors++;
        await database(
          `member_file_deletions?object_path=eq.${encodeURIComponent(path)}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              attempts:
                (pending.find((item) => item.object_path === path)?.attempts ||
                  0) + 1,
              last_error: "Storage deletion failed; retry required",
            }),
          },
        );
      }
    }
    await database(
      `member_privacy_tokens?expires_at=lt.${encodeURIComponent(new Date().toISOString())}`,
      { method: "DELETE" },
    );
    await audit(null, "privacy_retention_job", undefined, undefined, summary);
    await database("member_privacy_job?id=eq.true", {
      method: "PATCH",
      body: JSON.stringify({
        last_completed_at: new Date().toISOString(),
        last_result: summary,
      }),
    });
    return summary;
  } finally {
    await database("member_privacy_job?id=eq.true", {
      method: "PATCH",
      body: JSON.stringify({ locked_until: new Date().toISOString() }),
    });
  }
}

export async function sendPolicyReminders() {
  const [{ policy_version: version }] = await database<
    { policy_version: string }[]
  >("member_privacy_settings?select=policy_version&id=eq.true");
  const result = { sent: 0, failed: 0 };
  for (const [form, table] of [
    ["creator", "creator_applications"],
    ["business", "business_requests"],
  ] as const) {
    const members = await database<MemberRecord[]>(
      `${table}?or=(privacy_policy_version.is.null,privacy_policy_version.neq.${encodeURIComponent(version)})&order=created_at.asc&limit=50`,
    );
    for (const member of members) {
      if (member.policy_reminded_version === version) continue;
      try {
        await sendReminder(member, form, "review");
        await database(`${table}?id=eq.${member.id}`, {
          method: "PATCH",
          body: JSON.stringify({ policy_reminded_version: version }),
        });
        await audit(null, "send_policy_confirmation_request", form, member.id, {
          version,
        });
        result.sent++;
      } catch {
        result.failed++;
      }
    }
  }
  return result;
}

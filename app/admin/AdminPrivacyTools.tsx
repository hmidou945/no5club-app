"use client";
import { useEffect, useState } from "react";
import {
  businessExportFields,
  creatorExportFields,
  sensitiveMemberFields,
} from "../lib/privacy";
import { MfaPanel, type PortalSession } from "../components/MfaPanel";

type Member = Record<string, unknown> & { id: string };
type Task = {
  id: string;
  member_id: string;
  form: string;
  channel: string;
  action: string;
};
type Operator = {
  email: string;
  role: "founder_admin" | "operations";
  active: boolean;
};
type Log = {
  id: string;
  actor_email: string;
  action: string;
  form?: string;
  member_id?: string;
  created_at: string;
};
const excluded = new Set(["email", "phone", ...sensitiveMemberFields]);
const labels = (value: string) => value.replaceAll("_", " ");
const arrayFields = new Set([
  "languages",
  "creator_types",
  "interests",
  "platforms",
  "collaboration_types",
  "cultural_background",
  "category",
  "needs",
]);
const editableFields = [
  "first_name",
  "last_name",
  "company_name",
  "contact_name",
  "email",
  "phone",
  "location",
  "languages",
  "status",
  "internal_notes",
  "advertiser_permit_number",
  "advertiser_permit_expiry",
  "date_of_birth",
  "nationality",
  "cultural_background",
  "budget",
  "notes",
];

export async function adminAction(
  token: string,
  body: Record<string, unknown>,
) {
  const response = await fetch("/api/member-admin/action", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || "The operation failed.");
  }
  return response;
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AdminPrivacyTools({
  token,
  role,
  form,
  member,
  rows,
  tasks,
  operators,
  logs,
  onRefresh,
  onVerified,
}: {
  token: string;
  role: Operator["role"];
  form: "creator" | "business";
  member: Member | null;
  rows: Member[];
  tasks: Task[];
  operators: Operator[];
  logs: Log[];
  onRefresh: () => Promise<void>;
  onVerified: (session: PortalSession) => void;
}) {
  const available =
    form === "creator" ? [...creatorExportFields] : [...businessExportFields];
  const [fields, setFields] = useState<string[]>(
    available.filter((field) => !excluded.has(field)),
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [edit, setEdit] = useState<Record<string, string> | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [review, setReview] = useState<{
    url: string;
    email: string;
    purpose: string;
  } | null>(null);
  const [operatorEmail, setOperatorEmail] = useState("");
  const [testRecipient, setTestRecipient] = useState("");
  const [emailStatus, setEmailStatus] = useState<{
    emailConfigured: boolean;
    automaticRetentionEnabled: boolean;
  } | null>(null);
  const [operatorRole, setOperatorRole] =
    useState<Operator["role"]>("operations");
  const founder = role === "founder_admin";
  useEffect(() => {
    setFields(
      (form === "creator"
        ? [...creatorExportFields]
        : [...businessExportFields]
      ).filter((field) => !excluded.has(field)),
    );
    setEdit(null);
    setReview(null);
    setMessage("");
  }, [form]);
  useEffect(() => {
    setEdit(null);
    setReview(null);
    setConfirmDelete(null);
  }, [member?.id]);
  useEffect(() => {
    if (member)
      void adminAction(token, { action: "view", form, id: member.id }).catch(
        () => {
          setMessage("The access log could not be recorded. Please refresh.");
          setError(true);
        },
      );
  }, [token, form, member?.id]);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    setError(false);
    try {
      await work();
    } catch (failure) {
      setError(true);
      setMessage(
        failure instanceof Error ? failure.message : "The operation failed.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function action(name: string, extra: Record<string, unknown> = {}) {
    await adminAction(token, { action: name, form, id: member?.id, ...extra });
    await onRefresh();
    setMessage("Updated.");
  }
  function startEdit() {
    if (!member) return;
    setEdit(
      Object.fromEntries(
        editableFields
          .filter(
            (field) =>
              field in member &&
              (founder ||
                !(sensitiveMemberFields as readonly string[]).includes(field)),
          )
          .map((field) => [
            field,
            Array.isArray(member[field])
              ? (member[field] as string[]).join(", ")
              : String(member[field] ?? ""),
          ]),
      ),
    );
  }
  async function saveEdit() {
    if (!edit || !member) return;
    const patch: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(edit)) {
      const original = Array.isArray(member[field])
        ? (member[field] as string[]).join(", ")
        : String(member[field] ?? "");
      if (value !== original)
        patch[field] = arrayFields.has(field)
          ? value
              .split(",")
              .map((item) => item.trim())
              .filter(Boolean)
          : field === "date_of_birth" || field === "advertiser_permit_expiry"
            ? value || null
            : value;
    }
    if (Object.keys(patch).length) await action("update", { patch });
    setEdit(null);
  }
  return (
    <section className="member-tools" id="member-privacy-tools">
      <h2>Member privacy</h2>
      <details>
        <summary>CSV export ({rows.length})</summary>
        <fieldset aria-label="Export fields">
          {available
            .filter(
              (field) =>
                founder ||
                !(sensitiveMemberFields as readonly string[]).includes(field),
            )
            .map((field) => (
              <label key={field}>
                <input
                  type="checkbox"
                  checked={fields.includes(field)}
                  onChange={(event) =>
                    setFields((current) =>
                      event.target.checked
                        ? [...current, field]
                        : current.filter((item) => item !== field),
                    )
                  }
                />
                {labels(field)}
              </label>
            ))}
        </fieldset>
        <button
          disabled={busy || !fields.length || !rows.length}
          type="button"
          onClick={() =>
            run(async () => {
              const response = await adminAction(token, {
                action: "export_csv",
                form,
                fields,
                ids: rows.map((row) => row.id),
              });
              download(await response.blob(), `n5club-${form}.csv`);
              setMessage("Export downloaded and logged.");
            })
          }
        >
          Download CSV
        </button>
      </details>
      {member && (
        <>
          <p>
            Privacy:{" "}
            {member.consent_privacy === true
              ? `accepted (${member.privacy_policy_version})`
              : member.consent_privacy === false
                ? "withdrawn"
                : "not recorded"}
            . Contact:{" "}
            {member.consent_contact === true
              ? "allowed"
              : member.consent_contact === false
                ? "not allowed"
                : "not recorded"}
            .
          </p>
          <div className="member-tool-actions">
            <button disabled={busy} type="button" onClick={startEdit}>
              Correct member data
            </button>
            <button
              disabled={busy || member.consent_contact === false}
              type="button"
              onClick={() => run(() => action("withdraw_contact"))}
            >
              Withdraw contact consent
            </button>
            {form === "creator" && (
              <button
                disabled={busy}
                type="button"
                onClick={() => run(() => action("withdraw_cultural"))}
              >
                Withdraw cultural-background consent
              </button>
            )}
            {founder && (
              <>
                <button
                  disabled={busy}
                  type="button"
                  onClick={() =>
                    run(async () => {
                      const response = await adminAction(token, {
                        action: "individual_export",
                        form,
                        id: member.id,
                      });
                      download(
                        await response.blob(),
                        `n5club-member-${member.id}.zip`,
                      );
                      setMessage(
                        "Member data and files downloaded and logged.",
                      );
                    })
                  }
                >
                  Export this member
                </button>
                <button
                  disabled={busy}
                  type="button"
                  onClick={() =>
                    run(async () => {
                      const response = await adminAction(token, {
                        action: "review_link",
                        form,
                        id: member.id,
                        purpose: "review",
                      });
                      setReview({
                        ...(await response.json()),
                        purpose: "review",
                      });
                    })
                  }
                >
                  Request policy confirmation
                </button>
                <button
                  disabled={busy}
                  type="button"
                  onClick={() =>
                    run(async () => {
                      const response = await adminAction(token, {
                        action: "review_link",
                        form,
                        id: member.id,
                        purpose: "retention",
                      });
                      setReview({
                        ...(await response.json()),
                        purpose: "retention",
                      });
                    })
                  }
                >
                  Prepare retention reminder
                </button>
                <button
                  className="danger"
                  disabled={busy}
                  type="button"
                  onClick={() => setConfirmDelete("")}
                >
                  Delete member and files
                </button>
              </>
            )}
          </div>
          {review && (
            <div className="message">
              <a
                className="underline"
                href={`mailto:${encodeURIComponent(review.email)}?subject=${encodeURIComponent(review.purpose === "retention" ? "N°5 CLUB membership reminder" : "N°5 CLUB Privacy Policy confirmation")}&body=${encodeURIComponent(`Please review your N°5 CLUB membership and privacy choices: ${review.url}\n\n${review.purpose === "retention" ? "Your inactive profile will be deleted after the retention period, no earlier than 30 days after this reminder. Confirm your membership to keep it active." : "Please read and confirm the current Privacy Policy."}\n\nContact contact@n5club.ae for help.`)}`}
              >
                Open reminder email
              </a>
              <p>
                <a
                  className="underline"
                  href={review.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Member review link
                </a>
              </p>
              {review.purpose === "retention" && (
                <button
                  disabled={busy}
                  onClick={() =>
                    run(() => action("reminder_sent", { confirm: true }))
                  }
                  type="button"
                >
                  Confirm reminder email was sent
                </button>
              )}
            </div>
          )}
          {edit && (
            <div
              className="member-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-member-title"
            >
              <section>
                <h2 id="edit-member-title">Correct member data</h2>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void run(saveEdit);
                  }}
                >
                  <fieldset>
                    {Object.entries(edit).map(([field, value]) => (
                      <label key={field} className="edit-field">
                        {labels(field)}
                        {field === "internal_notes" || field === "notes" ? (
                          <textarea
                            value={value}
                            onChange={(event) =>
                              setEdit((current) => ({
                                ...current,
                                [field]: event.target.value,
                              }))
                            }
                          />
                        ) : (
                          <input
                            type={
                              field.includes("expiry") ||
                              field === "date_of_birth"
                                ? "date"
                                : field === "email"
                                  ? "email"
                                  : "text"
                            }
                            value={value}
                            onChange={(event) =>
                              setEdit((current) => ({
                                ...current,
                                [field]: event.target.value,
                              }))
                            }
                          />
                        )}
                      </label>
                    ))}
                  </fieldset>
                  <div className="member-tool-actions">
                    <button disabled={busy} type="submit">
                      Save corrections
                    </button>
                    <button type="button" onClick={() => setEdit(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}
          {confirmDelete !== null && (
            <div
              className="member-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-member-title"
            >
              <section>
                <h2 id="delete-member-title">Delete member and files</h2>
                <p>
                  This permanently deletes this member&apos;s profile, consent
                  records and uploaded files. Type DELETE to confirm.
                </p>
                <input
                  aria-label="Deletion confirmation"
                  value={confirmDelete}
                  onChange={(event) => setConfirmDelete(event.target.value)}
                />
                <div className="member-tool-actions">
                  <button
                    className="danger"
                    type="button"
                    disabled={busy || confirmDelete !== "DELETE"}
                    onClick={() =>
                      run(async () => {
                        await action("delete", { confirm: "DELETE" });
                        setConfirmDelete(null);
                      })
                    }
                  >
                    Permanently delete
                  </button>
                  <button type="button" onClick={() => setConfirmDelete(null)}>
                    Cancel
                  </button>
                </div>
              </section>
            </div>
          )}
        </>
      )}
      <details>
        <summary>Pending privacy tasks ({tasks.length})</summary>
        {tasks.map((task) => (
          <div key={task.id} className="message">
            <p>
              {task.form} {task.member_id} · {task.channel}:{" "}
              {task.action === "remove_external_contact"
                ? "Remove this member from external invitation lists and the WhatsApp community."
                : labels(task.action)}
            </p>
            <button
              disabled={busy}
              type="button"
              onClick={() =>
                run(() => action("complete_task", { taskId: task.id }))
              }
            >
              Confirm completed
            </button>
          </div>
        ))}
      </details>
      {founder && (
        <details>
          <summary>Operator access</summary>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                await action("set_operator", {
                  email: operatorEmail,
                  role: operatorRole,
                  active: true,
                });
                setOperatorEmail("");
              });
            }}
          >
            <fieldset>
              <label className="edit-field">
                Email
                <input
                  type="email"
                  value={operatorEmail}
                  onChange={(event) => setOperatorEmail(event.target.value)}
                  required
                />
              </label>
              <label className="edit-field">
                Role
                <select
                  value={operatorRole}
                  onChange={(event) =>
                    setOperatorRole(event.target.value as Operator["role"])
                  }
                >
                  <option value="operations">Operations</option>
                  <option value="founder_admin">Founder / Admin</option>
                </select>
              </label>
            </fieldset>
            <button disabled={busy} type="submit">
              Save operator access
            </button>
          </form>
          {operators.map((item) => (
            <p className="message" key={item.email}>
              {item.email} ·{" "}
              {item.role === "founder_admin" ? "Founder / Admin" : "Operations"}{" "}
              · {item.active ? "Active" : "Inactive"}{" "}
              <button
                disabled={busy}
                type="button"
                onClick={() =>
                  run(() =>
                    action("set_operator", {
                      email: item.email,
                      role: item.role,
                      active: !item.active,
                    }),
                  )
                }
              >
                {item.active ? "Deactivate" : "Activate"}
              </button>
            </p>
          ))}
        </details>
      )}
      {founder && (
        <details>
          <summary>Email delivery</summary>
          <button
            disabled={busy}
            type="button"
            onClick={() => run(async () => {
              const response = await adminAction(token, { action: "maintenance_status" });
              setEmailStatus(await response.json());
            })}
          >
            Check configuration
          </button>
          {emailStatus && <p className="message">
            SMTP: {emailStatus.emailConfigured ? "Configured" : "Incomplete"}.
            Automatic retention: {emailStatus.automaticRetentionEnabled ? "Enabled" : "Disabled"}.
          </p>}
          <form onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              await adminAction(token, { action: "email_test", recipient: testRecipient, confirm: true });
              setMessage("Test email accepted by the mail server. Please check the recipient's inbox and spam.");
            });
          }}>
            <fieldset>
              <label className="edit-field">
                Test recipient
                <input type="email" maxLength={254} required value={testRecipient}
                  onChange={(event) => setTestRecipient(event.target.value)} />
              </label>
            </fieldset>
            <button type="submit" disabled={busy || !testRecipient.trim()}>Send test email</button>
          </form>
        </details>
      )}
      {founder && (
        <details>
          <summary>Access and export log</summary>
          <div className="audit-list">
            {logs.map((log) => (
              <p key={log.id}>
                {new Date(log.created_at).toLocaleString()} · {log.actor_email}{" "}
                · {labels(log.action)} {log.form} {log.member_id}
              </p>
            ))}
          </div>
        </details>
      )}
      <MfaPanel accessToken={token} onVerified={onVerified} />
      {message && (
        <p className={`message${error ? " error" : ""}`} role="status">
          {message}
        </p>
      )}
    </section>
  );
}

import { ImapFlow } from "imapflow";
import nodemailer from "nodemailer";
import { ApiError, supabase } from "./supabase-server";

type Draft = {
  id: string;
  to_email: string;
  subject: string;
  body: string;
  status: "draft" | "deleted";
  mailbox_revision: string;
  mailbox_lease_until: string;
  pending: boolean;
};

const address = "contact@n5club.ae";
const idHeader = "X-N5-Draft-ID";
const revisionHeader = "X-N5-Draft-Revision";
const mime = nodemailer.createTransport({ streamTransport: true, buffer: true });

function reference(draft: Draft) {
  return "[N5 reference " + draft.id + "]";
}

async function sentMessages(client: ImapFlow, draft: Draft) {
  const byHeader = await matchingMessages(client, draft);
  if (byHeader.length) return byHeader;
  const ids = await client.search({ body: reference(draft) }, { uid: true });
  if (!ids || !ids.length) return [];
  const messages = await client.fetchAll(ids, { uid: true, envelope: true, internalDate: true }, { uid: true });
  return messages.filter(message =>
    message.envelope?.from?.some(sender => sender.address?.toLowerCase() === address)
    && message.envelope?.to?.some(recipient => recipient.address?.toLowerCase() === draft.to_email.toLowerCase())
  );
}

async function rpc(name: string, args: object) {
  const response = await supabase("/rest/v1/rpc/" + name, {
    method: "POST", body: JSON.stringify(args),
  }, undefined, true);
  if (!response.ok) throw new ApiError(503, "Draft synchronization unavailable.");
  return response.json();
}

function hasHeader(headers: Buffer | undefined, name: string, expected: string) {
  return headers?.toString("utf8").split(/\r?\n/).some(line => {
    const colon = line.indexOf(":");
    return line.slice(0, colon).toLowerCase() === name.toLowerCase()
      && line.slice(colon + 1).trim() === expected;
  });
}

async function matchingMessages(client: ImapFlow, draft: Draft) {
  const ids = await client.search({ header: { [idHeader]: draft.id } }, { uid: true });
  if (!ids || !ids.length) return [];
  const messages = await client.fetchAll(ids, {
    uid: true, headers: [idHeader, revisionHeader], internalDate: true,
  }, { uid: true });
  return messages.filter(message => hasHeader(message.headers, idHeader, draft.id));
}

export async function syncClaudeMailbox(draftId?: string) {
  const pass = process.env.CLAUDE_MAILBOX_PASSWORD;
  if (process.env.CLAUDE_MAILBOX_ENABLED !== "true" || !pass)
    throw new ApiError(503, "Draft synchronization is disabled.");

  const client = new ImapFlow({
    host: "imap.hostinger.com", port: 993, secure: true,
    auth: { user: address, pass }, logger: false, disableAutoIdle: true,
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000,
  });
  client.on("error", () => {});
  const deadline = setTimeout(() => client.close(), draftId ? 15000 : 45000);
  try {
    await client.connect();
    const folders = await client.list();
    const drafts = folders.find(folder => folder.specialUse === "\\Drafts")?.path;
    const sent = folders.find(folder => folder.specialUse === "\\Sent")?.path;
    if (!drafts || !sent || drafts === sent || /^inbox$/i.test(drafts) || /^inbox$/i.test(sent))
      throw new ApiError(503, "Draft and Sent folders could not be verified.");

    let processed = 0;
    for (; processed < 25; processed++) {
      const draft: Draft | null = await rpc("claude_mailbox_claim", draftId ? { p_id: draftId } : {});
      if (!draft) break;
      await client.mailboxOpen(sent, { readOnly: true });
      const sentMatches = await sentMessages(client, draft);
      const sentAt = sentMatches[0]?.internalDate;
      if (sentMatches.length && !sentAt)
        throw new ApiError(503, "Sent message date unavailable.");
      if (!sentAt && draft.pending) {
        await client.mailboxOpen(drafts);
        const existing = await matchingMessages(client, draft);
        const current = draft.status === "draft"
          ? existing.find(message => hasHeader(message.headers, revisionHeader, draft.mailbox_revision))
          : undefined;
        const obsolete = existing.filter(message => message.uid !== current?.uid);
        if (obsolete.length && !client.capabilities.has("UIDPLUS"))
          throw new ApiError(503, "Mailbox does not support targeted deletion.");
        if (draft.status === "draft" && !current) {
          const { message } = await mime.sendMail({
            from: { address, name: "" }, to: { address: draft.to_email, name: "" },
            subject: draft.subject, text: draft.body + "\n\n" + reference(draft),
            headers: { [idHeader]: draft.id, [revisionHeader]: draft.mailbox_revision },
            disableFileAccess: true, disableUrlAccess: true,
          });
          if (!Buffer.isBuffer(message) || !await client.append(drafts, message, ["\\Draft"]))
            throw new ApiError(503, "Mailbox did not accept the draft.");
        }
        if (obsolete.length && !await client.messageDelete(obsolete.map(message => message.uid), { uid: true }))
          throw new ApiError(503, "Mailbox did not remove the previous draft.");
      }
      const finished = await rpc("claude_mailbox_finish", {
        p_id: draft.id, p_revision: draft.mailbox_revision,
        p_lease: draft.mailbox_lease_until, p_sent_at: sentAt || null,
      });
      if (draftId) return { processed: finished ? 1 : 0 };
    }
    return { processed };
  } catch {
    throw new ApiError(503, "Draft synchronization unavailable. Pending drafts can be retried.");
  } finally {
    clearTimeout(deadline);
    client.close();
  }
}

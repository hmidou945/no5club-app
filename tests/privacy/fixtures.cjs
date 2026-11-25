const http = require("node:http");
const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const portrait = fs.readFileSync("public/n5club-wordmark.png");
const creatorId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";
const factorId = "33333333-3333-4333-8333-333333333333";
const reviewToken = "a".repeat(43);
const { createHash } = require("node:crypto");
const state = {
  sales_profiles: [{id: userId, auth_user_id: userId, email: "founder@example.test", full_name: "Demo Owner", initials: "DO", role: "founder_admin", active: true, can_reassign_leads: true}],
  sales_leads: [{id: "44444444-4444-4444-8444-444444444444", business_name: "Studio Demo", category: "Wellness", contact_name: "Demo Contact", priority: "Medium", status: "New", location: "Dubai", assigned_to: userId, created_at: "2026-11-20T09:00:00Z", updated_at: "2026-11-20T09:00:00Z"}],
  sales_activities: [], sales_reminders: [], sales_assignment_history: [], sales_audit_log: [],
  creator_applications: [
    {
      id: creatorId,
      created_at: "2026-10-01T10:00:00Z",
      first_name: "Privacy",
      last_name: "Fixture",
      email: "member@example.test",
      phone: "+971 500000000",
      date_of_birth: "1990-01-01",
      nationality: "France",
      cultural_background: ["European"],
      consent_cultural_background: true,
      location: "Dubai",
      creator_types: ["Influencer"],
      interests: ["Beauty"],
      platforms: ["Instagram"],
      social_handles: { Instagram: "fixture" },
      followers: { instagram: "10000" },
      insights: {},
      collaboration_types: ["Paid"],
      languages: ["English"],
      status: "new",
      internal_notes: "",
      profile_photo_path: "profile-photos/fixture.png",
      rate_card_path: "rate-cards/fixture.pdf",
      insight_file_paths: [],
      consent_privacy: true,
      consent_contact: true,
      age_confirmed_18: true,
      privacy_policy_version: "1.0",
      consented_at: "2026-10-01T10:00:00Z",
      registration_state: "complete",
      last_member_activity_at: "2026-10-01T10:00:00Z",
    },
  ],
  business_requests: [],
  member_operators: [
    {
      email: "founder@example.test",
      auth_user_id: userId,
      role: "founder_admin",
      active: true,
    },
    {
      email: "operations@example.test",
      auth_user_id: userId,
      role: "operations",
      active: true,
    },
  ],
  member_privacy_settings: [
    { id: true, policy_version: "1.0-2026-11-01-collaboration-content-ai", server_access_only: true },
  ],
  member_audit_log: [],
  member_consent_records: [],
  member_privacy_tasks: [],
  member_contact_lists: [],
  member_file_deletions: [],
  member_privacy_job: [],
  member_privacy_tokens: [
    {
      form: "creator",
      member_id: creatorId,
      token_hash: createHash("sha256").update(reviewToken).digest("hex"),
      expires_at: "2099-01-01T00:00:00Z",
      used_at: null,
    },
  ],
  storage: [],
  failInsert: false,
};
const aal2 = `mfa.${Buffer.from(JSON.stringify({ aal: "aal2" })).toString("base64url")}.verified`;
function matches(row, query) {
  for (const [key, value] of query) {
    if (["select", "order", "limit", "on_conflict", "or"].includes(key))
      continue;
    const dot = value.indexOf("."),
      op = value.slice(0, dot),
      expected = value.slice(dot + 1),
      actual = row[key];
    if (op === "eq" && String(actual) !== expected) return false;
    if (op === "is" && expected === "null" && actual != null) return false;
    if (op === "gt" && !(String(actual) > expected)) return false;
    if (op === "lt" && !(String(actual) < expected)) return false;
    if (
      op === "in" &&
      !expected.slice(1, -1).split(",").includes(String(actual))
    )
      return false;
  }
  return true;
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1:4999");
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks);
  let body = {};
  try {
    body = JSON.parse(raw.toString() || "{}");
  } catch {}
  const send = (data, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };
  if (url.pathname === "/__test/state") return send(state);
  if (url.pathname === "/__test/fail-insert") {
    state.failInsert = true;
    return send({ ok: true });
  }
  if (
    url.pathname.startsWith("/storage/v1/object/sign/") &&
    req.method === "GET"
  ) {
    res.writeHead(200, { "Content-Type": "image/png" });
    return res.end(portrait);
  }
  if (!["test-public-key", "test-server-key"].includes(req.headers.apikey))
    return send({ error: "Missing server API key" }, 401);
  const token = String(req.headers.authorization || "").replace("Bearer ", "");
  const user =
    token === "operations-token"
      ? { id: userId, email: "operations@example.test", factors: [] }
      : token === "founder-token"
        ? { id: userId, email: "founder@example.test", factors: [] }
        : token.startsWith("mfa.")
          ? {
              id: userId,
              email: "founder@example.test",
              factors: [
                { id: factorId, status: "verified", factor_type: "totp" },
              ],
            }
          : null;
  if (url.pathname === "/auth/v1/user")
    return user ? send(user) : send({ error: "Invalid token" }, 401);
  if (url.pathname === "/auth/v1/token") {
    const access_token =
      body.email === "operations@example.test" || body.refresh_token === "operations-fixture-refresh"
        ? "operations-token"
        : "founder-token";
    return send({
      access_token,
      refresh_token: access_token === "operations-token" ? "operations-fixture-refresh" : "founder-fixture-refresh",
      user: { id: userId, email: access_token === "operations-token" ? "operations@example.test" : "founder@example.test", factors: [] },
    });
  }
  if (url.pathname === "/auth/v1/signup") return send({ id: randomUUID() });
  if (
    url.pathname.startsWith("/storage/v1/object/authenticated/") &&
    req.method === "GET"
  ) {
    res.writeHead(200, {
      "Content-Type": "application/octet-stream",
      "Content-Length": portrait.length,
    });
    return res.end(portrait);
  }
  if (url.pathname.endsWith("/challenge"))
    return send({ id: "challenge-fixture" });
  if (url.pathname.endsWith("/verify"))
    return body.code === "123456"
      ? send({ access_token: aal2, user })
      : send({ error: "Invalid code" }, 400);
  if (
    url.pathname.startsWith("/rest/v1/") &&
    req.headers.apikey !== "test-server-key" &&
    !url.pathname.includes("/sales_")
  )
    return send({ error: "Forbidden" }, 403);
  if (url.pathname === "/rest/v1/rpc/member_allow_registration")
    return send(true);
  if (url.pathname === "/rest/v1/rpc/member_orphan_uploads") return send([]);
  if (url.pathname === "/rest/v1/rpc/sales_bind_current_profile")
    return user?.email === "founder@example.test" ? send(state.sales_profiles[0]) : send({error: "No sales profile"}, 403);
  if (url.pathname === "/rest/v1/rpc/sales_log_activity") {
    const lead = state.sales_leads.find(row => row.id === body.p_lead_id);
    if (!lead || lead.assigned_to !== user?.id) return send({error: "Access denied"}, 403);
    const activity = {id: randomUUID(), lead_id: lead.id, employee_id: user.id, activity_type: body.p_activity_type,
      outcome: body.p_outcome, note: body.p_note, follow_up_status: body.p_follow_up_status,
      next_follow_up_at: body.p_next_follow_up_at, created_at: new Date().toISOString()};
    state.sales_activities.unshift(activity);
    if (activity.next_follow_up_at) {
      lead.next_follow_up_at = activity.next_follow_up_at;
      state.sales_reminders.unshift({id: randomUUID(), lead_id: lead.id, assigned_to: user.id, due_at: activity.next_follow_up_at, source_activity_id: activity.id, status: "open", created_at: activity.created_at});
    }
    return send(activity);
  }
  if (url.pathname === "/rest/v1/rpc/member_apply_privacy_choice") {
    const found = state.member_privacy_tokens.find(
      (item) => item.token_hash === body.p_hash && !item.used_at,
    );
    if (!found) return send({ error: "Expired" }, 400);
    found.used_at = new Date().toISOString();
    return send(true);
  }
  if (
    url.pathname === "/storage/v1/object/creator-uploads" &&
    req.method === "DELETE"
  ) {
    state.storage = state.storage.filter(
      (path) => !body.prefixes.includes(path),
    );
    return send([]);
  }
  if (url.pathname.startsWith("/storage/v1/object/sign/"))
    return send({
      signedURL: url.pathname.replace("/storage/v1", "") + "?token=fixture",
    });
  if (url.pathname.startsWith("/storage/v1/object/creator-uploads/")) {
    state.storage.push(url.pathname.split("/creator-uploads/")[1]);
    return send({ Key: "fixture" }, 201);
  }
  if (url.pathname.startsWith("/rest/v1/")) {
    const table = url.pathname.slice("/rest/v1/".length);
    const rows = state[table];
    if (!Array.isArray(rows))
      return send({ error: "Unknown fixture table" }, 404);
    if (req.method === "GET") {
      let result = rows.filter((row) => matches(row, url.searchParams));
      const limit = Number(url.searchParams.get("limit") || result.length);
      result = result.slice(0, limit);
      const select = url.searchParams.get("select");
      return send(
        select && select !== "*"
          ? result.map((row) =>
              Object.fromEntries(
                select
                  .split(",")
                  .filter((field) => field in row)
                  .map((field) => [field, row[field]]),
              ),
            )
          : result,
      );
    }
    if (req.method === "POST") {
      if (table === "creator_applications" && state.failInsert) {
        state.failInsert = false;
        return send(
          {
            code: "TEST_INSERT_FAIL",
            message: "Private fixture database details",
          },
          500,
        );
      }
      for (const item of Array.isArray(body) ? body : [body]) {
        const row = {
          id: randomUUID(),
          created_at: new Date().toISOString(),
          ...item,
        };
        if (table === "creator_applications" || table === "business_requests") {
          row.consented_at = new Date().toISOString();
          state.member_consent_records.push({
            member_id: row.id,
            form: table === "creator_applications" ? "creator" : "business",
            consent_contact: row.consent_contact,
            consented_at: row.consented_at,
          });
        }
        rows.push(row);
      }
      return send(rows.slice(-1), 201);
    }
    if (req.method === "PATCH") {
      for (const row of rows.filter((row) => matches(row, url.searchParams)))
        Object.assign(row, body);
      return send([]);
    }
    if (req.method === "DELETE") {
      state[table] = rows.filter((row) => !matches(row, url.searchParams));
      return send([]);
    }
  }
  send({ error: "Unhandled fixture path" }, 404);
});
server.listen(4999, "127.0.0.1", () =>
  console.log("Synthetic Supabase fixture listening on http://127.0.0.1:4999"),
);

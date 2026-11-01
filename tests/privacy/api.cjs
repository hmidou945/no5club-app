const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const { unzipSync } = require("fflate");
const base = "http://127.0.0.1:3003";
const id = "11111111-1111-4111-8111-111111111111";
const factor = "33333333-3333-4333-8333-333333333333";
const checks = [];
async function request(path, body, token, method = body ? "POST" : "GET") {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return {
    status: response.status,
    body: await response.json().catch(() => ({})),
  };
}
async function registration(change = {}, file) {
  const metadata = {
    form: "creator",
    submissionId: randomUUID(),
    policyVersion: "1.0-2026-11-01-collaboration-content-ai",
    consent: { privacy: true, contact: false, adult: true },
    payload: {
      first_name: "Fixture",
      last_name: "Registration",
      email: "fixture@example.test",
      phone: "+971 500000000",
      date_of_birth: "1995-01-01",
      nationality: "France",
      location: "Dubai",
      creator_types: ["Influencer"],
      interests: ["Beauty"],
      platforms: ["Instagram"],
      social_handles: { Instagram: "fixture" },
      cultural_background: ["European", "North African"],
      languages: ["English"],
      insights: { rate_card: { instagram_story: "500" } },
      collaboration_types: ["Paid"],
    },
    ...change,
  };
  const data = new FormData();
  data.append("metadata", JSON.stringify(metadata));
  data.append(
    "profilePhoto",
    file ||
      new Blob([await fs.readFile("public/n5club-wordmark.png")], {
        type: "image/png",
      }),
    "fixture.png",
  );
  const response = await fetch(base + "/api/registration", {
    method: "POST",
    body: data,
  });
  return { status: response.status, body: await response.json() };
}
(async () => {
  assert.equal((await request("/api/member-admin/dashboard")).status, 401);
  assert.equal(
    (await request("/api/member-admin/dashboard", null, "invalid-token"))
      .status,
    401,
  );
  checks.push("Anonymous and invalid-session member reads denied");
  assert.equal(
    (await request("/api/supabase/rest/creator_applications")).status,
    404,
  );
  assert.equal((await request("/api/supabase/rest/sales_leads")).status, 401);
  assert.equal(
    (await request("/api/supabase/rest/rpc/arbitrary", {}, "founder-token"))
      .status,
    404,
  );
  checks.push(
    "Raw member tables and arbitrary RPCs cannot be accessed through the proxy",
  );
  const ops = await request(
    "/api/member-admin/dashboard",
    null,
    "operations-token",
  );
  assert.equal(ops.status, 200);
  for (const field of ["date_of_birth", "nationality", "cultural_background"])
    assert.equal(field in ops.body.creators[0], false);
  checks.push("Operations responses omit all three restricted fields");
  const found = await request(
    "/api/member-admin/dashboard",
    null,
    "founder-token",
  );
  assert.equal(found.status, 200);
  assert.equal(found.body.creators[0].nationality, "France");
  assert.equal(
    (
      await request(
        "/api/member-admin/action",
        {
          action: "update",
          form: "creator",
          id,
          patch: { nationality: "Other" },
        },
        "operations-token",
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await request(
        "/api/member-admin/action",
        { action: "delete", form: "creator", id, confirm: "DELETE" },
        "operations-token",
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await request(
        "/api/member-admin/action",
        {
          action: "export_csv",
          form: "creator",
          ids: [id],
          fields: ["nationality"],
        },
        "operations-token",
      )
    ).status,
    400,
  );
  checks.push(
    "Operations cannot modify/export restricted data or delete a member",
  );
  assert.equal(
    (
      await request(
        "/api/member-admin/action",
        {
          action: "file_url",
          form: "creator",
          id,
          path: "profile-photos/someone-else.png",
        },
        "founder-token",
      )
    ).status,
    403,
  );
  const file = await request(
    "/api/member-admin/action",
    {
      action: "file_url",
      form: "creator",
      id,
      path: "profile-photos/fixture.png",
    },
    "operations-token",
  );
  assert.equal(file.status, 200);
  assert.equal(file.body.expiresIn, 300);
  checks.push(
    "Files are member-scoped, freshly signed for five minutes and logged",
  );
  const archive = await fetch(base + "/api/member-admin/action", {
    method: "POST",
    headers: {
      Authorization: "Bearer founder-token",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ action: "individual_export", form: "creator", id }),
  });
  assert.equal(archive.status, 200);
  const contents = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  assert.ok(contents["member.json"]);
  assert.equal(
    Object.keys(contents).filter((name) => name.startsWith("files/")).length,
    2,
  );
  checks.push(
    "Individual export includes the actual uploaded files in a ZIP archive",
  );
  assert.equal(
    (
      await request(
        "/api/member-admin/action",
        {
          action: "update",
          form: "creator",
          id,
          patch: { location: "Fixture update" },
        },
        "founder-token",
      )
    ).status,
    200,
  );
  const exportResponse = await fetch(base + "/api/member-admin/action", {
    method: "POST",
    headers: {
      Authorization: "Bearer operations-token",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      action: "export_csv",
      form: "creator",
      ids: [id],
      fields: ["id", "first_name", "location"],
    }),
  });
  assert.equal(exportResponse.status, 200);
  const csv = await exportResponse.text();
  assert.ok(csv.includes("Fixture update"));
  assert.ok(!csv.includes("1990-01-01"));
  checks.push("Selected-field export succeeds without restricted values");
  assert.equal(
    (
      await registration({
        consent: { privacy: false, adult: true, contact: false },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await registration({
        consent: { privacy: true, adult: false, contact: false },
      })
    ).status,
    400,
  );
  assert.equal((await registration({ policyVersion: "0.9" })).status, 400);
  assert.equal((await registration({ policyVersion: "1.0" })).status, 400);
  assert.equal((await registration({ policyVersion: "1.1" })).status, 400);
  assert.equal((await registration({ policyVersion: "1.2" })).status, 400);
  assert.equal((await registration({ policyVersion: "1.0-2026-10-27-profile-sharing" })).status, 400);
  assert.equal(
    (await registration({}, new Blob(["not an image"], { type: "image/png" })))
      .status,
    400,
  );
  checks.push(
    "Server rejects absent consent, missing age confirmation, stale policy and disguised file content",
  );
  const underage = await registration({
    payload: {
      first_name: "Fixture",
      last_name: "Minor",
      email: "minor@example.test",
      phone: "+971 500000000",
      date_of_birth: "2020-01-01",
      nationality: "France",
      location: "Dubai",
      cultural_background: [],
    },
  });
  assert.equal(underage.status, 400);
  checks.push("Server independently enforces minimum age");
  const valid = await registration();
  assert.equal(valid.status, 201);
  const business = await registration({
    form: "business",
    consent: { privacy: true, adult: false, contact: false },
    payload: {
      company_name: "Fixture business",
      contact_name: "Fixture contact",
      email: "business@example.test",
      phone: "+971 500000000",
      category: ["Beauty Salon"],
      needs: ["Influencers"],
      budget: "5000",
      notes: "Fixture campaign",
    },
  });
  assert.equal(business.status, 201);
  checks.push(
    "Business registration requires privacy consent but not the creator-only age/contact boxes",
  );
  let state = await (await fetch("http://127.0.0.1:4999/__test/state")).json();
  const saved = state.creator_applications.find(
    (item) => item.first_name === "Fixture",
  );
  assert.equal(saved.consent_contact, false);
  assert.equal(saved.consent_privacy, true);
  assert.equal(saved.age_confirmed_18, true);
  assert.deepEqual(saved.cultural_background, ["European", "North African"]);
  assert.equal(saved.consent_cultural_background, false);
  assert.equal(saved.privacy_policy_version, "1.0-2026-11-01-collaboration-content-ai");
  assert.ok(saved.consented_at.endsWith("Z"));
  checks.push(
    "Cultural selections submit without cultural-specific consent; no consent is fabricated and contact opt-out is preserved",
  );
  for (const backgrounds of [[], ["Prefer not to say"]]) {
    assert.equal((await registration({
      payload: { ...saved, first_name: "OptionalCulture", cultural_background: backgrounds },
    })).status, 201);
    state = await (await fetch("http://127.0.0.1:4999/__test/state")).json();
    const optional = state.creator_applications.at(-1);
    assert.deepEqual(optional.cultural_background, backgrounds);
    assert.equal(optional.consent_cultural_background, false);
  }
  assert.equal((await registration({
    payload: { ...saved, cultural_background: ["European", "Prefer not to say"] },
  })).status, 400);
  const beforeFiles = state.storage.length;
  await fetch("http://127.0.0.1:4999/__test/fail-insert", { method: "POST" });
  const failed = await registration();
  assert.equal(failed.status, 503);
  assert.ok(!JSON.stringify(failed).includes("Private fixture"));
  state = await (await fetch("http://127.0.0.1:4999/__test/state")).json();
  assert.equal(state.storage.length, beforeFiles);
  checks.push(
    "Failed submission cleans uploaded files and hides database error details",
  );
  const aal1 = `mfa.${Buffer.from(JSON.stringify({ aal: "aal1" })).toString("base64url")}.fixture`;
  assert.equal(
    (await request("/api/member-admin/dashboard", null, aal1)).body.code,
    "mfa_required",
  );
  assert.equal(
    (await request("/api/member-admin/mfa", null, aal1)).status,
    200,
  );
  const verification = await request(
    "/api/member-admin/mfa",
    { action: "verify", factorId: factor, code: "123456" },
    aal1,
  );
  assert.equal(verification.status, 200);
  assert.equal(
    (
      await request(
        "/api/member-admin/dashboard",
        null,
        verification.body.access_token,
      )
    ).status,
    200,
  );
  checks.push(
    "Verified MFA factors require an elevated session; valid code restores access",
  );
  const preview = await request("/api/member", {
    action: "preview",
    token: "a".repeat(43),
  });
  assert.equal(preview.status, 200);
  assert.deepEqual(Object.keys(preview.body).sort(), ["form", "policyVersion"]);
  assert.equal(
    (
      await request("/api/member", {
        action: "confirm",
        token: "a".repeat(43),
        policyVersion: "1.0-2026-11-01-collaboration-content-ai",
        consent: { privacy: true, adult: false },
      })
    ).status,
    400,
  );
  checks.push(
    "Member links reveal no profile data and retain required consent checks",
  );
  assert.equal(
    (await request("/api/privacy-maintenance", { execute: true })).status,
    401,
  );
  assert.equal(
    (
      await request(
        "/api/privacy-maintenance",
        { execute: true },
        "test-cron-secret-12345678901234567890",
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await request(
        "/api/privacy-maintenance",
        { execute: false },
        "test-cron-secret-12345678901234567890",
      )
    ).status,
    200,
  );
  checks.push(
    "Maintenance requires a secret, supports dry runs and cannot delete before activation",
  );
  assert.equal((await request("/api/member-admin/action", {
    action: "email_test", recipient: "fixture@example.test", confirm: true,
  }, "operations-token")).status, 403);
  assert.equal((await request("/api/member-admin/action", {
    action: "email_test", recipient: "fixture@example.test",
  }, "founder-token")).status, 400);
  assert.equal((await request("/api/member-admin/action", {
    action: "email_test", recipient: "invalid\r\nBcc: other@example.test", confirm: true,
  }, "founder-token")).status, 400);
  assert.equal((await request("/api/member-admin/action", {
    action: "email_test", recipient: "fixture@example.test", confirm: true,
  }, "founder-token")).status, 503);
  checks.push("Email tests require Founder/Admin, an explicit recipient confirmation, and private SMTP configuration");
  state = await (await fetch("http://127.0.0.1:4999/__test/state")).json();
  for (const action of ["read_member_list", "edit_member", "export_csv"])
    assert.ok(state.member_audit_log.some((item) => item.action === action));
  checks.push("Reads, edits and exports are recorded");
  const html = await (await fetch(base)).text();
  for (const [, src] of html.matchAll(/<script[^>]+src="([^"]+)"/g)) {
    const script = await (await fetch(base + src)).text();
    assert.ok(
      !/sb_publishable_|sb_secret_|test-server-key|test-public-key/.test(
        script,
      ),
      src,
    );
  }
  checks.push("Deployed browser bundles contain no API keys");
  const policy = await fetch(base + "/privacy");
  assert.equal(policy.status, 200);
  const policyHtml = await policy.text();
  assert.ok(policyHtml.includes("FDBC3950"));
  assert.ok(policyHtml.includes("12. Contact"));
  assert.equal(policy.headers.get("x-frame-options"), "DENY");
  checks.push("Public policy and response security headers are present");
  console.log(JSON.stringify({ result: "PASS", checks }, null, 2));
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
const pg = await PGlite.create({ extensions: { pgcrypto } });
try {
  await pg.exec(`
create extension if not exists pgcrypto;
create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema storage;
create table auth.users(id uuid primary key default gen_random_uuid());
create table public.admin_users(email text primary key,created_at timestamptz default now());
insert into public.admin_users(email) values('founder@example.test');
create table public.creator_applications(
 id uuid primary key default gen_random_uuid(),created_at timestamptz default now(),first_name text,last_name text,email text,phone text,location text,
 creator_types text[],interests text[],platforms text[],social_handles jsonb,followers jsonb,insights jsonb,rates jsonb,collaboration_types text[],availability text,notes text,status text,
 profile_photo_path text,nationality text,rate_card_path text,insight_file_paths text[],internal_notes text,date_of_birth date,cultural_background text[],languages text[]);
create table public.business_requests(id uuid primary key default gen_random_uuid(),created_at timestamptz default now(),company_name text,contact_name text,email text,phone text,category text[],needs text[],budget text,notes text,status text,internal_notes text);
create table storage.buckets(id text primary key,public boolean);
insert into storage.buckets values('creator-uploads',false);
create table storage.objects(id uuid primary key default gen_random_uuid(),name text,bucket_id text,created_at timestamptz default now());
alter table storage.objects enable row level security;
grant all on public.creator_applications,public.business_requests,public.admin_users to anon,authenticated;
create policy "Legacy creator bucket access" on storage.objects for all to anon,authenticated using(bucket_id='creator-uploads') with check(bucket_id='creator-uploads');
`);
  const setup = await readFile(
    new URL("../../supabase-privacy-setup.sql", import.meta.url),
    "utf8",
  );
  const invariants = await readFile(
    new URL("./migration-invariants.sql", import.meta.url),
    "utf8",
  );
  const dry = setup.replace(
    "commit;",
    invariants + "\nrollback;\nselect 'PASS' as result;\n",
  );
  const results = await pg.exec(dry);
  assert.match(
    results.flatMap((result) => result.rows || []).at(-1).result,
    /PASS/,
  );
  await pg.exec(setup);
  await pg.exec(setup);
  assert.equal(
    (
      await pg.query(
        `select role from member_operators where email='founder@example.test'`,
      )
    ).rows[0].role,
    "founder_admin",
  );
  const rls = await pg.query(
    `select relname,relrowsecurity from pg_class where relname like 'member_%' and relkind='r'`,
  );
  assert.ok(rls.rows.length >= 10);
  assert.ok(rls.rows.every((row) => row.relrowsecurity));
  const activation = await readFile(
    new URL("../../supabase-privacy-activate.sql", import.meta.url),
    "utf8",
  );
  await pg.exec(activation);
  await pg.exec(activation);
  const grants = await pg.query(
    `select has_table_privilege('anon','creator_applications','SELECT') as public_read,has_table_privilege('anon','creator_applications','INSERT') as public_write,has_table_privilege('authenticated','creator_applications','SELECT') as direct_user_read`,
  );
  assert.deepEqual(grants.rows[0], {
    public_read: false,
    public_write: false,
    direct_user_read: false,
  });
  const policies = await pg.query(
    `select permissive,qual,with_check from pg_policies where tablename='objects'`,
  );
  assert.ok(
    policies.rows.some(
      (row) =>
        row.permissive === "RESTRICTIVE" &&
        row.qual.includes("creator-uploads"),
    ),
  );
  const executeRights = await pg.query(
    `select has_function_privilege('anon','member_apply_privacy_choice(text,text,text,boolean,boolean)','EXECUTE') as public_apply,has_function_privilege('authenticated','member_claim_retention_delete(text,uuid)','EXECUTE') as user_delete`,
  );
  assert.deepEqual(executeRights.rows[0], {
    public_apply: false,
    user_delete: false,
  });
  const policyUpdate = await readFile(
    new URL("../../supabase-privacy-policy-v1-1.sql", import.meta.url), "utf8",
  );
  await pg.exec(`insert into creator_applications(first_name,date_of_birth,consent_privacy,age_confirmed_18,privacy_policy_version) values('OldPolicy','1995-01-01',true,true,'1.0')`);
  await pg.exec(policyUpdate);
  await pg.exec(policyUpdate);
  assert.equal((await pg.query(`select policy_version from member_privacy_settings where id`)).rows[0].policy_version, "1.1");
  assert.equal((await pg.query(`select privacy_policy_version from creator_applications where first_name='OldPolicy'`)).rows[0].privacy_policy_version, "1.0");
  await assert.rejects(pg.exec(`insert into creator_applications(date_of_birth,consent_privacy,age_confirmed_18,privacy_policy_version) values('1995-01-01',true,true,'1.0')`));
  await pg.exec(`insert into creator_applications(date_of_birth,consent_privacy,age_confirmed_18,privacy_policy_version,cultural_background,consent_cultural_background) values('1995-01-01',true,true,'1.1',array['European'],true)`);
  const policy12 = await readFile(
    new URL("../../supabase-privacy-policy-v1-2.sql", import.meta.url), "utf8",
  );
  const consentBefore12 = (await pg.query(`select * from member_consent_records order by id`)).rows;
  await pg.exec(policy12);
  await pg.exec(policy12);
  assert.equal((await pg.query(`select policy_version from member_privacy_settings where id`)).rows[0].policy_version, "1.2");
  assert.deepEqual((await pg.query(`select * from member_consent_records order by id`)).rows, consentBefore12);
  await assert.rejects(pg.exec(`insert into creator_applications(date_of_birth,consent_privacy,age_confirmed_18,privacy_policy_version) values('1995-01-01',true,true,'1.1')`));
  await pg.exec(`insert into creator_applications(date_of_birth,consent_privacy,age_confirmed_18,privacy_policy_version,cultural_background,consent_cultural_background) values('1995-01-01',true,true,'1.2',array['European'],false)`);
  const profileSharingPolicy = await readFile(
    new URL("../../supabase-privacy-policy-profile-sharing.sql", import.meta.url), "utf8",
  );
  const historicConsents = (await pg.query(`select * from member_consent_records order by id`)).rows;
  await pg.exec(profileSharingPolicy);
  await pg.exec(profileSharingPolicy);
  assert.equal((await pg.query(`select policy_version from member_privacy_settings where id`)).rows[0].policy_version, "1.0-2026-10-27-profile-sharing");
  assert.deepEqual((await pg.query(`select * from member_consent_records order by id`)).rows, historicConsents);
  await assert.rejects(pg.exec(`insert into creator_applications(date_of_birth,consent_privacy,age_confirmed_18,privacy_policy_version) values('1995-01-01',true,true,'1.2')`));
  await pg.exec(`insert into creator_applications(date_of_birth,consent_privacy,age_confirmed_18,privacy_policy_version) values('1995-01-01',true,true,'1.0-2026-10-27-profile-sharing')`);
  const collaborationPolicy = await readFile(
    new URL("../../supabase-privacy-policy-collaboration-content-ai.sql", import.meta.url), "utf8",
  );
  const consentsBeforeCollaboration = (await pg.query(`select * from member_consent_records order by id`)).rows;
  await pg.exec(collaborationPolicy);
  await pg.exec(collaborationPolicy);
  assert.equal((await pg.query(`select policy_version from member_privacy_settings where id`)).rows[0].policy_version, "1.0-2026-11-01-collaboration-content-ai");
  assert.deepEqual((await pg.query(`select * from member_consent_records order by id`)).rows, consentsBeforeCollaboration);
  await assert.rejects(pg.exec(`insert into creator_applications(date_of_birth,consent_privacy,age_confirmed_18,privacy_policy_version) values('1995-01-01',true,true,'1.0-2026-10-27-profile-sharing')`));
  await pg.exec(`insert into creator_applications(date_of_birth,consent_privacy,age_confirmed_18,privacy_policy_version) values('1995-01-01',true,true,'1.0-2026-11-01-collaboration-content-ai')`);
  console.log(
    JSON.stringify(
      {
        result: "PASS",
        database: "Local PostgreSQL (PGlite)",
        checks: [
          "Additive migration and runtime triggers",
          "Required privacy consent",
          "UTC consent timestamps and optional contact opt-out",
          "Withdrawal removes invitation-list entries and queues external removal",
          "Member confirmation token",
          "Active membership protected from retention deletion",
          "Expired membership atomically claimed before deletion",
          "Consent records removed and files queued on deletion",
          "Migration and activation are idempotent",
          "RLS enabled on every member support table",
          "Direct public/authenticated member-table access revoked",
          "Restrictive private-storage policy",
          "Privileged maintenance functions cannot be invoked by public roles",
          "Policy 1.1 transition is idempotent, preserves old consents and requires the new version for registrations",
          "Policy 1.2 preserves all historic consent records and accepts cultural selections without cultural consent",
          "Supplied profile-sharing policy uses a unique acceptance revision without reusing or modifying historic consents",
          "Collaboration content and AI revision is idempotent, preserves historic consents and rejects the previous revision",
        ],
      },
      null,
      2,
    ),
  );
} finally {
  await pg.close();
}

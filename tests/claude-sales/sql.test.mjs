import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
const pg = await PGlite.create({extensions:{pgcrypto}});
const founder='10000000-0000-4000-8000-000000000001';
const alice='10000000-0000-4000-8000-000000000002';
const bob='10000000-0000-4000-8000-000000000003';
const leadA='20000000-0000-4000-8000-000000000001';
const leadB='20000000-0000-4000-8000-000000000002';
const hashes={founder:'a'.repeat(64),alice:'b'.repeat(64),bob:'c'.repeat(64)};
try {
  await pg.exec(`create role anon;create role authenticated;create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create function auth.jwt() returns jsonb language sql as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;`);
  await pg.exec(await readFile(new URL('../../supabase-sales-panel-setup.sql',import.meta.url),'utf8'));
  await pg.exec(`insert into auth.users values('${founder}'),('${alice}'),('${bob}');
    insert into sales_profiles(id,auth_user_id,email,full_name,role) values
    ('${founder}','${founder}','founder@example.test','Founder','founder_admin'),
    ('${alice}','${alice}','alice@example.test','Alice','sales_manager'),
    ('${bob}','${bob}','bob@example.test','Bob','sales_representative');
    select set_config('request.jwt.claim.sub','${founder}',false);
    insert into sales_leads(id,business_name,assigned_to) values
    ('${leadA}','Fixture A','${alice}'),('${leadB}','Fixture B','${bob}');
    select set_config('request.jwt.claim.sub','',false);`);
  const migration=await readFile(new URL('../../supabase-claude-sales-setup.sql',import.meta.url),'utf8');
  await pg.exec(migration);
  await pg.exec(migration);
  await pg.exec(`insert into claude_private.connections(token_hash,sales_profile_id,enabled,expires_at) values
    ('${hashes.founder}','${founder}',true,now()+interval '1 day'),
    ('${hashes.alice}','${alice}',true,now()+interval '1 day'),
    ('${hashes.bob}','${bob}',true,now()+interval '1 day');`);
  const call=async(hash,tool,args={}) => (await pg.query('select public.claude_sales_call($1,$2,$3::jsonb) result',[hash,tool,JSON.stringify(args)])).rows[0].result;
  assert.equal((await call(hashes.alice,'search_leads')).length,1);
  assert.equal((await call(hashes.founder,'search_leads')).length,2);
  await assert.rejects(call(hashes.alice,'get_lead',{lead_id:leadB}),/access denied/);
  await assert.rejects(call(hashes.alice,'update_lead',{lead_id:leadA,assigned_to:bob}),/forbidden field/);
  await assert.rejects(call(hashes.alice,'delete_lead',{lead_id:leadA}),/Unknown tool/);
  await assert.rejects(call('d'.repeat(64),'search_leads'),/access denied/);
  await call(hashes.alice,'update_lead',{lead_id:leadA,status:'Contacted',priority:'High',notes:'Fixture note',next_step:'Review',next_date:'2026-11-01T12:00:00Z'});
  const detail=await call(hashes.alice,'get_lead',{lead_id:leadA});
  assert.equal(detail.lead.updated_by,alice);
  assert.equal(detail.lead.status,'Contacted');
  assert.equal(detail.activities[0].note,'Fixture note');
  assert.equal(detail.next_step,'Review');
  await call(hashes.alice,'log_activity',{lead_id:leadA,notes:'Second note'});
  const draft=await call(hashes.alice,'create_draft',{lead_id:leadA,channel:'email',body:'Fixture draft'});
  assert.equal(draft.status,'draft');
  assert.equal((await call(hashes.alice,'list_drafts')).length,1);
  assert.equal((await call(hashes.bob,'list_drafts')).length,0);
  await pg.exec(`insert into claude_private.lead_notes(lead_id,do_not_contact) values('${leadB}',true);
    update claude_private.lead_notes set do_not_contact=true where lead_id='${leadA}';`);
  await assert.rejects(call(hashes.alice,'create_draft',{lead_id:leadA,channel:'email',body:'Refused'}),/Contact prohibited/);
  await call(hashes.alice,'update_lead',{lead_id:leadA,next_step:'Still prohibited'});
  assert.equal((await call(hashes.alice,'get_lead',{lead_id:leadA})).do_not_contact,true);
  await assert.rejects(call(hashes.alice,'create_draft',{lead_id:leadA,channel:'email',body:'Refused'}),/Contact prohibited/);
  await assert.rejects(call(hashes.alice,'add_lead',{business_name:'fixture b'}),/duplicate/);
  const added=await call(hashes.alice,'add_lead',{business_name:'Fixture C',phone:'+971 00 00'});
  assert.equal(added.status,'New');
  await assert.rejects(call(hashes.alice,'add_lead',{business_name:'Fixture D',phone:'+9710000'}),/duplicate/);
  assert.ok((await call(hashes.alice,'pipeline_summary')).some(row=>row.status==='New'));
  assert.equal((await call(hashes.alice,'search_leads',{limit:1000})).length,2);
  assert.equal((await pg.query("select count(*)::int as n from sales_audit_log where action like 'claude.%' and actor_id=$1",[alice])).rows[0].n>0,true);
  await pg.exec(`update claude_private.connections set enabled=false where token_hash='${hashes.alice}';`);
  await assert.rejects(call(hashes.alice,'search_leads'),/access denied/);
  await pg.exec(`update claude_private.connections set expires_at=now()-interval '1 day' where token_hash='${hashes.bob}';`);
  await assert.rejects(call(hashes.bob,'search_leads'),/access denied/);
  await pg.exec(`update sales_profiles set active=false where id='${founder}';`);
  await assert.rejects(call(hashes.founder,'search_leads'),/Active, linked/);
  for (const role of ['anon','authenticated']) {
    await pg.exec(`set role ${role}`);
    await assert.rejects(call(hashes.founder,'search_leads'),/permission denied/);
    await assert.rejects(pg.query('select * from claude_private.connections'),/permission denied/);
    await pg.exec('reset role');
  }
  assert.equal((await pg.query("select current_setting('request.jwt.claim.sub',true) as claim")).rows[0].claim,'');
  console.log('PASS: SQL migration rerun, all 8 tools, identity, owner isolation (including manager), field restrictions, duplicates, drafts, contact block, revocation, expiry, disabled human, private grants. Synthetic fixtures only.');
} finally {await pg.close();}

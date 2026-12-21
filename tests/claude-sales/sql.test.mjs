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
  await pg.exec(await readFile(new URL('../../supabase-sales-follow-up-activity.sql',import.meta.url),'utf8'));
  await pg.exec(`begin; select set_config('request.jwt.claim.sub','${bob}',true);`);
  const log=(id,date,status)=>pg.query('select public.sales_log_activity($1,$2,$3,$4,$5,$6)',[id,'Other','Other','Fixture note',date,status]);
  await log(leadB,null,'No follow-up');
  assert.equal((await pg.query('select count(*)::int n from sales_reminders')).rows[0].n,0);
  await log(leadB,'2030-01-10T09:00:00Z','Follow-up Needed');
  await log(leadB,'2030-01-12T09:00:00Z','Follow-up Needed');
  await log(leadB,null,'No follow-up');
  const scheduled=await pg.query('select r.assigned_to,r.due_at=l.next_follow_up_at as synced,l.meeting_at,r.due_at from sales_reminders r join sales_leads l on r.lead_id=l.id');
  assert.equal(scheduled.rows.length,1);
  assert.equal(scheduled.rows[0].assigned_to,bob);
  assert.equal(scheduled.rows[0].synced,true);
  assert.equal(scheduled.rows[0].meeting_at,null);
  assert.equal(new Date(scheduled.rows[0].due_at).toISOString(),'2030-01-12T09:00:00.000Z');
  await assert.rejects(log(leadA,null,'No follow-up'),/assigned owner/);
  await pg.exec('rollback');
  console.log('PASS: assigned representative, protected lead, note, scheduling, rescheduling and separate meeting date.');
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
  await call(hashes.alice,'update_lead',{lead_id:leadA,email:'clinic@example.test'});
  assert.equal((await call(hashes.alice,'get_lead',{lead_id:leadA})).lead.email,'clinic@example.test');
  await assert.rejects(call(hashes.alice,'update_lead',{lead_id:leadA,email:'a@example.test\r\nBcc: b@example.test'}),/Invalid email/);
  const emailDraft = await call(hashes.alice,'create_draft',{
    lead_id:leadA,channel:'email',body:'Fixture email',to_email:'clinic@example.test'
  });
  assert.equal(emailDraft.mailbox_pending,true);
  assert.equal((await call(hashes.alice,'sync_draft',{draft_id:emailDraft.id})).status,'draft');
  await assert.rejects(call(hashes.bob,'sync_draft',{draft_id:emailDraft.id}),/Draft access denied/);
  await assert.rejects(call(hashes.bob,'delete_draft',{draft_id:emailDraft.id}),/Draft access denied/);
  const claim = async id => (await pg.query('select public.claude_mailbox_claim($1) as job',[id])).rows[0].job;
  const finish = async (job,sentAt=null) => (await pg.query(
    'select public.claude_mailbox_finish($1,$2,$3,$4) as finished',
    [job.id,job.mailbox_revision,job.mailbox_lease_until,sentAt]
  )).rows[0].finished;
  const firstJob = await claim(emailDraft.id);
  assert.equal(firstJob.to_email,'clinic@example.test');
  assert.equal(await claim(emailDraft.id),null);
  await call(hashes.alice,'update_draft',{draft_id:emailDraft.id,subject:'New subject'});
  assert.equal(await finish(firstJob),false);
  await pg.query("update claude_private.drafts set mailbox_lease_until=now()-interval '1 second' where id=$1",[emailDraft.id]);
  const editedJob = await claim(emailDraft.id);
  assert.equal(editedJob.subject,'New subject');
  assert.equal(await finish(editedJob,'2026-11-14T12:00:00Z'),true);
  assert.equal(await claim(emailDraft.id),null);
  const afterSend = await call(hashes.alice,'get_lead',{lead_id:leadA});
  assert.equal(afterSend.drafts.find(item=>item.id===emailDraft.id).status,'sent');
  assert.equal((await call(hashes.alice,'sync_draft',{draft_id:emailDraft.id})).status,'sent');
  assert.equal(afterSend.activities.filter(item=>item.activity_type==='Email Sent').length,1);
  await assert.rejects(call(hashes.alice,'delete_draft',{draft_id:emailDraft.id}),/Draft cannot be modified/);
  await call(hashes.alice,'delete_draft',{draft_id:draft.id});
  assert.equal((await call(hashes.alice,'list_drafts')).some(item=>item.id===draft.id),false);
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
  assert.ok((await call(hashes.alice,'pipeline_summary')).by_status.New);
  assert.equal((await call(hashes.alice,'search_leads',{limit:1000})).length,2);
  assert.equal((await pg.query("select count(*)::int as n from sales_audit_log where action like 'claude.%' and actor_id=$1",[alice])).rows[0].n>0,true);
  const admin=(tool,args)=>call(hashes.founder,tool,args);
  const batch=await admin('add_leads_bulk',{leads:[
    {venue_name:'X',contact_name:'Test Contact',area:'Dubai',category:'clinic',priority:'A',owner:'Alice',instagram_handle:'@clinic',notes:'Original'},
    {venue_name:'Y',email:'y@example.test'}, {venue_name:'Z'}, {venue_name:'XX',instagram_handle:'Clinic'}, {venue_name:'YY',email:'Y@example.test'}]});
  assert.deepEqual(batch.map(b=>b.result),['added','added','added','already existed','already existed']);
  const lead_id=batch[0].lead_id;
  assert.equal(batch[3].lead_id,lead_id);
  await admin('update_lead',{lead_id,status:'Replied',notes:'New note',next_follow_up_date:'2030-01-01',deal_value:4000,package_interest:'Signature'});
  assert.equal((await admin('search_leads',{text:'Contact',area:['Dubai'],owner:'Alice',status:['New','Replied'],priority:'A',category:'clinic',due_before:'2030-01-01'})).length,1);
  await admin('log_activity',{lead_id,by:'Founder',type:'DM',date:'2026-12-10',text:'Reported DM'});
  await assert.rejects(admin('log_activity',{lead_id,by:'Bob',text:'impersonation'}));
  const check=await admin('get_lead',{lead_id});
  assert.equal(check.lead.notes.length,3);
  assert.equal(check.lead.deal_value,'4000');
  const changes=await admin('list_changes',{since:'yesterday',owner:'Alice'});
  assert(changes.changes.some(c=>c.requested_by==='Founder' && c.old_value?.status==='New' && c.new_value.status==='Replied'));
  assert.equal((await admin('pipeline_summary')).by_category['Clinics & Aesthetics'],1);
  await admin('update_lead',{lead_id,status:'Do not contact'});
  await assert.rejects(admin('create_draft',{lead_id,body:'test',channel:'email'}),/prohibited/);
  const hundred=Array.from({length:100},(_,i)=>({venue_name:'Batch '+i}));
  assert.equal((await admin('add_leads_bulk',{leads:hundred})).filter(x=>x.result==='added').length,100);
  await assert.rejects(admin('add_leads_bulk',{leads:[...hundred,{}]}));
  console.log('PASS: 3 added, 2 duplicates, filters, notes, attribution, changes, DNC, 100/101.');
  await pg.exec(`update claude_private.connections set enabled=false where token_hash='${hashes.alice}';`);
  await assert.rejects(call(hashes.alice,'search_leads'),/access denied/);
  await pg.exec(`update claude_private.connections set expires_at=now()-interval '1 day' where token_hash='${hashes.bob}';`);
  await assert.rejects(call(hashes.bob,'search_leads'),/expired/);
  await pg.exec(`update sales_profiles set active=false where id='${founder}';`);
  await assert.rejects(call(hashes.founder,'search_leads'),/Active, linked/);
  for (const role of ['anon','authenticated']) {
    await pg.exec(`set role ${role}`);
    await assert.rejects(call(hashes.founder,'search_leads'),/permission denied/);
    await assert.rejects(pg.query('select * from claude_private.connections'),/permission denied/);
    await pg.exec('reset role');
  }
  assert.equal((await pg.query("select current_setting('request.jwt.claim.sub',true) as claim")).rows[0].claim,'');
  console.log('PASS: SQL migration rerun, Sales tools, identity, owner isolation (including manager), field restrictions, duplicates, drafts, contact block, revocation, expiry, disabled human, private grants. Synthetic fixtures only.');
} finally {await pg.close();}

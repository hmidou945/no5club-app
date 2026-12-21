import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {validateCreator} from '../../integrations/claude-desktop/creator-tools.mjs';

const db = await PGlite.create();
const policy = '1.0-2026-11-01-collaboration-content-ai';
const id = '00000000-0000-4000-8000-000000000001';
const sales = 'a'.repeat(64), key = 'b'.repeat(64);
const call = async (tool,args,hash=key) => (await db.query(
  'select public.claude_creator_read($1,$2,$3,$4) as data',[sales,hash,tool,JSON.stringify(args)])).rows[0].data;
try {
  await db.exec(`create role anon;create role authenticated;create role service_role;
    create schema auth;create schema claude_private;
    create table auth.users(id uuid,email text);
    create table sales_leads(id uuid primary key,business_name text); insert into sales_leads values('${id}','Fixture');
    create table sales_profiles(id uuid,auth_user_id uuid,email text,role text,active boolean);
    create table member_operators(email text,auth_user_id uuid,role text,active boolean);
    create table claude_private.connections(id uuid primary key,token_hash text,sales_profile_id uuid,enabled boolean,expires_at timestamptz);
    create table creator_applications(id uuid primary key default gen_random_uuid(), created_at timestamptz default now(), first_name text,
      nationality text,location text,date_of_birth date,followers jsonb,social_handles jsonb,insights jsonb,
      interests text[],languages text[],creator_types text[],collaboration_types text[],profile_photo_path text,rate_card_path text,
      advertiser_permit_number text, advertiser_permit_expiry date,consent_privacy boolean,registration_state text,privacy_policy_version text,
      email text,phone text,consent_contact boolean,internal_notes text);
    insert into auth.users values('${id}','fixture@example.invalid');
    insert into sales_profiles values('${id}','${id}','fixture@example.invalid','founder_admin',true);
    insert into member_operators values('fixture@example.invalid',null,'founder_admin',true);
    insert into claude_private.connections values('${id}','${sales}','${id}',true,now()+interval '1 day');`);
  const sql=await readFile(new URL('../../supabase-claude-creator-search.sql',import.meta.url),'utf8');
  await db.exec(sql);await db.exec(sql);
  await assert.rejects(call('search_creators',{}));
  await db.exec(`insert into claude_private.creator_access values('${id}','${key}');
    insert into creator_applications(id,first_name,nationality,location,date_of_birth,followers,social_handles,insights,
      interests,languages,creator_types,collaboration_types,advertiser_permit_number,advertiser_permit_expiry,consent_privacy,registration_state,privacy_policy_version,email)
    values('${id}','Fixture','Russia','Jumeirah',current_date-interval '27 years','{"instagram":"25K–50K"}','{"Instagram":"fixture"}',
      '{"avg_reel_views":"6.5K","engagement_rate":"2.5"}','{Beauty,Skincare}','{English}','{Influencer,Model}','{Paid,Gifted}','PRIVATE',current_date+30,true,'complete','${policy}','private@example.invalid');
    insert into creator_applications(first_name,consent_privacy,registration_state,privacy_policy_version)
    select 'Other',true,'complete','${policy}' from generate_series(1,35);`);
  const filters={type:'both',nationality:['russian'],categories:['beauty'],followers_min:20000,followers_max:50000,
    avg_views_min:5000,area:['Jumeirah'],collaboration_type:'both',permit_valid:true,age_range:'25-30',languages:['English'],limit:25};
  validateCreator('search_creators',filters);
  const rows=await call('search_creators',filters);
  assert.equal(rows.length,1);assert.equal(rows[0].age_range,'25-30');assert.equal(rows[0].avg_views,6500);
  assert(!JSON.stringify(rows).includes('PRIVATE'));assert(!JSON.stringify(rows).includes('private@example'));
  assert.equal(rows[0].instagram_handle,'fixture');
  assert.equal((await call('search_creators',{...filters,exclude_ids:[id]})).length,0);
  assert.equal((await call('search_creators',{...filters,followers_max:30000})).length,0);
  assert.equal((await call('search_creators',{limit:100})).length,25);
  for(const condition of ["consent_privacy=false","registration_state='incomplete'","privacy_policy_version='old'"]){
    await db.exec('begin;update creator_applications set '+condition);
    assert.deepEqual(await call('get_creator',{creator_id:id}),[]);
    await db.exec('rollback');
  }
  assert.deepEqual(await call('get_creator',{creator_id:id}),[{...rows[0],collaboration_history:[]}]);
  const logs=await db.query('select filters,result_count,called_at from claude_private.creator_search_log');
  assert.equal(logs.rows.length,5);assert.deepEqual(logs.rows[0].filters,filters);assert.equal(logs.rows[0].result_count,1);
  const client_id=id,cycle_start='2026-12-01';
  await call('update_client_brief',{client_id,cycle_start,categories:['Beauty'],influencers:1});
  assert.equal((await call('match_creators',{client_id,number_needed:5}))[0].creator_id,id);
  await call('update_visit',{client_id,cycle_start,creator_id:id,status:'confirmed',visit_at:'2026-12-14T10:00:00Z'});
  assert.equal((await call('list_visits',{client_id})).length,1);
  assert.deepEqual(await call('match_creators',{client_id,number_needed:5}),[]);
  const msg={client_id,creator_ids:[id],template:'invitation'};
  await assert.rejects(call('prepare_messages',msg));
  await db.exec("update creator_applications set consent_contact=true,phone='+971000000000'");
  const {batch_id}=await call('prepare_messages',msg);
  await assert.rejects(call('send_approved_messages',{batch_id}));
  const job=async(op,args={})=>(await db.query('select public.n5_message_job($1,$2) r',[op,JSON.stringify({batch_id,reviewer:id,...args})])).rows[0].r;
  await assert.rejects(job('claim'));
  assert.equal((await job('review')).length,1);
  await job('approve');
  const [delivery]=await job('claim');
  assert(delivery.phone);
  assert.deepEqual(await job('claim'),[]);
  await job('finish',{id:delivery.id,status:'accepted',provider_id:'synthetic'});
  for(const status of ['delivered','read','sent','replied'])await job('event',{provider_id:'synthetic',status});
  assert.equal((await call('message_status',{batch_id}))[0].status,'replied');
  assert(!JSON.stringify(await call('message_status',{batch_id})).includes('971000'));
  const second=await call('prepare_messages',msg);
  await job('approve',second);
  await db.exec('update creator_applications set consent_contact=false');
  assert.deepEqual(await job('claim',second),[]);
  console.log('PASS: consent recheck, approval, single claim, status ordering, no phone returned.');
  await assert.rejects(call('search_creators',{},sales));
  await db.exec("update member_operators set role='operations'");
  await assert.rejects(call('get_creator',{creator_id:id}));
  await db.exec('set role authenticated');await assert.rejects(call('search_creators',{}));await db.exec('reset role');
  for(const args of [{email:'private'},{limit:26},{age_range:'30-20'},{exclude_ids:['invalid']},{followers_min:10,followers_max:5}])
    assert.throws(()=>validateCreator('search_creators',args));
  console.log('PASS Creator search: roles, dedicated keys, consent, completed registration, projection, combined filters, cap, detail, audit and RPC permissions.');
} finally {await db.close();}

-- Phase 1: additive migration. Existing registrations continue until the new server is deployed.
begin;
create extension if not exists pgcrypto;

create table if not exists public.member_privacy_settings (
  id boolean primary key default true check (id),
  policy_version text not null default '1.0',
  server_access_only boolean not null default false
);
insert into public.member_privacy_settings(id) values(true) on conflict do nothing;

create table if not exists public.member_operators (
  email text primary key check (email = lower(email)),
  auth_user_id uuid references auth.users(id) on delete set null,
  role text not null check (role in ('founder_admin','operations')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.member_operators(email,role)
select lower(email),'founder_admin' from public.admin_users on conflict do nothing;

alter table public.creator_applications
  add column if not exists consent_privacy boolean,
  add column if not exists consent_contact boolean,
  add column if not exists age_confirmed_18 boolean,
  add column if not exists consent_cultural_background boolean,
  add column if not exists privacy_policy_version text,
  add column if not exists consented_at timestamptz,
  add column if not exists advertiser_permit_number text,
  add column if not exists advertiser_permit_expiry date,
  add column if not exists registration_state text not null default 'complete',
  add column if not exists last_member_activity_at timestamptz,
  add column if not exists retention_reminded_at timestamptz,
  add column if not exists policy_reminded_version text;
alter table public.business_requests
  add column if not exists consent_privacy boolean,
  add column if not exists consent_contact boolean,
  add column if not exists age_confirmed_18 boolean,
  add column if not exists privacy_policy_version text,
  add column if not exists consented_at timestamptz,
  add column if not exists registration_state text not null default 'complete',
  add column if not exists last_member_activity_at timestamptz,
  add column if not exists retention_reminded_at timestamptz,
  add column if not exists policy_reminded_version text;
update public.creator_applications set last_member_activity_at = created_at where last_member_activity_at is null;
update public.business_requests set last_member_activity_at = created_at where last_member_activity_at is null;

create table if not exists public.member_consent_records (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null,
  form text not null check(form in ('creator','business')),
  consent_privacy boolean,
  consent_contact boolean,
  age_confirmed_18 boolean,
  consent_cultural_background boolean,
  privacy_policy_version text,
  consented_at timestamptz,
  recorded_at timestamptz not null default now()
);
create index if not exists member_consent_lookup on public.member_consent_records(form,member_id);

create table if not exists public.member_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_email text not null,
  actor_role text not null,
  action text not null,
  form text,
  member_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.member_contact_lists (
  member_id uuid not null,
  form text not null check(form in ('creator','business')),
  channel text not null check(channel in ('email','whatsapp','phone')),
  primary key(form,member_id,channel),
  created_at timestamptz not null default now()
);

create table if not exists public.member_privacy_tasks (
  id uuid primary key default gen_random_uuid(),
  member_id uuid,
  form text not null check(form in ('creator','business')),
  action text not null,
  channel text not null,
  status text not null default 'pending' check(status in ('pending','completed')),
  completed_by text,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists member_pending_privacy_task on public.member_privacy_tasks(form,member_id,action,channel) where status='pending';

create table if not exists public.member_privacy_tokens (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  member_id uuid not null,
  form text not null check(form in ('creator','business')),
  purpose text not null check(purpose in ('review','retention')),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.member_file_deletions (
  object_path text primary key,
  requested_at timestamptz not null default now(),
  attempts integer not null default 0,
  last_error text
);

create table if not exists public.member_request_limits (
  request_hash text not null,
  window_start timestamptz not null,
  attempts integer not null default 1,
  primary key(request_hash,window_start)
);
create table if not exists public.member_privacy_job (
  id boolean primary key default true check(id),
  locked_until timestamptz not null default now(),
  last_completed_at timestamptz,
  last_result jsonb
);
create or replace function public.member_claim_privacy_job()
returns boolean language plpgsql security definer set search_path=public as $$
declare claimed boolean;
begin
  insert into member_privacy_job(id,locked_until) values(true,now()+interval '10 minutes')
  on conflict(id) do update set locked_until=excluded.locked_until where member_privacy_job.locked_until<now()
  returning true into claimed;
  return coalesce(claimed,false);
end $$;
revoke all on function public.member_claim_privacy_job() from public,anon,authenticated;
grant execute on function public.member_claim_privacy_job() to service_role;
create or replace function public.member_allow_registration(p_hash text)
returns boolean language plpgsql security definer set search_path = public as $$
declare n integer; w timestamptz := date_trunc('hour',now());
begin
  insert into member_request_limits(request_hash,window_start) values(p_hash,w)
  on conflict(request_hash,window_start) do update set attempts=member_request_limits.attempts+1
  returning attempts into n;
  delete from member_request_limits where window_start < now()-interval '2 days';
  return n <= 10;
end $$;
revoke all on function public.member_allow_registration(text) from public,anon,authenticated;
grant execute on function public.member_allow_registration(text) to service_role;

create or replace function public.member_stamp_consent()
returns trigger language plpgsql security definer set search_path=public as $$
declare v text; strict_mode boolean; data jsonb := to_jsonb(new);
begin
  select policy_version,server_access_only into v,strict_mode from member_privacy_settings where id;
  if TG_OP='INSERT' then
    new.last_member_activity_at := now();
    if strict_mode and (new.consent_privacy is distinct from true or new.privacy_policy_version is distinct from v) then
      raise exception 'Privacy consent and the current policy version are required' using errcode='23514';
    end if;
    if TG_TABLE_NAME='creator_applications' and strict_mode then
      if (data->>'age_confirmed_18')::boolean is distinct from true or data->>'date_of_birth' is null
         or (data->>'date_of_birth')::date > (current_date-interval '18 years')::date then
        raise exception 'Creator must be at least eighteen' using errcode='23514';
      end if;
    end if;
    if new.consent_privacy then new.consented_at := now(); end if;
  elsif new.privacy_policy_version is distinct from old.privacy_policy_version and new.consent_privacy then
    if new.privacy_policy_version is distinct from v then raise exception 'Invalid policy version'; end if;
    new.consented_at := now();
  end if;
  return new;
end $$;

create or replace function public.member_record_consent()
returns trigger language plpgsql security definer set search_path=public as $$
declare f text := case when TG_TABLE_NAME='creator_applications' then 'creator' else 'business' end;
  data jsonb := to_jsonb(new);
begin
  if TG_OP='INSERT' or new.consent_privacy is distinct from old.consent_privacy
    or new.consent_contact is distinct from old.consent_contact
    or new.privacy_policy_version is distinct from old.privacy_policy_version
    or data->'consent_cultural_background' is distinct from to_jsonb(old)->'consent_cultural_background'
    or new.consented_at is distinct from old.consented_at then
    insert into member_consent_records(member_id,form,consent_privacy,consent_contact,age_confirmed_18,consent_cultural_background,privacy_policy_version,consented_at)
    values(new.id,f,new.consent_privacy,new.consent_contact,new.age_confirmed_18,(data->>'consent_cultural_background')::boolean,new.privacy_policy_version,new.consented_at);
  end if;
  if TG_OP='UPDATE' and ((new.consent_contact is false and old.consent_contact is distinct from false)
    or (new.consent_privacy is false and old.consent_privacy is distinct from false)) then
    delete from member_contact_lists where form=f and member_id=new.id;
    insert into member_privacy_tasks(member_id,form,action,channel)
    values(new.id,f,'remove_external_contact','whatsapp') on conflict do nothing;
  end if;
  return new;
end $$;

create or replace function public.member_apply_privacy_choice(p_hash text,p_action text,p_version text,p_contact boolean default false,p_adult boolean default false)
returns boolean language plpgsql security definer set search_path=public as $$
declare t member_privacy_tokens; tbl text; v text; member_data jsonb;
begin
  select * into t from member_privacy_tokens where token_hash=p_hash and used_at is null and expires_at>now() for update;
  if not found then raise exception 'Invalid or expired review link'; end if;
  tbl := case when t.form='creator' then 'creator_applications' else 'business_requests' end;
  select policy_version into v from member_privacy_settings where id;
  execute format('select to_jsonb(m) from %I m where id=$1 for update',tbl) into member_data using t.member_id;
  if member_data is null then raise exception 'Member not found'; end if;
  if member_data->>'registration_state'='deleting' then raise exception 'Deletion is already in progress'; end if;
  if p_action='confirm' then
    if p_version is distinct from v or (t.form='creator' and p_adult is distinct from true) then raise exception 'Current privacy and age confirmation are required'; end if;
    if t.form='creator' and member_data->>'date_of_birth' is not null and (member_data->>'date_of_birth')::date>(current_date-interval '18 years')::date then raise exception 'Creator must be eighteen'; end if;
    execute format('update %I set consent_privacy=true,consent_contact=$1,age_confirmed_18=$2,privacy_policy_version=$3,consented_at=now(),last_member_activity_at=now(),retention_reminded_at=null,policy_reminded_version=null where id=$4',tbl)
      using case when t.form='creator' then coalesce(p_contact,false) else false end,case when t.form='creator' then true else null end,v,t.member_id;
  elsif p_action='withdraw_contact' then
    execute format('update %I set consent_contact=false where id=$1',tbl) using t.member_id;
  elsif p_action='withdraw_privacy' then
    execute format('update %I set consent_privacy=false,consent_contact=false where id=$1',tbl) using t.member_id;
    if t.form='creator' then update creator_applications set cultural_background='{}',consent_cultural_background=false where id=t.member_id; end if;
  else raise exception 'Invalid choice'; end if;
  update member_privacy_tokens set used_at=now() where id=t.id;
  insert into member_audit_log(actor_email,actor_role,action,form,member_id) values('member','member',p_action,t.form,t.member_id);
  return true;
end $$;
revoke all on function public.member_apply_privacy_choice(text,text,text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.member_apply_privacy_choice(text,text,text,boolean,boolean) to service_role;

create or replace function public.member_orphan_uploads()
returns table(object_path text) language sql security definer set search_path=public as $$
  select o.name from storage.objects o
  where o.bucket_id='creator-uploads' and o.created_at<now()-interval '6 months'
    and not exists(select 1 from creator_applications c where o.name=c.profile_photo_path or o.name=c.rate_card_path
      or o.name=any(coalesce(c.insight_file_paths,'{}'::text[]))
      or o.name=c.insights->>'rate_card_path'
      or (jsonb_typeof(c.insights->'insight_file_paths')='array' and c.insights->'insight_file_paths' ? o.name))
  limit 200;
$$;
revoke all on function public.member_orphan_uploads() from public,anon,authenticated;
grant execute on function public.member_orphan_uploads() to service_role;

create or replace function public.member_claim_retention_delete(p_form text,p_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare tbl text; data jsonb;
begin
  if p_form not in ('creator','business') then raise exception 'Invalid form'; end if;
  tbl := case when p_form='creator' then 'creator_applications' else 'business_requests' end;
  execute format('select to_jsonb(m) from %I m where id=$1 for update',tbl) into data using p_id;
  if data is null then return null; end if;
  if (data->>'registration_state'='incomplete' and (data->>'created_at')::timestamptz<now()-interval '6 months')
    or (p_form='creator' and data->>'registration_state'='complete'
      and (data->>'last_member_activity_at')::timestamptz<now()-interval '24 months'
      and (data->>'retention_reminded_at')::timestamptz<now()-interval '30 days') then
    execute format('update %I set registration_state=''deleting'' where id=$1',tbl) using p_id;
    return data;
  end if;
  return null;
end $$;
revoke all on function public.member_claim_retention_delete(text,uuid) from public,anon,authenticated;
grant execute on function public.member_claim_retention_delete(text,uuid) to service_role;

create or replace function public.member_delete_related()
returns trigger language plpgsql security definer set search_path=public as $$
declare f text := case when TG_TABLE_NAME='creator_applications' then 'creator' else 'business' end;
  data jsonb := to_jsonb(old); item text;
begin
  if f='creator' then
    for item in select value from jsonb_array_elements_text(
      jsonb_build_array(data->>'profile_photo_path',data->>'rate_card_path',data#>>'{insights,rate_card_path}')
      || coalesce(data->'insight_file_paths','[]'::jsonb)
      || coalesce(data#>'{insights,insight_file_paths}','[]'::jsonb)) loop
      if item is not null and item<>'' then insert into member_file_deletions(object_path) values(item) on conflict do nothing; end if;
    end loop;
  end if;
  delete from member_consent_records where form=f and member_id=old.id;
  delete from member_privacy_tokens where form=f and member_id=old.id;
  delete from member_contact_lists where form=f and member_id=old.id;
  delete from member_privacy_tasks where form=f and member_id=old.id;
  return old;
end $$;

do $$ declare t text; begin
  foreach t in array array['creator_applications','business_requests'] loop
    execute format('drop trigger if exists member_stamp_consent on public.%I',t);
    execute format('create trigger member_stamp_consent before insert or update on public.%I for each row execute function public.member_stamp_consent()',t);
    execute format('drop trigger if exists member_record_consent on public.%I',t);
    execute format('create trigger member_record_consent after insert or update on public.%I for each row execute function public.member_record_consent()',t);
    execute format('drop trigger if exists member_delete_related on public.%I',t);
    execute format('create trigger member_delete_related before delete on public.%I for each row execute function public.member_delete_related()',t);
    execute format('alter table public.%I enable row level security',t);
    execute format('grant all on public.%I to service_role',t);
  end loop;
  foreach t in array array['member_privacy_settings','member_operators','member_consent_records','member_audit_log','member_contact_lists','member_privacy_tasks','member_privacy_tokens','member_file_deletions','member_request_limits','member_privacy_job'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon,authenticated',t);
    execute format('grant all on public.%I to service_role',t);
  end loop;
end $$;
update storage.buckets set public=false where id='creator-uploads';
commit;

-- Run supabase-privacy-activate.sql only after the server key and new deployment are verified.

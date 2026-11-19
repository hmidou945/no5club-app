-- Prepared integration only. Applying this migration does NOT authorize an AI account.
-- Existing authenticated Sales users retain their current permissions.
begin;

create schema if not exists claude_private;
revoke all on schema claude_private from public, anon, authenticated;

create table if not exists claude_private.connections (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  sales_profile_id uuid not null references public.sales_profiles(id),
  enabled boolean not null default false,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table if not exists claude_private.lead_notes (
  lead_id uuid primary key references public.sales_leads(id) on delete cascade,
  next_step text,
  lost_reason text,
  do_not_contact boolean not null default false
);
create table if not exists claude_private.drafts (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.sales_leads(id),
  channel text not null check(channel in ('email','whatsapp','instagram')),
  subject text not null default '',
  body text not null,
  status text not null default 'draft' check(status = 'draft'),
  created_by uuid not null references public.sales_profiles(id),
  connection_id uuid not null references claude_private.connections(id),
  created_at timestamptz not null default now()
);
alter table claude_private.connections enable row level security;
alter table claude_private.lead_notes enable row level security;
alter table claude_private.drafts enable row level security;
alter table claude_private.drafts add column if not exists to_email text;
alter table claude_private.drafts add column if not exists sent_at timestamptz;
alter table claude_private.drafts add column if not exists mailbox_revision uuid;
alter table claude_private.drafts add column if not exists mailbox_synced_revision uuid;
alter table claude_private.drafts add column if not exists mailbox_lease_until timestamptz;
alter table claude_private.drafts drop constraint if exists drafts_status_check;
alter table claude_private.drafts add constraint drafts_status_check check(status in ('draft','sent','deleted'));
revoke all on all tables in schema claude_private from public, anon, authenticated;

-- Only the website's server role can call this broker. Never grant it to clients.
create or replace function public.claude_sales_call(p_token_hash text, p_tool text, p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, claude_private
as $$
declare
  connection claude_private.connections;
  actor public.sales_profiles;
  lead public.sales_leads;
  v_lead_id uuid;
  result jsonb;
  allowed text[];
  previous_claims text := current_setting('request.jwt.claims', true);
  previous_sub text := current_setting('request.jwt.claim.sub', true);
begin
  select * into connection from claude_private.connections c
    where c.token_hash = p_token_hash and c.enabled and c.expires_at > now();
  if connection.id is null then raise exception 'Claude access denied' using errcode = '42501'; end if;
  select * into actor from public.sales_profiles where id = connection.sales_profile_id and active;
  if actor.id is null or actor.auth_user_id is null then
    raise exception 'Active, linked Sales account required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_args) <> 'object' or octet_length(p_args::text) > 24000 then
    raise exception 'Invalid arguments' using errcode = '22023';
  end if;
  allowed := case p_tool
    when 'search_leads' then array['text','status','category','priority','due_before','limit']
    when 'get_lead' then array['lead_id']
    when 'update_lead' then array['lead_id','status','priority','next_date','next_step','lost_reason','notes','email']
    when 'add_lead' then array['business_name','category','location','website','email','phone','contact_name']
    when 'log_activity' then array['lead_id','notes']
    when 'create_draft' then array['lead_id','channel','subject','body','to_email']
    when 'update_draft' then array['draft_id','subject','body','to_email']
    when 'delete_draft' then array['draft_id']
    when 'sync_draft' then array['draft_id']
    when 'list_drafts' then array['lead_id','limit']
    when 'pipeline_summary' then array[]::text[]
    else null end;
  if allowed is null or exists(select 1 from jsonb_object_keys(p_args) k where not (k = any(allowed))) then
    raise exception 'Unknown tool or forbidden field' using errcode = '22023';
  end if;

  -- Existing CRM triggers resolve the real human actor, never an AI admin account.
  perform set_config('request.jwt.claims', jsonb_build_object('sub',actor.auth_user_id,'email',actor.email)::text, true);
  perform set_config('request.jwt.claim.sub', actor.auth_user_id::text, true);
  if p_args ? 'lead_id' then
    v_lead_id := (p_args->>'lead_id')::uuid;
    -- Lock ownership and contact restrictions for the entire operation.
    select * into lead from public.sales_leads l where l.id = v_lead_id
      and (actor.role = 'founder_admin' or l.assigned_to = actor.id) for update;
    if lead.id is null then raise exception 'Lead access denied' using errcode = '42501'; end if;
  elsif p_tool in ('get_lead','update_lead','log_activity','create_draft') then
    raise exception 'lead_id required' using errcode = '22023';
  end if;

  if p_tool = 'search_leads' then
    select coalesce(jsonb_agg(to_jsonb(q)), '[]') into result from (
      select l.id,l.business_name,l.category,l.status,l.priority,l.location,l.website,
        l.email,l.phone,l.contact_name,l.assigned_to,l.next_follow_up_at,
        n.next_step,coalesce(n.do_not_contact,false) as do_not_contact
      from public.sales_leads l left join claude_private.lead_notes n on n.lead_id=l.id
      where (actor.role='founder_admin' or l.assigned_to=actor.id)
        and (not p_args ? 'text' or l.business_name ilike '%' || (p_args->>'text') || '%')
        and (not p_args ? 'status' or l.status=p_args->>'status')
        and (not p_args ? 'category' or l.category=p_args->>'category')
        and (not p_args ? 'priority' or l.priority=p_args->>'priority')
        and (not p_args ? 'due_before' or l.next_follow_up_at <= (p_args->>'due_before')::timestamptz)
      order by l.created_at desc,l.id limit least(100,greatest(1,coalesce((p_args->>'limit')::int,25)))
    ) q;
  elsif p_tool = 'get_lead' then
    result := jsonb_build_object('lead',jsonb_build_object(
      'id',lead.id,'business_name',lead.business_name,'category',lead.category,
      'status',lead.status,'priority',lead.priority,'location',lead.location,
      'website',lead.website,'email',lead.email,'phone',lead.phone,
      'contact_name',lead.contact_name,'contact_role',lead.contact_role,
      'assigned_to',lead.assigned_to,'next_follow_up_at',lead.next_follow_up_at,
      'updated_by',lead.updated_by),'next_step',
      (select next_step from claude_private.lead_notes where lead_notes.lead_id=lead.id),
      'lost_reason',(select lost_reason from claude_private.lead_notes where lead_notes.lead_id=lead.id),
      'do_not_contact',coalesce((select do_not_contact from claude_private.lead_notes where lead_notes.lead_id=lead.id),false),
      'activities',coalesce((select jsonb_agg(to_jsonb(q)) from (
        select activity_type,outcome,note,created_at from public.sales_activities where sales_activities.lead_id=lead.id
        order by created_at desc limit 100) q),'[]'),
      'drafts',coalesce((select jsonb_agg(to_jsonb(q)) from (
        select id,channel,subject,body,status,created_at,to_email,sent_at from claude_private.drafts
        where drafts.lead_id=lead.id and status <> 'deleted'
        order by created_at desc limit 100) q),'[]'));
  elsif p_tool = 'pipeline_summary' then
    select coalesce(jsonb_agg(to_jsonb(q)),'[]') into result from (
      select status,count(*) as total from public.sales_leads
      where actor.role='founder_admin' or assigned_to=actor.id group by status order by status) q;
  elsif p_tool = 'add_lead' then
    if length(trim(coalesce(p_args->>'business_name',''))) not between 1 and 250 then
      raise exception 'Business name required' using errcode='22023';
    end if;
    -- Serialize duplicate checks, including across separate assistant connections.
    perform pg_advisory_xact_lock(512031);
    if exists(select 1 from public.sales_leads l where
      lower(trim(l.business_name))=lower(trim(p_args->>'business_name')) or
      (nullif(regexp_replace(p_args->>'phone','[^0-9+]','','g'),'') is not null and
       regexp_replace(l.phone,'[^0-9+]','','g')=regexp_replace(p_args->>'phone','[^0-9+]','','g'))) then
      raise exception 'Possible duplicate: ask a human to check' using errcode='23505';
    end if;
    insert into public.sales_leads(business_name,category,location,website,email,phone,contact_name,assigned_to,status)
    values(trim(p_args->>'business_name'),coalesce(p_args->>'category','Beauty'),p_args->>'location',
      nullif(p_args->>'website',''),nullif(p_args->>'email',''),nullif(p_args->>'phone',''),
      p_args->>'contact_name',actor.id,'New') returning id into v_lead_id;
    result := jsonb_build_object('id',v_lead_id,'status','New','requires_human_check',true);
  elsif p_tool = 'update_lead' then
    if p_args ? 'email' and (
      jsonb_typeof(p_args->'email') <> 'string'
      or length(p_args->>'email') > 254
      or (p_args->>'email') !~ '^[a-zA-Z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+([.][a-zA-Z0-9-]+)+$'
    ) then
      raise exception 'Invalid email address' using errcode='22023';
    end if;
    update public.sales_leads set
      email=case when p_args ? 'email' then p_args->>'email' else email end,
      status=case when p_args ? 'status' then p_args->>'status' else status end,
      priority=case when p_args ? 'priority' then p_args->>'priority' else priority end,
      next_follow_up_at=case when p_args ? 'next_date' then (p_args->>'next_date')::timestamptz else next_follow_up_at end
      where id=lead.id;
    insert into claude_private.lead_notes(lead_id,next_step,lost_reason)
      values(lead.id,p_args->>'next_step',p_args->>'lost_reason')
      on conflict (lead_id) do update set
        next_step=case when p_args ? 'next_step' then excluded.next_step else lead_notes.next_step end,
        lost_reason=case when p_args ? 'lost_reason' then excluded.lost_reason else lead_notes.lost_reason end;
    if p_args ? 'notes' then
      insert into public.sales_activities(lead_id,employee_id,activity_type,outcome,note)
        values(lead.id,actor.id,'Other','Other',p_args->>'notes');
    end if;
    result := jsonb_build_object('updated',true);
  elsif p_tool = 'log_activity' then
    if length(trim(coalesce(p_args->>'notes',''))) = 0 then raise exception 'Note required' using errcode='22023'; end if;
    -- No invented "sent" activity: Claude can only append an Other note.
    insert into public.sales_activities(lead_id,employee_id,activity_type,outcome,note)
      values(lead.id,actor.id,'Other','Other',p_args->>'notes');
    result := jsonb_build_object('logged',true);
  elsif p_tool = 'create_draft' then
    if lead.status in ('Not Interested','Lost') or exists(select 1 from claude_private.lead_notes n
      where n.lead_id=lead.id and n.do_not_contact) then
      raise exception 'Contact prohibited for this lead' using errcode='42501';
    end if;
    if length(trim(coalesce(p_args->>'body',''))) = 0 then raise exception 'Body required' using errcode='22023'; end if;
    if p_args ? 'to_email' and (p_args->>'channel' <> 'email' or
      coalesce(p_args->>'to_email','') !~ '^[a-zA-Z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+([.][a-zA-Z0-9-]+)+$'
      or length(p_args->>'to_email') > 254) then
      raise exception 'Invalid draft recipient' using errcode='22023';
    end if;
    insert into claude_private.drafts(lead_id,channel,subject,body,created_by,connection_id,to_email,mailbox_revision)
      values(lead.id,p_args->>'channel',coalesce(p_args->>'subject',''),p_args->>'body',actor.id,connection.id,p_args->>'to_email',
        case when p_args ? 'to_email' then gen_random_uuid() end)
      returning jsonb_build_object('id',id,'status',status,'mailbox_pending',mailbox_revision is not null) into result;
  elsif p_tool in ('update_draft','delete_draft','sync_draft') then
    select l.* into lead from public.sales_leads l join claude_private.drafts d on d.lead_id=l.id
      where d.id=(p_args->>'draft_id')::uuid and d.connection_id=connection.id
      and (actor.role='founder_admin' or l.assigned_to=actor.id) for update of l;
    if lead.id is null then raise exception 'Draft access denied' using errcode='42501'; end if;
    v_lead_id := lead.id;
    if p_tool = 'sync_draft' then
      select jsonb_build_object('id',id,'status',status,'sent_at',sent_at,
        'mailbox_pending',mailbox_revision is not null and status <> 'sent')
        into result from claude_private.drafts where id=(p_args->>'draft_id')::uuid;
    elsif p_tool = 'update_draft' then
      if lead.status in ('Not Interested','Lost') or exists(select 1 from claude_private.lead_notes n
        where n.lead_id=lead.id and n.do_not_contact) then
        raise exception 'Contact prohibited for this lead' using errcode='42501';
      end if;
      if (p_args ? 'body' and length(trim(coalesce(p_args->>'body',''))) = 0)
        or (p_args ? 'to_email' and (
          coalesce(p_args->>'to_email','') !~ '^[a-zA-Z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+([.][a-zA-Z0-9-]+)+$'
          or length(p_args->>'to_email') > 254)) then
        raise exception 'Invalid draft fields' using errcode='22023';
      end if;
      update claude_private.drafts set
        subject=coalesce(p_args->>'subject',subject),
        body=coalesce(p_args->>'body',body),
        to_email=coalesce(p_args->>'to_email',to_email),
        mailbox_revision=case when to_email is not null or p_args ? 'to_email' then gen_random_uuid() end
        where id=(p_args->>'draft_id')::uuid and status='draft'
        and (not p_args ? 'to_email' or channel='email')
        returning jsonb_build_object('id',id,'status',status,'mailbox_pending',mailbox_revision is not null) into result;
    else
      update claude_private.drafts set status='deleted',
        mailbox_revision=case when status='draft' and mailbox_revision is not null then gen_random_uuid() else mailbox_revision end
        where id=(p_args->>'draft_id')::uuid and status in ('draft','deleted')
        returning jsonb_build_object('id',id,'status',status,'mailbox_pending',mailbox_revision is not null) into result;
    end if;
    if result is null then raise exception 'Draft cannot be modified' using errcode='22023'; end if;
  elsif p_tool = 'list_drafts' then
    select coalesce(jsonb_agg(to_jsonb(q)),'[]') into result from (
      select d.id,d.lead_id,d.channel,d.subject,d.body,d.status,d.created_at,d.to_email,d.sent_at from claude_private.drafts d
      join public.sales_leads l on l.id=d.lead_id
      where (actor.role='founder_admin' or l.assigned_to=actor.id) and (v_lead_id is null or d.lead_id=v_lead_id)
        and d.status <> 'deleted'
      order by d.created_at desc limit least(100,greatest(1,coalesce((p_args->>'limit')::int,25)))
    ) q;
  end if;
  insert into public.sales_audit_log(actor_id,action,entity_type,entity_id,details)
    values(actor.id,'claude.' || p_tool,'sales_lead',v_lead_id,
      jsonb_build_object('source','claude','connection_id',connection.id));
  perform set_config('request.jwt.claims',coalesce(previous_claims,''),true);
  perform set_config('request.jwt.claim.sub',coalesce(previous_sub,''),true);
  return result;
end;
$$;
revoke all on function public.claude_sales_call(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.claude_sales_call(text,text,jsonb) to service_role;

-- Claim one draft at a time. The worker checks Sent even for pending mutation
-- jobs so a manual send wins over a subsequent edit or delete.
create or replace function public.claude_mailbox_claim(p_id uuid default null)
returns jsonb language sql security definer set search_path=pg_catalog,public,claude_private
as $$
  with candidate as (
    select id from claude_private.drafts
    where mailbox_revision is not null and status <> 'sent'
      and (status='draft' or mailbox_synced_revision is distinct from mailbox_revision)
      and (mailbox_lease_until is null or mailbox_lease_until < now())
      and (p_id is null or id=p_id)
    order by (mailbox_synced_revision is distinct from mailbox_revision) desc,
      mailbox_lease_until nulls first, created_at, id
    limit 1 for update skip locked
  ), claimed as (
    update claude_private.drafts d set mailbox_lease_until=now()+interval '2 minutes'
    from candidate c where d.id=c.id
    returning d.id,d.to_email,d.subject,d.body,d.status,d.mailbox_revision,d.mailbox_lease_until,
      d.mailbox_revision is distinct from d.mailbox_synced_revision as pending
  )
  select to_jsonb(claimed) from claimed;
$$;

create or replace function public.claude_mailbox_finish(
  p_id uuid, p_revision uuid, p_lease timestamptz, p_sent_at timestamptz default null)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,claude_private
as $$
declare
  d claude_private.drafts;
  actor public.sales_profiles;
begin
  select l.id into d.lead_id from public.sales_leads l join claude_private.drafts x on x.lead_id=l.id
    where x.id=p_id for update of l;
  select * into d from claude_private.drafts where id=p_id for update;
  if not found or d.mailbox_lease_until is distinct from p_lease or p_lease <= now() then return false; end if;
  if p_sent_at is null then
    if d.mailbox_revision=p_revision then
      update claude_private.drafts set mailbox_synced_revision=p_revision where id=p_id;
      return true;
    end if;
    return false;
  end if;
  select * into actor from public.sales_profiles where id=d.created_by;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',actor.auth_user_id,'email',actor.email)::text,true);
  perform set_config('request.jwt.claim.sub',coalesce(actor.auth_user_id::text,''),true);
  update claude_private.drafts set status='sent',sent_at=p_sent_at where id=p_id;
  update public.sales_leads set status='Contacted' where id=d.lead_id and status in ('New','Not Contacted');
  insert into public.sales_activities(lead_id,employee_id,activity_type,outcome,note,created_at)
    values(d.lead_id,d.created_by,'Email Sent','Other','Manual send confirmed by Hostinger Sent.',p_sent_at);
  return true;
end;
$$;
revoke all on function public.claude_mailbox_claim(uuid), public.claude_mailbox_finish(uuid,uuid,timestamptz,timestamptz)
  from public,anon,authenticated;
grant execute on function public.claude_mailbox_claim(uuid), public.claude_mailbox_finish(uuid,uuid,timestamptz,timestamptz)
  to service_role;
commit;

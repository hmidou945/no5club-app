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

-- v1.2 keeps existing CRM labels and adds stages that have no equivalent.
alter table public.sales_leads
  add column if not exists instagram_handle text,
  add column if not exists package_interest text,
  add column if not exists deal_value text,
  add column if not exists source text;
alter table public.sales_leads drop constraint if exists sales_leads_status_check,
  add constraint sales_leads_status_check check(status in ('New','Not Contacted','Contacted','Follow-up Needed',
  'Meeting Scheduled','Meeting Completed','Proposal Sent','Negotiation','Won','Lost','Not Interested','Do not contact','Replied','Call booked','Interested'));
alter table public.sales_leads drop constraint if exists sales_leads_category_check,
  add constraint sales_leads_category_check check(category in ('Clinics & Aesthetics','Beauty','Wellness & Spa',
  'Pilates, Yoga & Fitness','Dining & Hospitality','Beach Clubs','Current Clients / Existing Accounts','Other'));
alter table public.sales_activities add column if not exists reported_type text;

create or replace function claude_private.label(v text) returns text language sql immutable as $$
  select case lower(trim(v)) when 'clinic' then 'Clinics & Aesthetics' when 'salon' then 'Beauty'
  when 'wellness' then 'Wellness & Spa' when 'pilates' then 'Pilates, Yoga & Fitness' when 'other' then 'Other'
  when 'a' then 'High' when 'b' then 'Medium' when 'c' then 'Low'
  when 'not interested' then 'Not Interested' when 'do not contact' then 'Do not contact'
  when 'proposal sent' then 'Proposal Sent' when 'call booked' then 'Call booked' else trim(v) end
$$;
create or replace function claude_private.phone(v text) returns text language sql immutable as $$
  select nullif(regexp_replace(regexp_replace(v,'[^0-9]','','g'),'^(00971|971|0)',''),'')
$$;
create table if not exists claude_private.changes(
  seq bigint generated always as identity primary key, lead_id uuid not null,
  changed_at timestamptz default clock_timestamp(), actor_id uuid, requested_by text,
  event text, old_value jsonb, new_value jsonb
);
create index if not exists claude_changes_since on claude_private.changes(changed_at,seq);
alter table claude_private.changes enable row level security;
revoke all on claude_private.changes from public,anon,authenticated;
create or replace function claude_private.track_change() returns trigger language plpgsql security definer
set search_path=pg_catalog,claude_private as $$
declare prev jsonb:=to_jsonb(old); curr jsonb:=to_jsonb(new); human uuid:=public.sales_current_profile_id();
begin
  if tg_table_name='sales_activities' then human:=coalesce(human,new.employee_id); end if;
  insert into changes(lead_id,actor_id,requested_by,event,old_value,new_value)
  values(coalesce(curr->>'lead_id',curr->>'id')::uuid,human,
    (select full_name from public.sales_profiles where id=human),tg_table_name||'.'||tg_op,
    (select jsonb_object_agg(key,value) from jsonb_each(prev) where value is distinct from curr->key),
    (select jsonb_object_agg(key,value) from jsonb_each(curr) where value is distinct from prev->key));
  return new;
end $$;
create or replace trigger claude_changes after insert or update on public.sales_leads
for each row execute function claude_private.track_change();
create or replace trigger claude_changes after insert or update on public.sales_activities
for each row execute function claude_private.track_change();
create or replace trigger claude_changes after insert or update on claude_private.lead_notes
for each row execute function claude_private.track_change();
create or replace trigger claude_changes after insert or update on public.sales_reminders
for each row execute function claude_private.track_change();

create or replace view claude_private.leads as
select l.*,l.id lead_id,l.business_name venue_name,l.contact_role role,l.location area,
  p.full_name owner,u.full_name updated_by_name,l.next_follow_up_at next_follow_up_date,
  case l.priority when 'High' then 'A' when 'Medium' then 'B' when 'Low' then 'C' else l.priority end priority_code,
  n.next_step,coalesce(n.do_not_contact,false) or l.status='Do not contact' do_not_contact
from public.sales_leads l left join public.sales_profiles p on p.id=l.assigned_to
left join public.sales_profiles u on u.id=l.updated_by left join claude_private.lead_notes n on n.lead_id=l.id;
revoke all on claude_private.leads from public,anon,authenticated;

-- Only the website's server role can call this broker. Never grant it to clients.
create or replace function public.claude_sales_call(p_token_hash text, p_tool text, p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, claude_private, public set timezone = 'Asia/Dubai'
as $$
declare
  connection claude_private.connections;
  actor public.sales_profiles;
  lead public.sales_leads;
  v_lead_id uuid;
  result jsonb;
  allowed text[];
  owner_id uuid; venue text; kind text; item jsonb; outcome jsonb; duplicate_id text;
  editable text[]:=array['status','priority','owner','next_follow_up_date','notes','email','phone','instagram_handle','package_interest','deal_value'];
  previous_claims text := current_setting('request.jwt.claims', true);
  previous_sub text := current_setting('request.jwt.claim.sub', true);
begin
  select * into connection from claude_private.connections c
    where c.token_hash = p_token_hash and c.enabled;
  if connection.expires_at<=now() then raise exception 'Connection expired' using errcode='42501'; end if;
  if connection.id is null then raise exception 'Claude access denied' using errcode = '42501'; end if;
  select * into actor from public.sales_profiles where id = connection.sales_profile_id and active;
  if actor.id is null or actor.auth_user_id is null then
    raise exception 'Active, linked Sales account required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_args) is distinct from 'object' or octet_length(p_args::text) > (case when p_tool='add_leads_bulk' then 600000 else 24000 end) then
    raise exception 'Invalid arguments' using errcode = '22023';
  end if;
  allowed := case p_tool
    when 'search_leads' then array['text','status','category','priority','due_before','limit','owner','area']
    when 'get_lead' then array['lead_id']
    when 'update_lead' then editable || array['lead_id','status','priority','next_date','next_step','lost_reason','notes','email']
    when 'list_changes' then array['since','owner','offset']
    when 'add_leads_bulk' then array['leads']
    when 'add_lead' then editable || array['venue_name','area','role','source'] || array['business_name','category','location','website','email','phone','contact_name']
    when 'log_activity' then array['lead_id','notes','date','type','text','by']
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
      select l.* from claude_private.leads l
      where (actor.role='founder_admin' or l.assigned_to=actor.id)
        and (not p_args ? 'text' or concat_ws(' ',l.business_name,l.contact_name) ilike '%' || (p_args->>'text') || '%')
        and (not p_args ? 'status' or exists(select from jsonb_array_elements_text(jsonb_build_array() || (p_args->'status')) s where lower(s)=lower(l.status)))
        and (not p_args ? 'area' or exists(select from jsonb_array_elements_text(jsonb_build_array() || (p_args->'area')) s where lower(s)=lower(l.location)))
        and (not p_args ? 'owner' or lower(l.owner)=lower(p_args->>'owner'))
        and (not p_args ? 'category' or l.category=label(p_args->>'category'))
        and (not p_args ? 'priority' or l.priority=label(p_args->>'priority'))
        and (not p_args ? 'due_before' or l.next_follow_up_at::date <= (p_args->>'due_before')::date)
      order by l.created_at desc,l.id limit least(100,greatest(1,coalesce((p_args->>'limit')::int,25)))
    ) q;
  elsif p_tool='list_changes' then
    if nullif(p_args->>'since','') is null then raise invalid_parameter_value; end if;
    with visible as (select * from claude_private.leads l where (actor.role='founder_admin' or l.assigned_to=actor.id)
      and (not p_args?'owner' or lower(l.owner)=lower(p_args->>'owner'))),
    page as (select c.*,v.venue_name from changes c join visible v using(lead_id)
      where c.changed_at >= (p_args->>'since')::timestamptz order by c.changed_at,c.seq limit 101 offset coalesce((p_args->>'offset')::int,0))
    select jsonb_build_object('changes',coalesce((select jsonb_agg(q) from (select * from page order by changed_at,seq limit 100) q),'[]'),
      'next_offset',case when (select count(*) from page)>100 then coalesce((p_args->>'offset')::int,0)+100 end,
      'follow_ups_due',coalesce((select jsonb_agg(jsonb_build_object('lead_id',id,'venue_name',venue_name,'owner',owner,'due',next_follow_up_at))
        from visible where next_follow_up_at::date<=current_date),'[]')) into result;
  elsif p_tool = 'get_lead' then
    select jsonb_build_object('lead',to_jsonb(l)||jsonb_build_object('notes',coalesce((
      select jsonb_agg(jsonb_build_object('text',a.note,'by',s.full_name,'date',a.created_at) order by a.created_at)
      from public.sales_activities a left join public.sales_profiles s on s.id=a.employee_id
      where a.lead_id=l.id and a.note is not null),'[]')),
      'next_step',l.next_step,'lost_reason',n.lost_reason,'do_not_contact',l.do_not_contact,
      'activities',coalesce((select jsonb_agg(to_jsonb(a)||jsonb_build_object('by',s.full_name) order by a.created_at desc)
        from public.sales_activities a left join public.sales_profiles s on s.id=a.employee_id where a.lead_id=l.id),'[]'),
      'drafts',coalesce((select jsonb_agg(to_jsonb(q)) from (
        select id,channel,subject,body,status,created_at,to_email,sent_at from claude_private.drafts
        where drafts.lead_id=lead.id and status <> 'deleted'
        order by created_at desc limit 100) q),'[]')) into result
    from claude_private.leads l left join lead_notes n on n.lead_id=l.id where l.id=lead.id;
  elsif p_tool = 'pipeline_summary' then
    with visible as (select * from claude_private.leads where actor.role='founder_admin' or assigned_to=actor.id)
    select jsonb_build_object(
      'by_status',(select coalesce(jsonb_object_agg(status,total),'{}') from (select status,count(*) total from visible group by status) q),
      'by_category',(select coalesce(jsonb_object_agg(category,total),'{}') from (select category,count(*) total from visible group by category) q),
      'by_owner',(select coalesce(jsonb_object_agg(name,total),'{}') from (select coalesce(owner,'Unassigned') name,count(*) total from visible group by 1) q),
      'due_today',count(*) filter(where next_follow_up_at::date=current_date),
      'due_this_week',count(*) filter(where date_trunc('week',next_follow_up_at)=date_trunc('week',now()))) into result from visible;
  elsif p_tool='add_leads_bulk' then
    if jsonb_typeof(p_args->'leads') is distinct from 'array' or jsonb_array_length(p_args->'leads') not between 1 and 100 then raise invalid_parameter_value; end if;
    result:='[]';
    for item in select value from jsonb_array_elements(p_args->'leads') loop
      begin
        outcome:=public.claude_sales_call(p_token_hash,'add_lead',item);
      exception when unique_violation then
        get stacked diagnostics duplicate_id=pg_exception_detail;
        outcome:=case when duplicate_id ~ '^[0-9a-f-]{36}$' then jsonb_build_object('result','already existed','lead_id',duplicate_id)
          else jsonb_build_object('result','skipped','reason','Duplicate outside permitted scope') end;
      when data_exception or integrity_constraint_violation or insufficient_privilege then
        outcome:=jsonb_build_object('result','skipped','reason','Invalid fields or unavailable owner');
      end;
      result:=result||jsonb_build_array(outcome);
    end loop;
  elsif p_tool in ('add_lead','update_lead','log_activity') then
    if p_args?'email' and (jsonb_typeof(p_args->'email')<>'string' or length(p_args->>'email')>254 or
      (p_args->>'email') !~ '^[a-zA-Z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+([.][a-zA-Z0-9-]+)+$') then
      raise exception 'Invalid email address' using errcode='22023';
    end if;
    if exists(select from jsonb_each(p_args) f where jsonb_typeof(f.value)<>'string' and not (f.key='deal_value' and jsonb_typeof(f.value)='number') and not (f.key in ('next_follow_up_date','next_date') and f.value='null'::jsonb)) then raise invalid_parameter_value; end if;
    if p_args?'by' and lower(trim(p_args->>'by')) is distinct from lower(actor.full_name) then raise insufficient_privilege; end if;
    if p_args?'owner' then
      select (array_agg(id))[1] into owner_id from public.sales_profiles
        where active and lower(full_name)=lower(trim(p_args->>'owner')) having count(*)=1;
      if owner_id is null or (owner_id<>actor.id and actor.role<>'founder_admin') then raise insufficient_privilege; end if;
    end if;
    if p_tool='add_lead' then
      venue:=trim(coalesce(p_args->>'venue_name',p_args->>'business_name',''));
      if length(venue) not between 1 and 250 then raise invalid_parameter_value; end if;
      perform pg_advisory_xact_lock(512031);
      select case when actor.role='founder_admin' or l.assigned_to=actor.id then l.id::text else 'restricted' end
        into duplicate_id from public.sales_leads l where lower(trim(l.business_name))=lower(venue)
        or lower(trim(l.email))=nullif(lower(trim(p_args->>'email')),'')
        or phone(l.phone)=phone(p_args->>'phone')
        or lower(trim(leading '@' from trim(l.instagram_handle)))=nullif(lower(trim(leading '@' from trim(p_args->>'instagram_handle'))),'')
        order by (l.assigned_to=actor.id) desc nulls last,l.id limit 1;
      if found then raise exception 'Possible duplicate' using errcode='23505',detail=duplicate_id; end if;
      insert into public.sales_leads(business_name,category,location,website,contact_name,contact_role,source,assigned_to)
      values(venue,coalesce(label(p_args->>'category'),'Other'),coalesce(p_args->>'area',p_args->>'location'),
        p_args->>'website',p_args->>'contact_name',p_args->>'role',p_args->>'source',coalesce(owner_id,actor.id))
      returning * into lead;
      v_lead_id:=lead.id;
    end if;
    if p_tool<>'log_activity' then
      update public.sales_leads set
        email=coalesce(p_args->>'email',email),phone=coalesce(p_args->>'phone',phone),
        instagram_handle=coalesce(p_args->>'instagram_handle',instagram_handle),
        package_interest=coalesce(p_args->>'package_interest',package_interest),
        deal_value=coalesce(p_args->>'deal_value',deal_value),
        assigned_to=coalesce(owner_id,assigned_to),
        status=coalesce(label(p_args->>'status'),status),priority=coalesce(label(p_args->>'priority'),priority),
        next_follow_up_at=case when p_args?'next_follow_up_date' then (p_args->>'next_follow_up_date')::timestamptz
          when p_args?'next_date' then (p_args->>'next_date')::timestamptz else next_follow_up_at end
        where id=lead.id returning * into lead;
      insert into lead_notes(lead_id,next_step,lost_reason,do_not_contact)
        values(lead.id,p_args->>'next_step',p_args->>'lost_reason',lead.status='Do not contact')
        on conflict (lead_id) do update set
          do_not_contact=lead_notes.do_not_contact or excluded.do_not_contact,
          next_step=case when p_args?'next_step' then excluded.next_step else lead_notes.next_step end,
          lost_reason=case when p_args?'lost_reason' then excluded.lost_reason else lead_notes.lost_reason end;
      if p_args ?| array['next_date','next_follow_up_date','owner'] then
        update public.sales_reminders set status='cancelled',cancelled_at=now() where lead_id=lead.id and status='open';
        if lead.next_follow_up_at is not null and lead.assigned_to is not null then
          insert into public.sales_reminders(lead_id,assigned_to,due_at,created_by) values(lead.id,lead.assigned_to,lead.next_follow_up_at,actor.id);
        end if;
      end if;
      result:=case when p_tool='add_lead' then jsonb_build_object('result','added','id',lead.id,'lead_id',lead.id,'status',lead.status,'requires_human_check',true)
        else jsonb_build_object('updated',true) end;
    else result:='{"logged":true}'; end if;
    if p_tool='log_activity' or p_args?'notes' then
      if nullif(trim(coalesce(p_args->>'text',p_args->>'notes')),'') is null then raise invalid_parameter_value; end if;
      kind:=lower(coalesce(p_args->>'type','note'));
      if kind not in ('call','email','dm','whatsapp','meeting','proposal sent','note') then raise invalid_parameter_value; end if;
      insert into public.sales_activities(lead_id,employee_id,reported_type,activity_type,outcome,note,created_at)
      values(lead.id,actor.id,kind,case kind when 'call' then 'Call Completed' when 'email' then 'Email Sent'
        when 'meeting' then 'Meeting Completed' when 'proposal sent' then 'Proposal Sent' when 'whatsapp' then 'WhatsApp Sent' else 'Other' end,
        'Other',coalesce(p_args->>'text',p_args->>'notes'),coalesce((p_args->>'date')::timestamptz,now()));
    end if;
  elsif p_tool = 'create_draft' then
    if lead.status in ('Not Interested','Lost','Do not contact') or exists(select 1 from claude_private.lead_notes n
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
      if lead.status in ('Not Interested','Lost','Do not contact') or exists(select 1 from claude_private.lead_notes n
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

-- Apply after the Sales broker and privacy migrations. No connection is enabled here.
begin;
create table if not exists claude_private.creator_access (
  connection_id uuid primary key references claude_private.connections(id) on delete cascade,
  key_hash text unique not null check (key_hash ~ '^[0-9a-f]{64}$')
);
create table if not exists claude_private.creator_search_log (
  called_at timestamptz not null default now(), connection_id uuid not null,
  tool text not null, filters jsonb not null, result_count integer not null
);
revoke all on claude_private.creator_access, claude_private.creator_search_log from public, anon, authenticated;

create or replace function claude_private.metric(value text) returns numeric
language sql immutable strict as $$
  select case when trim(value) ~* '^[0-9]{1,12}([.,][0-9]{1,4})?[km]?$'
    then replace(regexp_replace(trim(value),'[km]$','','i'),',','.')::numeric *
      case lower(right(trim(value),1)) when 'k' then 1000 when 'm' then 1000000 else 1 end end
$$;
create or replace function claude_private.matches_list(values_ text[], wanted jsonb) returns boolean
language sql immutable as $$
  select wanted is null or exists(select 1 from unnest(values_) a, jsonb_array_elements_text(wanted) b
    where lower(a)=lower(trim(b)))
$$;

create table if not exists claude_private.briefs(
 client_id uuid primary key references public.sales_leads(id) on delete cascade, data jsonb not null);
create table if not exists claude_private.visits(
 client_id uuid references claude_private.briefs(client_id) on delete cascade,
 creator_id uuid references public.creator_applications(id) on delete cascade,
 cycle_start date, data jsonb not null, primary key(client_id,creator_id,cycle_start));
create table if not exists claude_private.batches(
 id uuid primary key default gen_random_uuid(), connection_id uuid references claude_private.connections(id),
 client_id uuid references claude_private.briefs(client_id) on delete cascade,
 cycle_start date not null, template text not null, fields jsonb not null,
 created_at timestamptz default now(), approved_by uuid, approved_at timestamptz, rejected_at timestamptz);
create table if not exists claude_private.messages(
 id uuid primary key default gen_random_uuid(), batch_id uuid references claude_private.batches(id) on delete cascade,
 creator_id uuid references public.creator_applications(id) on delete cascade, unique(batch_id,creator_id),
 status text default 'pending', provider_id text unique, attempted_at timestamptz, updated_at timestamptz default now());
revoke all on claude_private.briefs,claude_private.visits,claude_private.batches,claude_private.messages from public,anon,authenticated;
create or replace view claude_private.eligible as
 select id,first_name,consent_contact,phone from public.creator_applications where consent_privacy is true and registration_state='complete'
 and privacy_policy_version='1.0-2026-11-01-collaboration-content-ai';
revoke all on claude_private.eligible from public,anon,authenticated;

create or replace function public.claude_creator_read(p_token_hash text,p_creator_hash text,p_tool text,p_args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,claude_private as $$
declare actor uuid; found_rows jsonb; result_limit int;
 client uuid:=(p_args->>'client_id')::uuid; creator uuid:=(p_args->>'creator_id')::uuid; cycle date:=(p_args->>'cycle_start')::date;
 batch uuid:=(p_args->>'batch_id')::uuid; brief jsonb; existing jsonb; total int; k text;
begin
  select c.id into actor from claude_private.connections c
  join claude_private.creator_access k on k.connection_id=c.id and k.key_hash=p_creator_hash
  join public.sales_profiles s on s.id=c.sales_profile_id and s.active and s.role='founder_admin'
  join auth.users u on u.id=s.auth_user_id and lower(u.email)=lower(s.email)
  join public.member_operators o on o.email=lower(s.email) and (o.auth_user_id is null or o.auth_user_id=u.id)
    and o.active and o.role='founder_admin'
  where c.token_hash=p_token_hash and c.enabled and c.expires_at>now();
  if actor is null then raise insufficient_privilege; end if;
  if p_tool not in ('get_creator','search_creators') then
    if p_tool not in ('get_client_brief','update_client_brief','match_creators','list_visits','update_visit',
      'prepare_messages','send_approved_messages','message_status','instagram_inbox','instagram_insights') then raise invalid_parameter_value; end if;
    if p_tool<>'match_creators' then insert into creator_search_log values(now(),actor,p_tool,jsonb_build_object('client_id',client,'batch_id',batch),0); end if;
    select data into brief from briefs where client_id=client for update;
    if p_tool='get_client_brief' then return brief;
    elsif p_tool='update_client_brief' then
      brief:=coalesce(brief,'{}')||(p_args-'client_id');
      if (brief->>'cycle_start')::date is null or (brief->>'followers_max')::numeric<(brief->>'followers_min')::numeric then raise invalid_parameter_value; end if;
      insert into briefs values(client,brief) on conflict(client_id) do update set data=excluded.data;
      return brief;
    elsif p_tool='list_visits' then
      return (select coalesce(jsonb_agg(v.data order by v.data->>'visit_at'),'[]') from visits v join eligible e on v.creator_id=e.id
        where v.client_id=client and (creator is null or v.creator_id=creator) and (cycle is null or v.cycle_start=cycle));
    elsif p_tool='update_visit' then
      if not exists(select from eligible where id=creator) or cycle is distinct from (brief->>'cycle_start')::date then raise insufficient_privilege; end if;
      select data into existing from visits where client_id=client and creator_id=creator and cycle_start=cycle;
      existing:=coalesce(existing,'{}')||p_args;
      if (existing->>'visit_at')::timestamptz is null or not existing?'status' then raise invalid_parameter_value; end if;
      insert into visits values(client,creator,cycle,existing) on conflict(client_id,creator_id,cycle_start) do update set data=excluded.data;
      return existing;
    elsif p_tool='prepare_messages' then
      if jsonb_array_length(p_args->'creator_ids') not between 1 and 25 or brief is null then raise invalid_parameter_value; end if;
      insert into batches(connection_id,client_id,cycle_start,template,fields) values(actor,client,(brief->>'cycle_start')::date,p_args->>'template',coalesce(p_args->'fields','[]')) returning id into batch;
      insert into messages(batch_id,creator_id) select batch,e.id from eligible e where e.consent_contact and p_args->'creator_ids'?e.id::text;
      get diagnostics total=row_count;
      if total<>jsonb_array_length(p_args->'creator_ids') then raise insufficient_privilege; end if;
      return jsonb_build_object('batch_id',batch,'status','pending founder review','count',total);
    elsif p_tool in ('message_status','send_approved_messages') then
      if not exists(select from batches b where b.id=batch and b.connection_id=actor and
        (p_tool='message_status' or (b.approved_by is not null and b.rejected_at is null and b.approved_at>now()-interval '24 hours'))) then raise insufficient_privilege; end if;
      return (select coalesce(jsonb_agg(jsonb_build_object('creator_id',m.creator_id,'status',m.status,'time',m.updated_at)),'[]')
        from messages m join eligible e on e.id=m.creator_id where m.batch_id=batch);
    elsif p_tool in ('instagram_inbox','instagram_insights') then return 'true';
    else
      if brief is null then raise invalid_parameter_value; end if;
      cycle:=(brief->>'cycle_start')::date;
      -- Intersect additional filters with the brief. Never silently loosen a constraint.
      for k in select jsonb_object_keys(p_args) loop
        if k in ('client_id','number_needed','limit') then continue; end if;
        if k='exclude_ids' then brief:=jsonb_set(brief,array[k],coalesce(brief->k,'[]')||(p_args->k));
        elsif k in ('followers_min','avg_views_min') and brief?k then brief:=jsonb_set(brief,array[k],greatest(brief->k,p_args->k));
        elsif k='followers_max' and brief?k then brief:=jsonb_set(brief,array[k],least(brief->k,p_args->k));
        elsif k in ('nationality','area','languages','categories') and brief?k then
          brief:=jsonb_set(brief,array[k],coalesce((select jsonb_agg(v) from jsonb_array_elements_text(brief->k) v where (p_args->k)?v),'[]'));
        elsif brief?k and brief->k<>p_args->k then raise invalid_parameter_value;
        else brief:=jsonb_set(brief,array[k],p_args->k); end if;
      end loop;
      p_args:=brief||jsonb_build_object('limit',p_args->'number_needed');
    end if;
  end if;
  if p_tool not in ('get_creator','search_creators','match_creators') or p_tool is null or jsonb_typeof(p_args) is distinct from 'object'
     or (p_tool='get_creator' and not(p_args ? 'creator_id')) then raise invalid_parameter_value; end if;
  result_limit := least(25,greatest(1,coalesce((p_args->>'limit')::int,10)));
  with eligible as (
    select c.*,extract(year from age(current_date,c.date_of_birth))::int years,
      regexp_split_to_array(c.followers->>'instagram','[–-]') bounds,
      metric(c.insights->>'avg_reel_views') views,
      case when c.location in ('Dubai','Abu Dhabi','Other UAE','Europe','Other','Jumeirah','Downtown','Downtown Dubai','Dubai Marina','Business Bay','Palm Jumeirah','JBR','JLT','Dubai Hills','Al Barsha') then c.location end safe_area,
      (nullif(trim(c.advertiser_permit_number),'') is not null and coalesce(c.advertiser_permit_expiry>=current_date,false)) valid_permit
    from public.creator_applications c
    where c.consent_privacy is true and c.registration_state='complete'
      and c.privacy_policy_version='1.0-2026-11-01-collaboration-content-ai'
      and (p_tool<>'get_creator' or c.id=(p_args->>'creator_id')::uuid)
      and (p_tool<>'match_creators' or not exists(select from visits v where v.creator_id=c.id and
        (v.data->>'status'='no-show' or (v.client_id=client and v.cycle_start=cycle and v.data->>'status'<>'cancelled'))))
  ), filtered as (
    select * from eligible c where
      not(coalesce(p_args->'exclude_ids','[]') ? c.id::text)
      and matches_list(array[nationality,case when nationality='Russia' then 'Russian' end],p_args->'nationality')
      and matches_list(interests,p_args->'categories') and matches_list(languages,p_args->'languages')
      and matches_list(array[safe_area],p_args->'area')
      and (not(p_args?'type') or case p_args->>'type' when 'both' then creator_types @> array['Influencer','Model']
           else initcap(p_args->>'type')=any(creator_types) end)
      and (not(p_args?'collaboration_type') or case p_args->>'collaboration_type' when 'both' then collaboration_types @> array['Gifted','Paid']
           when 'gifting' then 'Gifted'=any(collaboration_types) else 'Paid'=any(collaboration_types) end)
      and (not(p_args?'followers_min') or metric(rtrim(bounds[1],'+')) >= (p_args->>'followers_min')::numeric)
      and (not(p_args?'followers_max') or metric(coalesce(bounds[2],bounds[1])) <= (p_args->>'followers_max')::numeric)
      and (not(p_args?'avg_views_min') or views >= (p_args->>'avg_views_min')::numeric)
      and (not(p_args?'permit_valid') or valid_permit=(p_args->>'permit_valid')::boolean)
      and (not(p_args?'age_range') or years>=split_part(p_args->>'age_range','-',1)::int and years<split_part(p_args->>'age_range','-',2)::int)
  ), ranked as (
    select *,case when p_tool='match_creators' then coalesce(views,0) else 0 end score,
      creator_types @> array['Influencer','Model'] dual_role from filtered
  ), counts as (
    select *,count(*) filter(where 'Influencer'=any(creator_types) and not dual_role) over() single_influencers,
      row_number() over(partition by dual_role order by score desc,created_at desc,id) dual_rank from ranked
  ), allocated as (
    select *,case when dual_role and dual_rank>greatest(0,coalesce((brief->>'influencers')::int,0)-single_influencers) then 'models'
      when 'Influencer'=any(creator_types) then 'influencers' when 'Model'=any(creator_types) then 'models' end slot
    from counts
  ), numbered as (
    select *,row_number() over(partition by slot order by score desc,created_at desc,id) rn from allocated
  ), matches as (
    select * from numbered where p_tool<>'match_creators' or not brief ?| array['influencers','models']
      or rn<=coalesce((brief->>slot)::int,0)
    order by score desc,created_at desc,id limit result_limit
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'creator_id',id,'first_name',case when first_name ~ '^[[:alpha:] ''’-]{1,80}$' then first_name end,
    'instagram_handle',case when coalesce(social_handles->>'Instagram',social_handles->>'instagram') ~ '^@?[a-zA-Z0-9._]{1,30}$' then coalesce(social_handles->>'Instagram',social_handles->>'instagram') end,
    'tiktok_handle',case when coalesce(social_handles->>'TikTok',social_handles->>'tiktok') ~ '^@?[a-zA-Z0-9._]{1,30}$' then coalesce(social_handles->>'TikTok',social_handles->>'tiktok') end,
    'type',array(select t from unnest(creator_types) t where t in ('Influencer','Model','UGC Creator','Content Creator','Blogger','Other')),
    'nationality',case when nationality ~ '^[[:alpha:] .''()-]{2,80}$' then nationality end,
    'age_range',case when years between 18 and 119 then greatest(18,years/5*5)||'-'||(years/5*5+5) end,
    'categories',array(select t from unnest(interests) t where t in ('Beauty','Aesthetics','Wellness','Pilates','Yoga','Fitness','Recovery','Longevity','Skincare','Hair','Spa','Fashion','Lifestyle','Hospitality','Other')),
    'languages',array(select t from unnest(languages) t where t ~ '^[[:alpha:] -]{1,45}$'),
    'followers',case when metric(rtrim(bounds[1],'+')) is not null and (cardinality(bounds)=1 or cardinality(bounds)=2 and metric(bounds[2]) is not null) then followers->>'instagram' end,
    'avg_views',views,'engagement_rate',metric(rtrim(insights->>'engagement_rate','%')),
    'metrics_as_of',created_at,'area',safe_area,'collaboration_type',array(select case t when 'Paid' then 'paid' else 'gifting' end from unnest(collaboration_types) t where t in ('Gifted','Paid')),
    'has_rate_card',nullif(coalesce(nullif(rate_card_path,''),insights->>'rate_card_path'),'') is not null,
    'permit_valid',valid_permit,'permit_expiry_month',to_char(advertiser_permit_expiry,'YYYY-MM'),
    'photo_path',case when profile_photo_path ~ ('^profile-photos/'||id||'/[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$') then profile_photo_path end,
    'collabs_count',(select count(*) from visits v where v.creator_id=matches.id and v.data->>'status' in ('visited','posted','proof missing')),
    'last_collab_date',(select max((v.data->>'visit_at')::timestamptz) from visits v where v.creator_id=matches.id and v.data->>'status' in ('visited','posted','proof missing')),
    'no_shows_count',(select count(*) from visits v where v.creator_id=matches.id and v.data->>'status'='no-show'),
    'late_cancellations_count',(select count(*) from visits v where v.creator_id=matches.id and v.data->>'late_cancellation'='true'),
    'collaboration_history',case when p_tool='get_creator' then coalesce((select jsonb_agg(v.data-'notes' order by v.cycle_start desc) from visits v where v.creator_id=matches.id),'[]') end,
    'reason',case when p_tool='match_creators' then concat('Matches brief, ',coalesce(slot,'creator'),', ',coalesce(safe_area,'area unknown'),', average views ',coalesce(views::text,'unknown')) end,
    'registered_at',created_at
  ) order by score desc,created_at desc,id),'[]') into found_rows from matches;
  insert into creator_search_log(connection_id,tool,filters,result_count) values(actor,p_tool,p_args,jsonb_array_length(found_rows));
  return found_rows;
end $$;
revoke all on function public.claude_creator_read(text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.claude_creator_read(text,text,text,jsonb) to service_role;
-- Internal service RPC. This is never an MCP tool. Only the server can claim phone numbers.
create or replace function public.n5_message_job(op text, args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,claude_private as $$
declare batch uuid:=(args->>'batch_id')::uuid; result jsonb; reviewer uuid:=(args->>'reviewer')::uuid;
begin
  if op in ('review','approve','reject') then
    if not exists(select from public.member_operators o join auth.users u on lower(u.email)=o.email
      where u.id=reviewer and (o.auth_user_id is null or o.auth_user_id=reviewer) and o.active and o.role='founder_admin') then raise insufficient_privilege; end if;
    if op='review' then
      return (select coalesce(jsonb_agg(q),'[]') from (
        select b.id,b.created_at,l.business_name,b.template,b.fields,b.cycle_start,
          (select jsonb_agg(jsonb_build_object('id',m.creator_id,'name',e.first_name)) from messages m left join eligible e on e.id=m.creator_id where m.batch_id=b.id) recipients
        from batches b join public.sales_leads l on l.id=b.client_id
        where b.approved_at is null and b.rejected_at is null order by b.created_at) q);
    end if;
    update batches set approved_at=case when op='approve' then now() end,
      approved_by=case when op='approve' then reviewer end,rejected_at=case when op='reject' then now() end
      where id=batch and approved_at is null and rejected_at is null and (op='reject' or not exists(
        select from messages m left join eligible e on e.id=m.creator_id where m.batch_id=batch and e.consent_contact is not true));
    if not found then raise invalid_parameter_value; end if;
  elsif op='claim' then
    if not exists(select from batches b join briefs f on f.client_id=b.client_id
      where b.id=batch and b.approved_by is not null and b.approved_at>now()-interval '24 hours'
      and b.rejected_at is null and b.cycle_start=(f.data->>'cycle_start')::date) then raise insufficient_privilege; end if;
    update messages m set status='blocked',updated_at=now() where batch_id=batch and status='pending'
      and not exists(select from eligible e where e.id=m.creator_id and e.consent_contact and e.phone ~ '^\+?[0-9][0-9 -]{6,19}$');
    with claim as (update messages m set status='sending',attempted_at=now(),updated_at=now()
      from batches b,eligible e where b.id=batch and m.batch_id=b.id and m.status='pending' and e.id=m.creator_id and e.consent_contact
      returning m.id,e.phone,b.template,b.fields)
    select coalesce(jsonb_agg(claim),'[]') into result from claim;
    return result;
  elsif op='finish' then
    update messages set provider_id=args->>'provider_id',status=args->>'status',updated_at=now()
      where id=(args->>'id')::uuid and status='sending' and args->>'status' in ('accepted','failed','unknown');
  elsif op='event' then
    update messages set status=args->>'status',updated_at=now()
      where provider_id=args->>'provider_id' and
        array_position(array['accepted','sent','failed','delivered','read','replied'],status)<
        array_position(array['accepted','sent','failed','delivered','read','replied'],args->>'status');
  else raise invalid_parameter_value; end if;
  return 'true';
end $$;
revoke all on function public.n5_message_job(text,jsonb) from public,anon,authenticated;
grant execute on function public.n5_message_job(text,jsonb) to service_role;
alter table claude_private.creator_access enable row level security;
alter table claude_private.creator_search_log enable row level security;
alter table claude_private.briefs enable row level security;
alter table claude_private.visits enable row level security;
alter table claude_private.batches enable row level security;
alter table claude_private.messages enable row level security;
commit;

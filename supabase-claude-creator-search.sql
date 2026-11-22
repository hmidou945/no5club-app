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

create or replace function public.claude_creator_read(p_token_hash text,p_creator_hash text,p_tool text,p_args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,claude_private as $$
declare actor uuid; found_rows jsonb; result_limit int;
begin
  select c.id into actor from claude_private.connections c
  join claude_private.creator_access k on k.connection_id=c.id and k.key_hash=p_creator_hash
  join public.sales_profiles s on s.id=c.sales_profile_id and s.active and s.role='founder_admin'
  join auth.users u on u.id=s.auth_user_id and lower(u.email)=lower(s.email)
  join public.member_operators o on o.email=lower(s.email) and (o.auth_user_id is null or o.auth_user_id=u.id)
    and o.active and o.role='founder_admin'
  where c.token_hash=p_token_hash and c.enabled and c.expires_at>now();
  if actor is null then raise insufficient_privilege; end if;
  if p_tool not in ('get_creator','search_creators') or p_tool is null or jsonb_typeof(p_args) is distinct from 'object'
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
  ), matches as (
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
    order by created_at desc,id limit result_limit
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
    'collabs_count',null,'last_collab_date',null,'no_shows_count',null,'late_cancellations_count',null,'registered_at',created_at
  ) order by created_at desc,id),'[]') into found_rows from matches;
  insert into creator_search_log(connection_id,tool,filters,result_count) values(actor,p_tool,p_args,jsonb_array_length(found_rows));
  return found_rows;
end $$;
revoke all on function public.claude_creator_read(text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.claude_creator_read(text,text,text,jsonb) to service_role;
commit;

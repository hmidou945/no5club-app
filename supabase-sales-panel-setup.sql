-- N5 CLUB Sales Panel setup
-- Run this script in the Supabase SQL Editor for the same project used by the website.
-- Then create Auth users for the sales/admin emails and add their emails in sales_profiles.
-- The default bootstrap profile below is admin@n5club.ae as Founder/Admin.

create extension if not exists pgcrypto;

create table if not exists public.sales_profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  email text not null unique,
  full_name text not null,
  initials text,
  avatar_url text,
  role text not null default 'sales_representative'
    check (role in ('founder_admin', 'sales_manager', 'sales_representative')),
  can_reassign_leads boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sales_leads (
  id uuid primary key default gen_random_uuid(),
  business_name text not null,
  category text not null default 'Beauty'
    check (
      category in (
        'Clinics & Aesthetics',
        'Beauty',
        'Wellness & Spa',
        'Pilates, Yoga & Fitness',
        'Dining & Hospitality',
        'Beach Clubs',
        'Current Clients / Existing Accounts'
      )
    ),
  status text not null default 'New'
    check (
      status in (
        'New',
        'Not Contacted',
        'Contacted',
        'Follow-up Needed',
        'Meeting Scheduled',
        'Meeting Completed',
        'Proposal Sent',
        'Negotiation',
        'Won',
        'Lost',
        'Not Interested'
      )
    ),
  priority text not null default 'Medium'
    check (priority in ('Low', 'Medium', 'High', 'Urgent')),
  location text,
  website text,
  email text,
  phone text,
  contact_name text,
  contact_role text,
  assigned_to uuid references public.sales_profiles (id) on delete set null,
  protected_at timestamptz,
  next_follow_up_at timestamptz,
  meeting_at timestamptz,
  meeting_details text,
  created_by uuid references public.sales_profiles (id) on delete set null,
  updated_by uuid references public.sales_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sales_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.sales_leads (id) on delete cascade,
  employee_id uuid references public.sales_profiles (id) on delete set null,
  activity_type text not null
    check (
      activity_type in (
        'Call Completed',
        'WhatsApp Sent',
        'Email Sent',
        'Meeting Scheduled',
        'Meeting Completed',
        'Proposal Sent',
        'Other'
      )
    ),
  outcome text not null default 'Other'
    check (
      outcome in (
        'Interested',
        'No Response',
        'Not Now',
        'Meeting Needed',
        'Not Interested',
        'Other'
      )
    ),
  note text,
  next_follow_up_at timestamptz,
  follow_up_status text not null default 'Follow-up Needed',
  created_at timestamptz not null default now()
);

create table if not exists public.sales_reminders (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.sales_leads (id) on delete cascade,
  assigned_to uuid references public.sales_profiles (id) on delete cascade,
  source_activity_id uuid references public.sales_activities (id) on delete set null,
  due_at timestamptz not null,
  status text not null default 'open'
    check (status in ('open', 'completed', 'cancelled')),
  note text,
  completed_at timestamptz,
  cancelled_at timestamptz,
  rescheduled_from timestamptz,
  created_by uuid references public.sales_profiles (id) on delete set null,
  updated_by uuid references public.sales_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sales_assignment_history (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.sales_leads (id) on delete cascade,
  changed_by uuid references public.sales_profiles (id) on delete set null,
  old_owner uuid references public.sales_profiles (id) on delete set null,
  new_owner uuid references public.sales_profiles (id) on delete set null,
  reason text,
  changed_at timestamptz not null default now()
);

create table if not exists public.sales_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.sales_profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists sales_leads_assigned_to_idx on public.sales_leads (assigned_to);
create index if not exists sales_leads_status_idx on public.sales_leads (status);
create index if not exists sales_leads_category_idx on public.sales_leads (category);
create index if not exists sales_leads_next_follow_up_idx on public.sales_leads (next_follow_up_at);
create index if not exists sales_leads_business_name_lookup_idx on public.sales_leads (lower(business_name));
create index if not exists sales_activities_lead_created_idx on public.sales_activities (lead_id, created_at desc);
create index if not exists sales_reminders_owner_due_idx on public.sales_reminders (assigned_to, due_at);
create unique index if not exists sales_leads_unique_website
  on public.sales_leads (lower(website))
  where website is not null and btrim(website) <> '';
create unique index if not exists sales_leads_unique_email
  on public.sales_leads (lower(email))
  where email is not null and btrim(email) <> '';
create unique index if not exists sales_leads_unique_phone
  on public.sales_leads (regexp_replace(phone, '[^0-9+]', '', 'g'))
  where phone is not null and btrim(phone) <> '';

create or replace function public.sales_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.sales_current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id
  from public.sales_profiles
  where active = true
    and (
      auth_user_id = auth.uid()
      or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  limit 1;
$$;

create or replace function public.sales_current_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.sales_profiles
  where id = public.sales_current_profile_id()
  limit 1;
$$;

create or replace function public.sales_can_access()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.sales_current_profile_id() is not null;
$$;

create or replace function public.sales_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.sales_current_role() = 'founder_admin';
$$;

create or replace function public.sales_can_reassign()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.sales_profiles
    where id = public.sales_current_profile_id()
      and active = true
      and (
        role = 'founder_admin'
        or (role = 'sales_manager' and can_reassign_leads = true)
      )
  );
$$;

create or replace function public.sales_can_manage_users()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.sales_current_role() = 'founder_admin';
$$;

create or replace function public.sales_bind_current_profile()
returns public.sales_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  profile public.sales_profiles;
begin
  update public.sales_profiles
  set auth_user_id = auth.uid(), updated_at = now()
  where active = true
    and auth.uid() is not null
    and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    and (auth_user_id is null or auth_user_id = auth.uid())
  returning * into profile;

  if profile.id is null then
    select *
    into profile
    from public.sales_profiles
    where active = true
      and (
        auth_user_id = auth.uid()
        or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      )
    limit 1;
  end if;

  if profile.id is null then
    raise exception 'No active sales profile exists for this account.';
  end if;

  return profile;
end;
$$;

create or replace function public.sales_audit_profile_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := public.sales_current_profile_id();
  changes jsonb := '{}'::jsonb;
begin
  if tg_op = 'INSERT' then
    insert into public.sales_audit_log (actor_id, action, entity_type, entity_id, details)
    values (
      actor,
      'create_employee_profile',
      'sales_profile',
      new.id,
      jsonb_build_object(
        'email', new.email,
        'full_name', new.full_name,
        'role', new.role,
        'can_reassign_leads', new.can_reassign_leads,
        'active', new.active
      )
    );

    return new;
  end if;

  if new.full_name is distinct from old.full_name then
    changes := changes || jsonb_build_object('full_name', jsonb_build_object('from', old.full_name, 'to', new.full_name));
  end if;

  if new.role is distinct from old.role then
    changes := changes || jsonb_build_object('role', jsonb_build_object('from', old.role, 'to', new.role));
  end if;

  if new.can_reassign_leads is distinct from old.can_reassign_leads then
    changes := changes || jsonb_build_object(
      'can_reassign_leads',
      jsonb_build_object('from', old.can_reassign_leads, 'to', new.can_reassign_leads)
    );
  end if;

  if new.active is distinct from old.active then
    changes := changes || jsonb_build_object('active', jsonb_build_object('from', old.active, 'to', new.active));
  end if;

  if changes <> '{}'::jsonb then
    insert into public.sales_audit_log (actor_id, action, entity_type, entity_id, details)
    values (actor, 'update_employee_profile', 'sales_profile', new.id, changes);
  end if;

  return new;
end;
$$;

create or replace function public.sales_lead_before_insert_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := public.sales_current_profile_id();
begin
  if actor is null then
    raise exception 'Sales access required.';
  end if;

  if tg_op = 'INSERT' then
    new.created_by = coalesce(new.created_by, actor);
    new.updated_by = actor;

    if new.assigned_to is not null and new.assigned_to <> actor and not public.sales_can_reassign() then
      raise exception 'Only admins or approved managers can assign leads to another employee.';
    end if;

    if new.assigned_to is not null then
      new.protected_at = coalesce(new.protected_at, now());
    end if;

    return new;
  end if;

  if new.assigned_to is distinct from old.assigned_to then
    if not public.sales_can_reassign() then
      if old.assigned_to is not null or new.assigned_to is distinct from actor then
        raise exception 'Only admins or approved managers can reassign a protected lead.';
      end if;
    end if;

    insert into public.sales_assignment_history (
      lead_id,
      changed_by,
      old_owner,
      new_owner,
      reason
    )
    values (
      old.id,
      actor,
      old.assigned_to,
      new.assigned_to,
      case
        when old.assigned_to is null then 'Lead claimed'
        else 'Lead reassigned'
      end
    );
  end if;

  if new.assigned_to is not null
    and (
      old.assigned_to is null
      or new.status in ('Contacted', 'Follow-up Needed', 'Meeting Scheduled', 'Meeting Completed', 'Proposal Sent', 'Negotiation', 'Won')
    ) then
    new.protected_at = coalesce(new.protected_at, now());
  end if;

  new.updated_by = actor;
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.sales_audit_lead_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := public.sales_current_profile_id();
  changes jsonb := '{}'::jsonb;
begin
  if new.category is distinct from old.category then
    changes := changes || jsonb_build_object('category', jsonb_build_object('from', old.category, 'to', new.category));
  end if;

  if new.status is distinct from old.status then
    changes := changes || jsonb_build_object('status', jsonb_build_object('from', old.status, 'to', new.status));
  end if;

  if new.priority is distinct from old.priority then
    changes := changes || jsonb_build_object('priority', jsonb_build_object('from', old.priority, 'to', new.priority));
  end if;

  if new.next_follow_up_at is distinct from old.next_follow_up_at then
    changes := changes || jsonb_build_object(
      'next_follow_up_at',
      jsonb_build_object('from', old.next_follow_up_at, 'to', new.next_follow_up_at)
    );
  end if;

  if new.meeting_at is distinct from old.meeting_at then
    changes := changes || jsonb_build_object('meeting_at', jsonb_build_object('from', old.meeting_at, 'to', new.meeting_at));
  end if;

  if new.meeting_details is distinct from old.meeting_details then
    changes := changes || jsonb_build_object(
      'meeting_details',
      jsonb_build_object('from', old.meeting_details, 'to', new.meeting_details)
    );
  end if;

  if changes <> '{}'::jsonb then
    insert into public.sales_audit_log (actor_id, action, entity_type, entity_id, details)
    values (actor, 'update_lead', 'sales_lead', new.id, changes);
  end if;

  return new;
end;
$$;

create or replace function public.sales_claim_lead(p_lead_id uuid)
returns public.sales_leads
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := public.sales_current_profile_id();
  result public.sales_leads;
begin
  if actor is null then
    raise exception 'Sales access required.';
  end if;

  update public.sales_leads
  set assigned_to = actor,
      protected_at = coalesce(protected_at, now()),
      updated_at = now(),
      updated_by = actor
  where id = p_lead_id
    and assigned_to is null
  returning * into result;

  if result.id is null then
    raise exception 'Lead is already assigned or does not exist.';
  end if;

  insert into public.sales_audit_log (actor_id, action, entity_type, entity_id, details)
  values (actor, 'claim_lead', 'sales_lead', p_lead_id, jsonb_build_object('assigned_to', actor));

  return result;
end;
$$;

create or replace function public.sales_reassign_lead(
  p_lead_id uuid,
  p_new_owner uuid,
  p_reason text default null
)
returns public.sales_leads
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := public.sales_current_profile_id();
  result public.sales_leads;
begin
  if not public.sales_can_reassign() then
    raise exception 'Only admins or approved managers can reassign leads.';
  end if;

  update public.sales_leads
  set assigned_to = p_new_owner,
      protected_at = coalesce(protected_at, now()),
      updated_at = now(),
      updated_by = actor
  where id = p_lead_id
  returning * into result;

  insert into public.sales_assignment_history (
    lead_id,
    changed_by,
    old_owner,
    new_owner,
    reason
  )
  select p_lead_id, actor, null, p_new_owner, coalesce(p_reason, 'Admin reassignment')
  where not exists (
    select 1
    from public.sales_assignment_history
    where lead_id = p_lead_id
      and changed_by = actor
      and new_owner = p_new_owner
      and changed_at > now() - interval '5 seconds'
  );

  insert into public.sales_audit_log (actor_id, action, entity_type, entity_id, details)
  values (
    actor,
    'reassign_lead',
    'sales_lead',
    p_lead_id,
    jsonb_build_object('new_owner', p_new_owner, 'reason', p_reason)
  );

  return result;
end;
$$;

create or replace function public.sales_log_activity(
  p_lead_id uuid,
  p_activity_type text,
  p_outcome text,
  p_note text default null,
  p_next_follow_up_at timestamptz default null,
  p_follow_up_status text default 'Follow-up Needed'
)
returns public.sales_activities
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := public.sales_current_profile_id();
  lead_owner uuid;
  activity public.sales_activities;
  followup_at timestamptz;
  next_status text;
  existing_reminder uuid;
begin
  if actor is null then
    raise exception 'Sales access required.';
  end if;

  select assigned_to into lead_owner
  from public.sales_leads
  where id = p_lead_id for update;

  if lead_owner is null then
    raise exception 'Assign or claim this lead before logging activity.';
  end if;

  if lead_owner <> actor and not public.sales_can_reassign() then
    raise exception 'Only the assigned owner, admins or approved managers can log activity.';
  end if;

  followup_at := coalesce(
    p_next_follow_up_at,
    case
      when p_activity_type in ('Call Completed', 'WhatsApp Sent', 'Email Sent', 'Other')
        and coalesce(p_follow_up_status,'') not in ('No follow-up','Note')
        and p_outcome not in ('Not Interested')
      then now() + interval '5 days'
      else null
    end
  );

  insert into public.sales_activities (
    lead_id,
    employee_id,
    activity_type,
    outcome,
    note,
    next_follow_up_at,
    follow_up_status
  )
  values (
    p_lead_id,
    actor,
    p_activity_type,
    p_outcome,
    nullif(btrim(coalesce(p_note, '')), ''),
    followup_at,
    coalesce(p_follow_up_status, 'Follow-up Needed')
  )
  returning * into activity;

  next_status := case
    when p_activity_type = 'Meeting Scheduled' then 'Meeting Scheduled'
    when p_activity_type = 'Meeting Completed' then 'Meeting Completed'
    when p_activity_type = 'Proposal Sent' then 'Proposal Sent'
    when p_outcome = 'Not Interested' then 'Not Interested'
    when followup_at is not null then 'Follow-up Needed'
    when p_outcome = 'Interested' then 'Contacted'
    else null
  end;

  update public.sales_leads
  set status = coalesce(next_status, status),
      next_follow_up_at = coalesce(followup_at, next_follow_up_at),
      protected_at = coalesce(protected_at, now()),
      updated_by = actor,
      updated_at = now()
  where id = p_lead_id;

  if followup_at is not null then
    select id into existing_reminder
    from public.sales_reminders
    where lead_id = p_lead_id
      and assigned_to = lead_owner
      and status = 'open'
    order by due_at asc
    limit 1;

    if existing_reminder is null then
      insert into public.sales_reminders (
        lead_id,
        assigned_to,
        source_activity_id,
        due_at,
        note,
        created_by,
        updated_by
      )
      values (
        p_lead_id,
        lead_owner,
        activity.id,
        followup_at,
        p_follow_up_status,
        actor,
        actor
      );
    else
      update public.sales_reminders
      set source_activity_id = activity.id,
          rescheduled_from = due_at,
          due_at = followup_at,
          note = p_follow_up_status,
          updated_by = actor,
          updated_at = now()
      where id = existing_reminder;
    end if;
  end if;

  insert into public.sales_audit_log (actor_id, action, entity_type, entity_id, details)
  values (
    actor,
    'log_activity',
    'sales_activity',
    activity.id,
    jsonb_build_object('lead_id', p_lead_id, 'activity_type', p_activity_type, 'outcome', p_outcome)
  );

  return activity;
end;
$$;

create or replace function public.sales_complete_reminder(p_reminder_id uuid)
returns public.sales_reminders
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := public.sales_current_profile_id();
  result public.sales_reminders;
begin
  update public.sales_reminders
  set status = 'completed',
      completed_at = now(),
      updated_by = actor,
      updated_at = now()
  where id = p_reminder_id
    and (assigned_to = actor or public.sales_can_reassign())
  returning * into result;

  if result.id is null then
    raise exception 'Reminder not found or permission denied.';
  end if;

  insert into public.sales_audit_log (actor_id, action, entity_type, entity_id)
  values (actor, 'complete_reminder', 'sales_reminder', p_reminder_id);

  return result;
end;
$$;

create or replace function public.sales_cancel_reminder(p_reminder_id uuid)
returns public.sales_reminders
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := public.sales_current_profile_id();
  result public.sales_reminders;
begin
  update public.sales_reminders
  set status = 'cancelled',
      cancelled_at = now(),
      updated_by = actor,
      updated_at = now()
  where id = p_reminder_id
    and (assigned_to = actor or public.sales_can_reassign())
  returning * into result;

  if result.id is null then
    raise exception 'Reminder not found or permission denied.';
  end if;

  insert into public.sales_audit_log (actor_id, action, entity_type, entity_id)
  values (actor, 'cancel_reminder', 'sales_reminder', p_reminder_id);

  return result;
end;
$$;

create or replace function public.sales_reschedule_reminder(
  p_reminder_id uuid,
  p_due_at timestamptz
)
returns public.sales_reminders
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := public.sales_current_profile_id();
  result public.sales_reminders;
begin
  update public.sales_reminders
  set rescheduled_from = due_at,
      due_at = p_due_at,
      status = 'open',
      updated_by = actor,
      updated_at = now()
  where id = p_reminder_id
    and (assigned_to = actor or public.sales_can_reassign())
  returning * into result;

  if result.id is null then
    raise exception 'Reminder not found or permission denied.';
  end if;

  insert into public.sales_audit_log (actor_id, action, entity_type, entity_id, details)
  values (
    actor,
    'reschedule_reminder',
    'sales_reminder',
    p_reminder_id,
    jsonb_build_object('due_at', p_due_at)
  );

  return result;
end;
$$;

drop trigger if exists sales_profiles_touch_updated_at on public.sales_profiles;
create trigger sales_profiles_touch_updated_at
before update on public.sales_profiles
for each row execute function public.sales_touch_updated_at();

drop trigger if exists sales_profiles_audit_changes on public.sales_profiles;
create trigger sales_profiles_audit_changes
after insert or update on public.sales_profiles
for each row execute function public.sales_audit_profile_change();

drop trigger if exists sales_leads_before_insert_update on public.sales_leads;
create trigger sales_leads_before_insert_update
before insert or update on public.sales_leads
for each row execute function public.sales_lead_before_insert_update();

drop trigger if exists sales_leads_audit_changes on public.sales_leads;
create trigger sales_leads_audit_changes
after update on public.sales_leads
for each row execute function public.sales_audit_lead_change();

drop trigger if exists sales_reminders_touch_updated_at on public.sales_reminders;
create trigger sales_reminders_touch_updated_at
before update on public.sales_reminders
for each row execute function public.sales_touch_updated_at();

alter table public.sales_profiles enable row level security;
alter table public.sales_leads enable row level security;
alter table public.sales_activities enable row level security;
alter table public.sales_reminders enable row level security;
alter table public.sales_assignment_history enable row level security;
alter table public.sales_audit_log enable row level security;

drop policy if exists "Sales profiles are visible to sales team" on public.sales_profiles;
create policy "Sales profiles are visible to sales team"
on public.sales_profiles
for select
to authenticated
using (public.sales_can_access());

drop policy if exists "Admins manage sales profiles" on public.sales_profiles;
create policy "Admins manage sales profiles"
on public.sales_profiles
for all
to authenticated
using (public.sales_can_manage_users())
with check (public.sales_can_manage_users());

drop policy if exists "Sales team reads leads" on public.sales_leads;
create policy "Sales team reads leads"
on public.sales_leads
for select
to authenticated
using (public.sales_can_access());

drop policy if exists "Sales team creates leads" on public.sales_leads;
create policy "Sales team creates leads"
on public.sales_leads
for insert
to authenticated
with check (public.sales_can_access());

drop policy if exists "Assigned owners update leads" on public.sales_leads;
create policy "Assigned owners update leads"
on public.sales_leads
for update
to authenticated
using (
  public.sales_can_reassign()
  or assigned_to = public.sales_current_profile_id()
  or assigned_to is null
)
with check (
  public.sales_can_reassign()
  or assigned_to = public.sales_current_profile_id()
  or assigned_to is null
);

drop policy if exists "Admins delete leads" on public.sales_leads;
create policy "Admins delete leads"
on public.sales_leads
for delete
to authenticated
using (public.sales_is_admin());

drop policy if exists "Sales team reads activities" on public.sales_activities;
create policy "Sales team reads activities"
on public.sales_activities
for select
to authenticated
using (public.sales_can_access());

drop policy if exists "Assigned owners add activities" on public.sales_activities;
create policy "Assigned owners add activities"
on public.sales_activities
for insert
to authenticated
with check (
  public.sales_can_reassign()
  or exists (
    select 1
    from public.sales_leads
    where sales_leads.id = lead_id
      and sales_leads.assigned_to = public.sales_current_profile_id()
  )
);

drop policy if exists "Admins manage activities" on public.sales_activities;
create policy "Admins manage activities"
on public.sales_activities
for update
to authenticated
using (public.sales_is_admin())
with check (public.sales_is_admin());

drop policy if exists "Admins delete activities" on public.sales_activities;
create policy "Admins delete activities"
on public.sales_activities
for delete
to authenticated
using (public.sales_is_admin());

drop policy if exists "Sales team reads reminders" on public.sales_reminders;
create policy "Sales team reads reminders"
on public.sales_reminders
for select
to authenticated
using (public.sales_can_access());

drop policy if exists "Assigned owners create reminders" on public.sales_reminders;
create policy "Assigned owners create reminders"
on public.sales_reminders
for insert
to authenticated
with check (
  public.sales_can_reassign()
  or assigned_to = public.sales_current_profile_id()
);

drop policy if exists "Assigned owners update reminders" on public.sales_reminders;
create policy "Assigned owners update reminders"
on public.sales_reminders
for update
to authenticated
using (
  public.sales_can_reassign()
  or assigned_to = public.sales_current_profile_id()
)
with check (
  public.sales_can_reassign()
  or assigned_to = public.sales_current_profile_id()
);

drop policy if exists "Admins delete reminders" on public.sales_reminders;
create policy "Admins delete reminders"
on public.sales_reminders
for delete
to authenticated
using (public.sales_is_admin());

drop policy if exists "Sales team reads assignment history" on public.sales_assignment_history;
create policy "Sales team reads assignment history"
on public.sales_assignment_history
for select
to authenticated
using (public.sales_can_access());

drop policy if exists "Managers read audit log" on public.sales_audit_log;
create policy "Managers read audit log"
on public.sales_audit_log
for select
to authenticated
using (
  public.sales_is_admin()
  or public.sales_current_role() = 'sales_manager'
);

insert into public.sales_profiles (
  email,
  full_name,
  initials,
  role,
  can_reassign_leads,
  active
)
values (
  'admin@n5club.ae',
  'N5 CLUB Admin',
  'NA',
  'founder_admin',
  true,
  true
)
on conflict (email) do update
set role = excluded.role,
    can_reassign_leads = excluded.can_reassign_leads,
    active = true,
    updated_at = now();

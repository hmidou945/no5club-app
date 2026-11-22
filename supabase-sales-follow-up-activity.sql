-- Update only the existing activity RPC, preserving its grants.
begin;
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
commit;

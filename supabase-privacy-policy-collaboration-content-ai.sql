-- Public document remains Version 1.0, effective 26 October 2026.
-- Apply in coordination with the matching application deployment.
-- Changes the current acceptance revision only; no historic consent changes.
begin;
do $$
begin
  if not exists (
    select 1 from public.member_privacy_settings
    where id = true and policy_version in (
      '1.0-2026-10-27-profile-sharing',
      '1.0-2026-11-01-collaboration-content-ai'
    )
  ) then
    raise exception 'Unexpected current privacy policy version';
  end if;
end $$;
update public.member_privacy_settings
set policy_version = '1.0-2026-11-01-collaboration-content-ai'
where id = true and policy_version = '1.0-2026-10-27-profile-sharing';
commit;

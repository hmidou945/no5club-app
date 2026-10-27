-- The supplied public document is labelled Version 1.0, dated 26 October 2026.
-- Keep a unique internal acceptance revision rather than reusing historic 1.0.
-- Apply after the matching application is deployed. No member record changes.
begin;
do $$
begin
  if not exists (
    select 1 from public.member_privacy_settings
    where id = true and policy_version in ('1.2', '1.0-2026-10-27-profile-sharing')
  ) then
    raise exception 'Unexpected current privacy policy version';
  end if;
end $$;
update public.member_privacy_settings
set policy_version = '1.0-2026-10-27-profile-sharing'
where id = true and policy_version = '1.2';
commit;

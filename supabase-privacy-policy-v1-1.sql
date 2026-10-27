-- Coordinate with deployment of the application and policy version 1.1.
-- Only the current policy setting changes; existing consent records stay intact.
begin;
do $$
begin
  if not exists (
    select 1 from public.member_privacy_settings
    where id = true and policy_version in ('1.0', '1.1')
  ) then
    raise exception 'Unexpected current privacy policy version';
  end if;
end $$;
update public.member_privacy_settings
set policy_version = '1.1'
where id = true and policy_version = '1.0';
commit;

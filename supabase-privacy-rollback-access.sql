-- Recovery only: deploy the previous app revision and disable privacy cron first.
-- Restores the previous access pattern without deleting any member or consent data.
begin;
update public.member_privacy_settings set server_access_only=false where id;
grant insert on public.creator_applications,public.business_requests to anon;
grant select,update on public.creator_applications,public.business_requests to authenticated;
drop policy if exists "Legacy approved creator read" on public.creator_applications;
create policy "Legacy approved creator read" on public.creator_applications for select to authenticated using(public.is_admin());
drop policy if exists "Legacy approved business read" on public.business_requests;
create policy "Legacy approved business read" on public.business_requests for select to authenticated using(public.is_admin());
drop policy if exists "Private creator files require the application server" on storage.objects;
drop policy if exists "Allow public creator uploads" on storage.objects;
create policy "Allow public creator uploads" on storage.objects for insert to anon
with check(bucket_id='creator-uploads' and (storage.foldername(name))[1] in ('profile-photos','insight-files','rate-cards'));
drop policy if exists "Allow admins to read creator uploads" on storage.objects;
create policy "Allow admins to read creator uploads" on storage.objects for select to authenticated using(bucket_id='creator-uploads' and public.is_admin());
commit;

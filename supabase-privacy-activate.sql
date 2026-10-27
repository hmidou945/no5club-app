-- Phase 2: close legacy browser access after the new server routes are working.
begin;
update public.member_privacy_settings set server_access_only=true where id;
revoke all on public.creator_applications,public.business_requests,public.admin_users from anon,authenticated;
alter table public.admin_users enable row level security;
do $$ declare p record; begin
  for p in select policyname from pg_policies where schemaname='storage' and tablename='objects'
    and (coalesce(qual,'') ilike '%creator-uploads%' or coalesce(with_check,'') ilike '%creator-uploads%') loop
    execute format('drop policy %I on storage.objects',p.policyname);
  end loop;
end $$;
drop policy if exists "Private creator files require the application server" on storage.objects;
create policy "Private creator files require the application server" on storage.objects
as restrictive for all to anon,authenticated
using (bucket_id <> 'creator-uploads') with check (bucket_id <> 'creator-uploads');
commit;

alter table public.creator_applications
add column if not exists profile_photo_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'creator-uploads',
  'creator-uploads',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where lower(email) = lower(auth.jwt() ->> 'email')
  );
$$;

drop policy if exists "Allow public creator photo upload" on storage.objects;
create policy "Allow public creator photo upload"
on storage.objects
for insert
to anon
with check (
  bucket_id = 'creator-uploads'
  and (storage.foldername(name))[1] = 'profile-photos'
);

drop policy if exists "Allow admins to read creator uploads" on storage.objects;
create policy "Allow admins to read creator uploads"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'creator-uploads'
  and public.is_admin()
);

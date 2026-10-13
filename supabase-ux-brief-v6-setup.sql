alter table public.creator_applications
add column if not exists profile_photo_path text,
add column if not exists status text default 'new',
add column if not exists internal_notes text,
add column if not exists date_of_birth date,
add column if not exists cultural_background text[],
add column if not exists languages text[];

alter table public.creator_applications
add column if not exists rate_card_path text,
add column if not exists insight_file_paths text[];

alter table public.business_requests
add column if not exists status text default 'new',
add column if not exists internal_notes text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'creator-uploads',
  'creator-uploads',
  false,
  20971520,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf'
  ]::text[]
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

update storage.buckets
set allowed_mime_types = array[
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf'
]::text[],
file_size_limit = 20971520
where id = 'creator-uploads';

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
drop policy if exists "Allow public creator uploads" on storage.objects;
create policy "Allow public creator uploads"
on storage.objects
for insert
to anon
with check (
  bucket_id = 'creator-uploads'
  and (storage.foldername(name))[1] in ('profile-photos', 'insight-files', 'rate-cards')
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

drop policy if exists "Allow admins to update creator applications" on public.creator_applications;
create policy "Allow admins to update creator applications"
on public.creator_applications
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Allow admins to update business requests" on public.business_requests;
create policy "Allow admins to update business requests"
on public.business_requests
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

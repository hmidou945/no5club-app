alter table public.creator_applications
add column if not exists rate_card_path text,
add column if not exists insight_file_paths text[];

update storage.buckets
set allowed_mime_types = array[
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf'
]
where id = 'creator-uploads';

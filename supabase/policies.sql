-- Run these statements in your Supabase SQL editor for the project at https://nbtotsrcbcvfwfkvcfjf.supabase.co

-- 1. Enable RLS on the image_overrides table and allow anonymous access.
create table if not exists image_overrides (
  id text primary key,
  path text not null,
  url text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table image_overrides enable row level security;

create policy if not exists "Anon select image_overrides"
  on image_overrides
  for select
  to anon
  using (true);

create policy if not exists "Anon insert image_overrides"
  on image_overrides
  for insert
  to anon
  with check (true);

create policy if not exists "Anon update image_overrides"
  on image_overrides
  for update
  to anon
  using (true)
  with check (true);

create policy if not exists "Anon delete image_overrides"
  on image_overrides
  for delete
  to anon
  using (true);

-- 2. Enable RLS on storage.objects for the `images` bucket.
alter table storage.objects enable row level security;

create policy if not exists "Anon select images"
  on storage.objects
  for select
  to anon
  using (bucket_id = 'images');

create policy if not exists "Anon insert images"
  on storage.objects
  for insert
  to anon
  with check (bucket_id = 'images');

create policy if not exists "Anon update images"
  on storage.objects
  for update
  to anon
  using (bucket_id = 'images')
  with check (bucket_id = 'images');

create policy if not exists "Anon delete images"
  on storage.objects
  for delete
  to anon
  using (bucket_id = 'images');

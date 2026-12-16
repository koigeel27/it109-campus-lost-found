-- Add a timestamp so the feed can be sorted newest first.
alter table public.items
  add column if not exists created_at timestamptz not null default now();

-- RLS is already on; this is a safe no-op if so.
alter table public.items enable row level security;

-- Signed-in users may read moderated items only. Pending items stay hidden.
-- No insert/update/delete policies exist, so those stay denied.
drop policy if exists "Signed-in users can read moderated items" on public.items;
create policy "Signed-in users can read moderated items"
  on public.items
  for select
  to authenticated
  using (status in ('verified', 'claimed', 'returned'));

-- Indexes for the feed and the type filter.
create index if not exists items_feed_idx on public.items (created_at desc, id desc);
create index if not exists items_type_status_idx on public.items (type, status);

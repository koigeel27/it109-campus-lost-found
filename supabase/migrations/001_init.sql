-- Initial main record table for Campus Lost & Found.
create table public.items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 100),
  type text not null check (type in ('lost', 'found')),
  category text not null,
  location text not null,
  status text not null default 'pending'
    check (status in ('pending', 'verified', 'claimed', 'returned'))
);

alter table public.items enable row level security;

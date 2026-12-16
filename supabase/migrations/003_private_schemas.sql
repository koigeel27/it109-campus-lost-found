-- 003: one private schema per service (accounts, items, claims).
-- The browser never reads these tables. Only the Edge Functions do, over a
-- direct Postgres connection. RLS is ON with no policies for anon/authenticated,
-- and all privileges are revoked, so access is denied by default.
-- Safe to run more than once.

create schema if not exists accounts;
create schema if not exists items;
create schema if not exists claims;

-- Remove policies from earlier drafts so nothing is left open.
do $$
declare r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies
           where schemaname in ('accounts', 'items', 'claims') loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- ---------- accounts ----------
create table if not exists accounts.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 80),
  role text not null default 'member' check (role in ('member', 'admin')),
  notify_claim_email boolean not null default true,
  created_at timestamptz not null default now()
);
alter table accounts.profiles add column if not exists notify_claim_email boolean not null default true;

create table if not exists accounts.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  target_id uuid,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------- items ----------
create table if not exists items.items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  type text not null check (type in ('lost', 'found')),
  category text not null check (char_length(category) between 1 and 50),
  location text not null check (char_length(location) between 1 and 100),
  description text not null default '' check (char_length(description) <= 500),
  status text not null default 'pending' check (status in ('pending', 'verified', 'claimed', 'returned')),
  photo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table items.items add column if not exists photo_path text;
create index if not exists items_feed_idx on items.items (created_at desc, id desc);
create index if not exists items_owner_idx on items.items (owner_id);
create index if not exists items_type_status_idx on items.items (type, status);

create table if not exists items.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  target_id uuid,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------- claims ----------
-- item_id has no foreign key: the item lives in another service's schema.
-- item_title / item_owner_id / claimant_name are snapshots taken when the claim
-- is made, so this service never has to read another service's tables.
create table if not exists claims.claims (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null,
  item_title text not null default '',
  item_owner_id uuid,
  claimant_id uuid not null references auth.users(id) on delete cascade,
  claimant_name text not null default '',
  message text not null check (char_length(message) between 1 and 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table claims.claims add column if not exists item_title text not null default '';
alter table claims.claims add column if not exists item_owner_id uuid;
alter table claims.claims add column if not exists claimant_name text not null default '';
create index if not exists claims_item_id_idx on claims.claims (item_id);
create index if not exists claims_claimant_idx on claims.claims (claimant_id, created_at desc);
create index if not exists claims_owner_idx on claims.claims (item_owner_id);
-- One open claim per person per item.
create unique index if not exists claims_one_pending_per_user_item
  on claims.claims (item_id, claimant_id) where status = 'pending';

create table if not exists claims.webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null,
  provider text not null,
  status text not null check (status in ('sent', 'failed', 'skipped')),
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists claims.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  target_id uuid,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists accounts_audit_created_idx on accounts.audit_log (created_at desc);
create index if not exists items_audit_created_idx on items.audit_log (created_at desc);
create index if not exists claims_audit_created_idx on claims.audit_log (created_at desc);

-- ---------- access rules: deny by default ----------
alter table accounts.profiles enable row level security;
alter table accounts.audit_log enable row level security;
alter table items.items enable row level security;
alter table items.audit_log enable row level security;
alter table claims.claims enable row level security;
alter table claims.webhook_deliveries enable row level security;
alter table claims.audit_log enable row level security;

revoke all on schema accounts, items, claims from anon, authenticated;
revoke all on all tables in schema accounts, items, claims from anon, authenticated;
revoke all on all sequences in schema accounts, items, claims from anon, authenticated;
alter default privileges in schema accounts, items, claims revoke all on tables from anon, authenticated;

-- ---------- profile row for every new user ----------
create or replace function accounts.ensure_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into accounts.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function accounts.ensure_profile() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function accounts.ensure_profile();

-- Profiles for users who signed up before this migration.
insert into accounts.profiles (id, full_name)
select id, left(coalesce(raw_user_meta_data ->> 'full_name', ''), 80) from auth.users
on conflict (id) do nothing;

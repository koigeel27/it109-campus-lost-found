-- 005: the skeleton table public.items is replaced by items.items.
-- Close it off. Drop the table yourself once you no longer need its rows.
drop policy if exists "Signed-in users can read moderated items" on public.items;
drop policy if exists "Owners create items" on public.items;
drop policy if exists "Owners update pending items" on public.items;
drop policy if exists "Owners delete pending items" on public.items;
revoke all on public.items from anon, authenticated;

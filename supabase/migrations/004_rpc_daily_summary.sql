-- 004: a real database function (RPC). The Edge Function rpc-daily-summary
-- calls it through PostgREST: POST /rest/v1/rpc/daily_summary.
-- Counting happens inside Postgres, not in JavaScript.
-- Only the service role may run it; the browser cannot.

create or replace function public.daily_summary()
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select json_build_object(
    'total',          count(*) filter (where status <> 'pending'),
    'lost',           count(*) filter (where status <> 'pending' and type = 'lost'),
    'found',          count(*) filter (where status <> 'pending' and type = 'found'),
    'returned',       count(*) filter (where status = 'returned'),
    'awaiting_review', count(*) filter (where status = 'pending'),
    'reported_today', count(*) filter (where created_at >= date_trunc('day', now()))
  )
  from items.items;
$$;

revoke all on function public.daily_summary() from public, anon, authenticated;
grant execute on function public.daily_summary() to service_role;

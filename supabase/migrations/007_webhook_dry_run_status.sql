alter table claims.webhook_deliveries
  drop constraint if exists webhook_deliveries_status_check;

alter table claims.webhook_deliveries
  add constraint webhook_deliveries_status_check
  check (status in ('sent', 'failed', 'skipped', 'dry_run'));

-- Track event type so webhook retries can be deduplicated by claim and event.
alter table claims.webhook_deliveries
  add column if not exists event text not null default 'claim.created'
  check (event in ('claim.created', 'integration.test'));

create index if not exists webhook_deliveries_dedupe_idx
  on claims.webhook_deliveries (claim_id, event, created_at desc);

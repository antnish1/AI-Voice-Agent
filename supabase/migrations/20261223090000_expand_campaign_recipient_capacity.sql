-- Increase campaign recipient capacity while retaining positive-count checks.
-- The application still enforces a 5 MB upload and a 50,000-row operational ceiling.
alter table public.campaign_recipient_batches
  drop constraint if exists campaign_recipient_batches_total_records_check;
alter table public.campaign_recipient_batches
  add constraint campaign_recipient_batches_total_records_check
  check (total_records between 1 and 50000);
alter table public.campaign_recipient_batches
  drop constraint if exists campaign_recipient_batches_eligible_records_check;
alter table public.campaign_recipient_batches
  add constraint campaign_recipient_batches_eligible_records_check
  check (eligible_records between 1 and 50000);

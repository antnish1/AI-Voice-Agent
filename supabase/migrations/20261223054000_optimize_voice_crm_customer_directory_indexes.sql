-- Applied to AI VOICE AGENT project on 2026-12-23.
create index if not exists voice_call_records_dealer_customer_started_perf_idx on public.voice_call_records (dealership_id,customer_id,started_at desc) where customer_id is not null;
create index if not exists voice_call_records_dealer_answered_customer_perf_idx on public.voice_call_records (dealership_id,customer_id) where status='answered' and customer_id is not null;
create index if not exists crm_callbacks_dealer_pending_customer_perf_idx on public.crm_callbacks (dealership_id,customer_id) where status in ('pending','requested','scheduled') and customer_id is not null;
create index if not exists customers_dealer_created_perf_idx on public.customers (dealership_id,created_at desc,id);
create index if not exists customers_dealer_active_perf_idx on public.customers (dealership_id,created_at desc,id) where consent_status='verified' and do_not_call=false;

-- KIA customer-requested follow-up: preserve date-only consent without inventing a time.
-- Non-destructive: the existing callback queue, manager access and AI dispatcher
-- remain unchanged. New rows are explicitly HUMAN tasks, not outbound AI calls.
alter table public.crm_callbacks
 add column if not exists customer_followup_date date;
alter table public.crm_callbacks
 add column if not exists customer_followup_request_key text;

create unique index if not exists crm_callbacks_customer_followup_request_key_uq
 on public.crm_callbacks (dealership_id,customer_followup_request_key)
 where customer_followup_request_key is not null;

comment on column public.crm_callbacks.customer_followup_date is
 'Customer-approved date for a service reminder follow-up; null if no date agreed. Date alone does NOT confirm a calling time.';
comment on column public.crm_callbacks.customer_followup_request_key is
 'Opaque application-generated idempotency key. Unique per dealership for an explicitly approved follow-up request.';

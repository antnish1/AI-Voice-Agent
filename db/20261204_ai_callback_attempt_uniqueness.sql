-- Prevent one Sarvam attempt from being attributed to multiple CRM callbacks.
create unique index if not exists crm_callbacks_ai_attempt_id_unique on public.crm_callbacks(ai_attempt_id) where ai_attempt_id is not null;

-- Additive, nullable diagnostics; do not change existing launch states or RLS.
ALTER TABLE public.voice_campaign_launches ADD COLUMN IF NOT EXISTS failure_stage text, ADD COLUMN IF NOT EXISTS failure_http_status integer, ADD COLUMN IF NOT EXISTS failure_message text;

-- Expand existing audit action constraint, without changing permissions or stored events.
BEGIN;
ALTER TABLE public.voice_campaign_control_events DROP CONSTRAINT voice_campaign_control_events_action_check;
ALTER TABLE public.voice_campaign_control_events ADD CONSTRAINT voice_campaign_control_events_action_check CHECK (action IN ('pause','resume','cancel'));
COMMIT;

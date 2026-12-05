# Controlled Kajal V76 automatic callback rollout

This rollout is **only for the authorized QA number**. Do not add real participants before verifying one complete successful return call and collecting appropriate consent.

## Required Vercel production environment
- `AI_CALLBACK_AGENT_VERSION=77` — exact committed version; independent of global campaign default (V65).
- `AI_CALLBACK_ALLOWED_NUMBERS=+919329861634` — only this one authorized test recipient.
- `AI_CALLBACK_ALLOWED_DEALERSHIP_ID=98468a52-9b19-4647-9ae5-6ac984cc6b57` — only Frontier MG Noida.
- `AI_CALLBACK_CONTEXT_MODE=generic_v77` — explicit acknowledgement that instant outbound has NO personalized prior call variables; the dedicated V77 agent must ask for service facts and identity without invention.
- `AI_CALLBACK_ACTIVATED_AT=<UTC ISO8601 timestamp at activation>` — queue records CREATED before this moment cannot be called. Set it before enabling the flag.
- `ENABLE_AI_CALLBACKS=true` — turns the automated callback feature on **only when** every preceding gate passes.
- Existing `ENABLE_LIVE_CALLS=true`, `CRON_SECRET` and `SARVAM_STORED_WEBHOOK_ID` must remain configured.
- Redeploy the reviewed main commit after changing env vars so all the production functions see the same settings.

## Controlled test
1. Do not use an old queued callback. Create one fresh one-number Kajal V76 CRM campaign AFTER activation, with signed webhook and the fully sourced 33-column CSV.
2. During the call say: "Kajal, 10 minute baad mujhe dobara phone karna. Callback request note karo aur abhi call end kar do."
3. Verify new `crm_callbacks` row: `callback_mode=ai`, `status=scheduled`, `ai_dispatch_status=queued`, exact IST due time, same participant phone and same original call link.
4. The five-minute scheduler sees only the post-activation record. It checks: allowed number, original answered human call, consent, suppression, unique approved recipient snapshot, calling-hours window, <=30 minutes overdue, no other unresolved callback, pinned committed V76 agent and active verified connection.
5. At most one Sarvam outbound attempt should be submitted. After signed webhook, CRM Call Logs must contain the callback call linked to its original callback ID; Callback Management must show Completed, Failed or Unknown.
6. If uncertain/unknown, investigate without placing another call. Never manually reset it to queued until reconciled. If blocked, inspect the stored internal reason.
7. **After one test**, disable `ENABLE_AI_CALLBACKS` again before widening the audience. To test real participants later, explicitly review and add consented numbers to the allowlist in small batches only after proper authorization.

## Safety
- Historic callbacks (e.g. 5 Dec 2026 11:24 and 12:10 IST) predate activation and are excluded.
- Calls outside Monday–Saturday, 10 AM–6 PM IST are not dialed.
- A callback over 30 minutes late is excluded from dialing.
- An empty allowed-numbers list means NO automatic calls.
- No changes are made to customer-facing campaigns or the main global agent default.

## Important provider schema correction (5 December)
Sarvam instant outbound request's `user_config` uses only `user_phone_number`; the previously sent `app_variables` was undocumented and got HTTP 422. The V77 follow-up mode deliberately cannot recite earlier recipient-specific vehicle/service details. Do not enable it for another dealership or broaden the allowlist until a secure on-start lookup provides verified context. Re-enable only after one approved number is tested and the provider returns an attempt ID; **no automatic retry of old failed records**.

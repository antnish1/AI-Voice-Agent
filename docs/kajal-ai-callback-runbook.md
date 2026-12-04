# Kajal customer-requested AI callback runbook

## Current release posture
The callback queue and worker are intentionally **OFF** until the operator completes a verified end-to-end test and explicitly opts in to real customer callbacks. Deploying this code does not automatically enable outbound calls.

## End-to-end behavior
1. A customer explicitly asks **Kajal** to call again, e.g. "mujhe 3 ghante baad phone karna".
2. The signed Sarvam call result provides the original call end time, conversation transcript, recipient and extracted callback preference.
3. `processVerifiedCallActions` creates a callback scheduled at original-call-end + three hours. An advisor/price estimate request is **human**, never AI.
4. The record is visible under **Callbacks** with `callback_mode`, `ai_dispatch_status`, customer and requested IST time.
5. The five-minute cron worker only runs when `ENABLE_AI_CALLBACKS=true`, `ENABLE_LIVE_CALLS=true`, signed webhook configured, and an active committed callback-capable Kajal profile (V73+) is selected.
6. At dispatch it rechecks original answered human call, exact customer number, unique authorized recipient snapshot, current DNC/consent, vehicle suppression, configured caller connection, original agent identity, and Mon–Sat 10:00–18:00 IST.
7. A conditional database claim ensures only one concurrent cron task submits a callback. Provider attempt ID is persisted, and the signed no-campaign Sarvam webhook records outcome.
8. Submitted/unknown attempts are **never automatically retried**. Staff may select a new time for one retry **only** on a verified busy/no-answer result.

## Due-time safety
- The 5-minute cron checks jobs past their requested time; jobs more than 30 minutes late are marked for staff handling, not called unexpectedly the next day.
- Requests without a resolvable exact time remain human callback-review tasks.
- The queue does not dial Sundays or outside 10 AM–6 PM IST.
- Any opt-out or sold-vehicle suppression blocks dialing.

## Callback state and UI
- `callback_mode=human`: service advisor/staff follow-up; never an automatic call.
- `ai_dispatch_status=queued`: waiting for due time and all guards.
- `claimed`: one dispatcher owns the attempt.
- `submitted`: Sarvam accepted the request; **not proof of connection**.
- `completed`: signed webhook confirms connected human answer.
- `failed`: known no-answer/busy/voicemail or a preflight block; inspect reason.
- `unknown`: provider acceptance or persistence uncertain; reconcile before any retry.
- `cancelled`: staff cancelled before submission.

## Secure activation checklist
- [x] Additive `db/20261204_ai_callback_queue.sql` applied to the AI VOICE AGENT Supabase database; pre-existing records remain human/manual.
- [ ] Deploy merged, CI-green code; verify Vercel scheduled job exists and its auth uses `CRON_SECRET`.
- [ ] Commit and separately validate V73 return-call speech against an approved, consented test number.
- [ ] Confirm signed callback webhook can reconcile a real allowed test call without duplicate submission.
- [ ] Confirm a denied/revoked contact and a sold vehicle are blocked before making a real call.
- [ ] Explicitly set `ENABLE_AI_CALLBACKS=true` only after test approval; `ENABLE_LIVE_CALLS` remains a separate gate.
- [ ] Monitor queue failures, uncertain attempts, and cron runtimes after activation.

Do not paste API tokens or database service keys into GitHub, reports, or support messages.

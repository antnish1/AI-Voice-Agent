# Kajal V76 autonomous callback — controlled release checklist

## Verified behavior
- Signed Sarvam campaign webhook creates a callback in `crm_callbacks` only after an actual human explicitly requests a phone callback and the time can be resolved against the original call's end time in IST.
- A human advisor/estimate request remains a **staff callback**, not an AI dial.
- Each eligible AI callback retains the original CRM campaign, a source call ID, the verified recipient phone number and the exact approved recipient snapshot.
- The callback worker checks at five-minute intervals (Vercel cron). It **does not dial** until all three gates are configured: `ENABLE_LIVE_CALLS=true`, `ENABLE_AI_CALLBACKS=true`, and explicit committed `AI_CALLBACK_AGENT_VERSION=76` (or higher reviewed version). A valid active Kajal connection, caller number, signed webhook and cron secret are also required. The normal campaign default can remain V65.
- On an eligible due request, the worker rechecks consent/opt-out, source call status, exact recipient match, unique campaign linkage, sold-vehicle suppression, Mon–Sat 10:00–18:00 IST and <=30-minute lateness. A conditional DB claim prevents two workers from placing the same call.
- The worker sends the *committed pinned agent*, original sanitized approved variables, recomputed verified Hindi spoken dates and `callback_is_followup=TRUE`. Kajal then knows this is a return call and acknowledges the earlier customer request.
- Sarvam standalone outbound uses a signed stored webhook. The webhook matches `ai_attempt_id`, writes the call to `voice_call_records`, then reconciles the callback status. Uncertain responses remain `unknown` and are never blindly retried.

## What was fixed following the 5 December real call
- The previously spoken **2016** for verified **2026** is avoided by explicitly deriving Hindi date pronunciation *from the verified CRM ISO inputs*. The source ISO stays unmodified.
- Unknown dates result in empty speech fields; the agent must state they are unverified rather than guessing.
- Recent odometer mileage is not the odometer at the previous service.
- One final `end_interaction` tool argument is the only final audio source.
- A first-contact request must not be acknowledged as a guaranteed future call before the CRM actually submits it.

## Important: the feature remains disabled
Deploying the code and committing V76 must NOT change environment flags or place calls. Before the **next controlled real-phone test**, verify the explicit callback version is committed, the recipient opted in to the test, the regular outgoing campaign has a signed webhook, and only that single approved number can be dialed. The operator must intentionally enable the callback flag for a limited authorized test, after the safe start time and business hours are known.

The earlier callback record with a 5 December 2026 11:24:54 IST due time must NOT be replayed; it is stale. A new consented call and new callback request are required.

## Pass criteria for the next test
1. Original call ends with a C1 extraction and exactly one spoken closing.
2. One new `crm_callbacks` row appears, with the requested IST time and AI callback mode.
3. The worker claims exactly that due callback, checks all suppressions and sends at most one outbound call.
4. The return call uses committed V76+, correctly identifies itself as the requested follow-up, and uses only verified supplied dates.
5. The signed return-call webhook saves one call log with callback provenance and marks the callback completed/failed/unknown correctly.
6. No duplicate calls, invented bookings, unsupported dates or advisor impersonation.

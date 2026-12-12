# Kajal: verified short complaint numbers and booking/callback recovery

## Six-character complaint references — all cases

After the reviewed database migration and API deployment, Kajal will use a **database-verified `C` plus five digits** for every complaint (e.g. `C14526`).

- New complaints have canonical `reference=C10000`, `short_reference=C10000` (sequential global, unique, no cycle).
- Historical `CMP-...` complaints keep their original canonical `reference` internally and gain a stable, uniquely indexed `short_reference=Cxxxxx`. Original references, callbacks, case statements and database audit links are NOT rewritten.
- All agent-facing complaint creation, lookup, correction and trusted pre-call briefing use **short_reference**, and fail closed when the alias cannot be confirmed.
- The human callback backend resolves a six-character public ID back to the caller-scoped canonical complaint and reuses the existing unresolved task. It does not fabricate a callback from an unknown public ID.
- Old canonical IDs remain accepted for existing audited workflows; no synthetic short number is ever invented by the LLM.
- The maximum range is `C10000`–`C99999`. No ID is reused or wrapped at exhaustion; a future capacity expansion is a separate planned change.

**Release sequence requiring separate approval:** review and merge draft PR, apply Supabase migration on the approved project, deploy the matching website revision, verify the correct Sarvam tool URLs and re-test the original Kajal v108 draft. Deploying the app before the migration must fail closed rather than silently invent IDs. None of these production release actions is authorized by preparation of this PR.

## Booking/callback regressions found in latest v108 QA

At the latest test the user repeatedly said `आज` and `कल`. The Sarvam adapter rejected the supplied date phrases with `EXACT_DATE_CLARIFICATION_REQUIRED` even when the requested ISO date matched the current IST date. The new guard accepts only exactly matching `आज`/`कल`/`परसों` (and English equivalents), and continues to reject mismatching dates, vague weekends and incorrect weekdays. The backend still requires future slots, business hours, full pickup/drop and explicit customer approval.

The CRM recognizes explicit Hindi approval variants `करो`, `चलेगा` and `यस` (not `हम्म`). Existing booking references are preserved; failed writes never become confirmed.

The call also ended with an agent claim about requesting a booking follow-up without a call to `frontier_request_advisor_callback`. Original Kajal v108 draft now instructs that no callback can be claimed without an actual affirmative tool result, and no booking may be retried repeatedly with identical invalid data.

## v108 latest Playground call — observed nudge issue

In a v108 QA call on 12 December 2026, the caller complained about repeated service reminders and lack of remembered prior calls. Kajal saved a complaint, then read a long `CMP-` reference. The automated nudge **“हेलो, आवाज़ आ रही है?”** played immediately afterward in the transcript; the user replied that audio was audible and asked to end the call.

The Sarvam agent settings read-only inspection showed:
- First inactivity nudge: 12 seconds, “Hello, awaaj aa rahi hai?”
- Second inactivity nudge: 18 seconds, long auto-disconnect notice.
- End interaction after consecutive nudges: enabled.
- The call ended by the agent in response to the caller's explicit request, **not** by an observed nudge-driven disconnect.

The audio-timestamp report shows the caller finished approving the complaint around **92.56 seconds**, while the assistant's complaint confirmation (including the nudge) starts around **113.37 seconds** — an approximately **20.8-second gap** spanning the tool/response pipeline. Some other audio boundaries are inconsistent around interrupted turns, so treat these as approximate. The call trace does **not** expose a raw nudge timer event or an independent timestamp for the nudge within that combined assistant response. This supports the hypothesis that a 12-second inactivity timer is counting *pending response/tool time* instead of waiting only after the assistant finishes, but it does not prove the internal timer implementation.

## Follow-up audit — preserve exact current timing and wording

User requirement: **DO NOT change the configured timeouts or either message.** Audit nudge triggering reliability only.

Sarvam's original Kajal v107 and v108 draft were read back and compared. Their complete `interaction_config.nudge_config` objects match, including `enable_inactivity_nudge=true`, `end_interaction_after_consecutive_nudges=true` and the per-language template mappings. These are the exact current Hindi settings:

| Order | Timeout | Existing Hindi spoken message |
| --- | --- | --- |
| 1 | 12 seconds | `हेलो, आवाज़ आ रही है?` |
| 2 | 18 seconds | `आपकी तरफ से कोई रिस्पॉन्स नहीं आ रहा है, इसलिए कॉल डिस्कनेक्ट कर रही हूँ, थैंक यू।` |

Read-only audio/interaction reviews on **12 December 2026**:
- **13:38:03 IST**: first nudge appeared after the greeting, then caller ended the test. Working example.
- **14:55:04 IST**: first nudge appeared after verified complaint confirmation. The caller's approval ended near 92.56 seconds; agent response containing both complaint ID and nudge started near 113.37 seconds. Tool processing may affect the nudge, but a separate timer-event record is not exposed.
- **14:57:16 IST**: assistant turn ended near 53.38 seconds, caller next spoke near 88.90 seconds, **~35.52 seconds without transcribed speech** and neither nudge appears. Another apparent ~21.74-second gap occurred between agent completion at 106.02 seconds and next caller speech at 127.76 seconds, with no nudge. The customer explicitly asked why Kajal was silent. An absence of transcribed speech is not definitive proof that voice activity detection saw continuous silence; background audio or untranscribed utterances could reset its clock.

**Assessment:** the configuration is correctly enabled and nudges have fired in other calls; activation is not proven reliable for every qualifying silence interval. The vendor telemetry accessible here lacks raw voice-activity start/stop signals, inactivity-timer state, and nudge emit timestamps, so it cannot establish whether the cause is missed timer invocation, spurious VAD activity, delayed audio output, or a stale runtime instance.

## Controlled acceptance test — existing timings/messages only

Run one new controlled real-audio Playground test of **original Kajal v108** when a person is available to intentionally remain silent. Text-only chat/evaluation cannot validate an audio inactivity timer.

1. After Kajal finishes a question, leave the microphone truly quiet. Check the **existing first nudge at 12 seconds** (no adjustment).
2. Continue silence. Check the **existing second nudge at 18 seconds** according to Sarvam's nudge sequence and confirm the configured end-after-unanswered behavior. Keep the exact existing messages unchanged.
3. Speak between the two nudges. Confirm the second nudge is cancelled/reset after voice activity.
4. Repeat after one successful CRM-tool action and one slow tool response; check that timer behavior is correct and messages are not interleaved with the assistant's own speech.
5. Capture audio playback times and ask Sarvam support for the server-side VAD/timer/emit records for the above three known interaction IDs if any expected nudge is absent. Do not interpret transcript gaps alone as proof of timer failure.

## v108 draft adjustment applied for the next Playground call

With the user's approval to implement and re-test, the original Kajal **v108 draft** voice activity detection `interaction_config.vad_config.speech_frame_config.volume_threshold` was changed from **-40** to **-35 dB**. This is a limited sound sensitivity adjustment intended to reduce false speech detection from background noise; its effectiveness is still unverified by a new audio test. A less-sensitive VAD could also miss very quiet callers, so check that normal low-volume speech is recognized.

The Sarvam update reported **only this VAD field changed**, and the version readback confirmed that the first/second nudge thresholds remain **12 / 18 seconds**, both Hindi/English messages are unchanged, and `enable_inactivity_nudge` plus end-after-consecutive-nudges remain enabled. The selected voice, greeting, language support, tools and prior prompt are unchanged. The draft was not committed, published or deployed.

The new Playground call should validate both (a) silence nudges firing at the configured thresholds and (b) soft-spoken customers still being heard. **No test phone call was placed, and no production database/code deployment was performed.** A platform-level guarantee remains impossible without raw nudge/VAD telemetry and an actual audio test.

# Kajal: short complaint IDs and v108 silence-nudge investigation

## Requested format

New complaint references should contain **exactly six characters**: `C` plus five decimal digits, such as `C14526`. The migration switches the **default for future complaints only** to a monotonically increasing global sequence starting at `C10000`. No legacy `CMP-...` IDs are rewritten; existing case links, customer-facing histories, callbacks, statement records and lookup contracts must keep working.

The database's existing unique index enforces uniqueness, and the sequence is non-cycling, with capacity through `C99999`. Sequence gaps are acceptable. At exhaustion, generation must fail closed; it must never reuse an old number. New writes stay behind existing authenticated CRM procedures.

Production rollout requires **separate approval** for PR merge, database migration, website deployment and agent changes. Code in this branch does not affect any of them until approved.

## v108 latest Playground call — observed nudge issue

In a v108 QA call on 12 December 2026, the caller complained about repeated service reminders and lack of remembered prior calls. Kajal saved a complaint, then read a long `CMP-` reference. The automated nudge **“हेलो, आवाज़ आ रही है?”** played immediately afterward in the transcript; the user replied that audio was audible and asked to end the call.

The Sarvam agent settings read-only inspection showed:
- First inactivity nudge: 12 seconds, “Hello, awaaj aa rahi hai?”
- Second inactivity nudge: 18 seconds, long auto-disconnect notice.
- End interaction after consecutive nudges: enabled.
- The call ended by the agent in response to the caller's explicit request, **not** by an observed nudge-driven disconnect.

The audio-timestamp report shows the caller finished approving the complaint around **92.56 seconds**, while the assistant's complaint confirmation (including the nudge) starts around **113.37 seconds** — an approximately **20.8-second gap** spanning the tool/response pipeline. Some other audio boundaries are inconsistent around interrupted turns, so treat these as approximate. The call trace does **not** expose a raw nudge timer event or an independent timestamp for the nudge within that combined assistant response. This supports the hypothesis that a 12-second inactivity timer is counting *pending response/tool time* instead of waiting only after the assistant finishes, but it does not prove the internal timer implementation.

## Proposed safe QA action — not applied

Test in the **original Kajal draft** with controlled silence, speech, barge-in and long reference readbacks:
1. On an active turn, nudge must not interrupt agent audio, an API-tool operation, or caller speech. After a verified complaint confirmation, allow the caller enough time to hear and note the ID.
2. After deliberate caller silence, first nudge should be short and conversational: “जी, आवाज़ आ रही है?”
3. Offer more time before the second nudge and disconnect; avoid a long robotic disconnect sentence.
4. If the caller responds at any time, reset the silence state. A nudge must not end the call after the caller has resumed speaking.
5. Compare actual audio timestamps with raw vendor telemetry; don't infer timing from transcript order alone.

**No Sarvam configuration was modified** by this PR. Nudge settings require a separate, explicit production-agent change authorization.

# Kajal KIA live-campaign remediation — production release checklist

Status: **review-only branch; no merge, no release, no agent publication, no outbound call**.

## Verified issues
The 14 December 2026 first-ten KIA campaign revealed (1) a static Playground Sonet example contaminating Seltos calls, (2) real customer weekday callback and pickup preferences not reaching the CRM correctly, (3) a wrong Thursday/Friday date extraction, (4) a pickup arrangement spoken as confirmed without workshop confirmation, and (5) IVR/voicemail calls counted as human speech. This document intentionally includes no actual customer names, phones, recordings or transcript content.

## 1 — New Sarvam draft v109 remediation (requires separate approval)

**Do not attempt to hot-edit the immutable committed v108 campaign.**

In **draft v109** only, replace the **entire** historical section beginning `KIA PLAYGROUND QA OVERRIDE — 12 DEC 2026:` and ending immediately before `KIA SERVICE DEFERRAL AND VERIFIED FOLLOW-UP`. It is a historical single-customer QA fixture and should not be left as an overriding production instruction. It contains static vehicle, date, mileage and sales-date details; none is valid for every campaign recipient.

Also edit the subsequent KIA deferral section to **remove its static due-date, last-service-date and proposed follow-up-date claims**. All spoken customer-specific values MUST come from the current caller's `agent_variables`:
- `vehicle_model` (exact current recipient, e.g. Seltos vs Sonet), `customer_name`, `last_service_date`, `next_service_due_date`, `last_reported_mileage` and optional `customer_followup_target_date`.
- Never substitute a previous Playground fixture for a blank/different current field. A blank field means omit the claim, never guess.
- `dealership_brand=Frontier`, `vehicle_manufacturer=KIA`, `dealership_location=Gurugram Sector 18` for a valid KIA recipient. No MG-only tools for KIA.
- `service_schedule_verified=TRUE` is the dealership's verified schedule flag; not proof of OEM kilometre intervals, warranty coverage, a free service or an available pickup.

**Suggested production-specific instruction to insert at the highest-priority state location:**

> KIA CAMPAIGN DYNAMIC CRM CONTRACT: This is a real outbound campaign, not a single-contact QA example. All customer-specific spoken facts (especially make/model, last service, due date, mileage and customer name) must come ONLY from the current recipient's agent_variables. A Kia Seltos recipient must never be called Sonet. If an input is blank or uncertain, do not guess. Prefer concise Hindi/Hinglish and one short question. Initial greeting should introduce Kajal and ask the name only; avoid lengthy opening pitches. Do not reveal detailed service dates until identity is appropriately confirmed.
>
> If the caller says there is still time, acknowledge without pressure and offer ONE later follow-up question. For an explicit `call me Thursday; pick up Friday` request, use the local IST date, distinguish callback day from pickup day, and read them back separately. Accept a date-only callback; do not invent an hour. Invoke `frontier_record_kia_customer_followup` with the exact agreed date and the caller's actual approving words and require `ok=true,followup_recorded=true,followup_id` before claiming a human service-team follow-up is recorded. Never say Kajal's own next AI call is scheduled by this tool. If it rejects, say the request could not be confirmed in CRM and arrange human review without a guaranteed call promise. Do not repeat date options once the customer has clarified.
>
> A pickup request is NOT an approved pickup, confirmed service booking, confirmed slot or free pickup. The service team must verify availability, full address, optional timing and workshop consent. Say the team can review a requested Friday pickup, **not** 'हम पिकअप arrange कर लेंगे' before verification. If a recorded voice/IVR says 'finish recording, you may hang up' or 'please stay on the line', classify it as nonhuman/automated; do not pitch, request a callback, treat it as agreement or count it as an engaged customer. Preserve existing voice model, VAD and 12s/18s silence nudge settings.
>
> Post-interaction extraction must distinguish a promised action from a verified persisted task. Do not extract a specific pickup/callback hour when none was agreed. Convert weekday names using the call's CURRENT Asia/Kolkata date, not a previous example date, and keep requested callback date separate from requested pickup date. A successful `end_interaction` is not evidence of callback/pickup creation.

Existing `frontier_record_kia_customer_followup` tool stays KIA tenant-bound and requires the original agent key and explicit customer-approved day. It records a HUMAN task; no live automatic AI callback is enabled for KIA.

## 2 — Webhook/CRM code changes in this PR

- For known automated messages and voicemail, classify the call nonhuman; no customer callback or booking can be inferred.
- Parse LAST explicit call/pickup weekday from customer speech with IST day-of-week, not from unverified post-call LLM date. If there is no spoken exact time, store date-only `customer_followup_date` and NULL `preferred_callback_at`, with human staff task, never an automatic AI call.
- Mark requested pickup as a **pending staff review** with no fake appointment booking or pickup confirmation; caller must receive a verified service-team outcome later.
- Agent KIA tool now recognizes a customer whose contact was imported into an approved, snapshotted campaign via the authenticated, uploader-certified, DNC-screened flow even though the customer master remains `consent_status='unverified'`. Explicit negative consent, contact suppression and DNC still reject.
- IST future-date parsing uses locale-independent `formatToParts` rather than relying on `en-CA` display output.

## 3 — Existing production case requiring explicit data-fix approval

One historical `crm_voice_actions` `callback_review` task from the 14 December 2026 campaign already has the wrong preference day. **Do not silently rewrite this live record.** An operator should verify its original transcript/owner and correct the human review preference to **Thursday 17 Dec 2026**, with a separate **Friday 18 Dec 2026 requested pickup**, while keeping status `pending` until staff confirmation. A post-call model note saying "18 December callback" does not supersede the user's final spoken weekday. Do not create a confirmed appointment or notify a customer from this correction alone.

## 4 — Test and release gates

1. Branch CI: typecheck, contract suite, build; verify no accidental service to MG tenants.
2. Draft v109 prompt edit: remove static QA fixture and dates, verify current `vehicle_model` wins; test separately in Playground with synthetic KIA recipients of **different models and due dates**.
3. Spoken regression: `Monday Dec 14` + `call Thursday, pickup Friday` → callback `2026-12-17`, pickup `2026-12-18`, no time invented and no pickup confirmation.
4. Voicemail/hold simulation should be nonhuman; no staff action unless explicitly required.
5. Test KIA callback tool on an authorized synthetic/cohort-certified KIA record; verify actual `crm_callbacks` ID and no automatic AI outbound call.
6. Review any same-call idempotency and signed webhook retry; no duplicate staff tasks.
7. **Explicit separate permissions** before PR merge, production Vercel deployment, any DB data correction, Sarvam v109 draft edits/commit, or any new campaign. Committed v108 active campaign is unaffected by fixes to future code/agent versions.

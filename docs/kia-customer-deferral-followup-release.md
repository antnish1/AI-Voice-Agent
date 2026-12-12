# KIA service-reminder deferral → real CRM follow-up (review only)

## Source & conversation

- The source is the KIA first-round service-reminder Excel. Each row's `Followup Date` is the **earliest approved first-contact date**, not a confirmed service booking or customer-approved callback.
- Map `Followup Date` → optional `customer_followup_target_date` in `YYYY-MM-DD`; keep `Due Date` separately as `next_service_due_date`. The reference QA row has source follow-up date **30 December 2026** and next service due **14 January 2027**. Do not commit its real customer name, VIN or mobile to this public repository.
- The dealership stated `service_schedule_verified=TRUE` for KIA and QA. This is an approved *record-schedule flag*, **not** documentation of exact OEM kilometre thresholds, warranty entitlements or pickup terms. Unverified Kia maintenance numbers must not be spoken as proven.
- The 12 December KIA Playground call was earlier than the Excel first-contact date. For future KIA v108+ cohorts, launch rejects the entire approved cohort if any KIA recipient's future `customer_followup_target_date` is later than the approved campaign start. It does NOT quietly remove an approved recipient.
- When the customer says "अभी टाइम है"/"बाद में", stop pushing service bookings. Politely ask once whether a *later follow-up call* on the source date is acceptable. Respect a new caller-chosen date; do not invent an hour. Respect no-call/DNC.

## New KIA authenticated endpoint

`POST /api/voice/kia-followup` — requires the existing `x-agent-booking-key` shared agent secret. The request accepts:

```json
{
 "customer_name": "<KIA CRM-customer name>",
 "mobile": "<KIA CRM mobile in E.164>",
 "followup_date": "2026-12-30",
 "followup_time": "",
 "reason": "Customer requested another service discussion near the due date",
 "customer_approved": true,
 "customer_approval_statement": "<customer's exact affirmative words>"
}
```

- Server determines KIA dealership **only** from `VOICE_KIA_FOLLOWUP_DEALERSHIP_ID`, never the LLM's request. The selected dealer must be active, named KIA and have the already-confirmed official dealership number. The actor must belong to the same dealer.
- Requires a matching, separately registered and opted-in KIA customer row (no customer record or no documented contact consent → fail closed), no DNC flag and no contact suppression.
- A saved date is future within the next 90 days. Customer-approved time may be blank. No placeholder time is written: `customer_followup_date` is DATE; `preferred_callback_at` remains null until an actual future time is agreed.
- The insert creates a genuine `crm_callbacks` row in the **KIA** tenant, human mode, pending. It appears in Callback Management including the requested *date*, and the staff can progress it. A unique, opaque dealership-scoped request key prevents duplicate inserts from repeated tool calls. A different active customer follow-up date requires staff review instead of creating a duplicate.
- Only after the CRM returns `followup_recorded:true` and `followup_id` may the voice agent acknowledge the staff follow-up request as saved. The API explicitly returns `automated_call_scheduled:false`. **The current limited AI callback dispatcher does not make Kia follow-up calls automatically.** Do not promise "Kajal herself will call" without a separately verified AI schedule.
- This endpoint does not write MG callback, appointment, complaint or customer records; it never launches a phone call.

## Rollout prerequisites and gates

1. Review and explicitly approve the PR and database migration. The new columns are additive and preserve historical callbacks.
2. Separately authorize the correct Vercel deployment (production or preview). Configure `VOICE_KIA_FOLLOWUP_DEALERSHIP_ID` and `VOICE_KIA_FOLLOWUP_ACTOR_ID` for the KIA tenant as protected environment variables. The actor must have a KIA membership. Do not expose credentials in conversation or source.
3. Import and verify a legitimate KIA customer and actual contact authorization; no real KIA customers currently exist in the connected CRM database. The Excel upload by itself is **not** consent proof.
4. After migration + deployment, add and enable the dedicated **`frontier_record_kia_customer_followup`** Sarvam webhook tool to the **v108 draft**, with URL `https://ai.insureit.tech/api/voice/kia-followup`, POST, existing agent auth header and the exact typed fields above. The KIA QA instructions already demand a verified CRM result before claiming success. Do not point existing MG follow-up tool at a Kia customer.
5. For a safe end-to-end test use an authorized **owned/consented QA number** and a matching KIA tenant CRM record, not the original customer's phone. Verify the KIA `crm_callbacks` row and the management table, and assert no outbound call was triggered. Keep v108 draft uncommitted unless separately approved.
6. Production KIA outbound calling and any actual automatic AI callback dispatch need their own approval and consent/retry design; not enabled by this PR.

**Current review state:** Code and migration prepared on a feature branch; production website, database and Sarvam follow-up tool untouched. The separate Sarvam v108 *conversational* prompt and `service_schedule_verified=true` **draft defaults** were updated for the user's immediate Playground conversation QA; these do not persist CRM follow-ups without the released tool.

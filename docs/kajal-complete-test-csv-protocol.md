# Kajal test campaigns: complete, source-grounded CSV protocol

## Mandatory for future voice QA
Use **the same complete recipient CSV mapping and signed CRM launch flow as the real campaign**. Never create a quick Sarvam campaign with a small hand-built subset of customer variables. This avoids stale agent defaults and ensures test-call results and callback requests have CRM audit records.

1. Use the canonical headers from `src/lib/sarvam/recipient-template.ts` (including `customer_phone`, `callback_is_followup` and `callback_context`). For all customer-specific input fields, obtain values from a legitimate customer record or explicitly agreed **synthetic QA fixture**. The demo fixture must be clearly labeled as synthetic. Never pass synthetic service history as if it were actual history of the person answering the test call.
2. Always supply the customer's actual authorized dial number and name; actual manufacturer, dealer and vehicle model (or clearly synthetic test fixture); the **verified dealership contact number** (not the customer's mobile); the service type/category and mileage/threshold where applicable; the service and warranty entitlement verification flags; consent and privacy flags; and exact service-history dates when genuinely sourced.
3. Dates such as `last_service_date`, `next_service_due_date`, `warranty_expiry_date`, and `free_service_expiry_date` **must never be invented**. When unavailable, leave that date value blank AND explicitly set its related verified flag to `FALSE`; the agent must disclose that the date is not verified and may not state one.
4. `service_schedule_verified=TRUE` requires an actual supplied historical or next-due date; `time_due_verified=TRUE` requires the actual next due date. An invalid date, missing source, or mismatch stops launch. Do not set `TRUE` just to get a more detailed conversation.
5. `authorized_contact_for_crm` is server-established only. An ordinary campaign always sets `callback_is_followup=FALSE`; only the guarded callback dispatcher can set it TRUE after a verified earlier customer request. `callback_context` comes from the CRM, not a recipient's free-form CSV instruction.
6. `call_plus_3_date` and `call_plus_7_date` are deterministic dates calculated by the CRM from the approved IST campaign start. They are appointment-option inputs, **never past-service records**.
7. Only launch from the CRM route `/api/sarvam/launch`, which records an immutable input snapshot, verifies current suppressions and signs its Sarvam webhook. Direct `configure_campaign` campaigns without webhook + `voice_campaign_links` + input snapshot are *not end-to-end CRM tests* and must not be used for callback-automation acceptance.
8. For controlled owner QA, use one consented, authorized number, verify no duplicate campaigns, no automatic retries, a recorded signed webhook, and no accidental production booking. Do not claim callback scheduling until the CRM callback row and signed provider result are independently verified.

## What the test call should prove
- If a verified last service date exists, Kajal says that date **exactly**. If missing, she says the service date isn't verified, without borrowing any example from the prompt.
- She only reports service due or warranty/free-service eligibility when the matching verified CRM flags allow it.
- The callback request is extracted after the call, linked to a signed provider attempt, stored at the original-call-relative IST time, and appears in Callback Management.
- She does not promise an unconfirmed future call, quote an invented price, or invent a booking reference.
- The final turn uses one native end_interaction action; inspect actual audio to ensure the closing isn't duplicated by the provider.

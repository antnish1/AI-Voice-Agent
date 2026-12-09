# Vehicle-aware Kajal CRM rollout — 9 December 2026

PR #413 implements the first release candidate. **Do not deploy the API before the migration is applied. Do not commit the Sarvam draft before the API deployment and end-to-end tests.**

## Already staged
- Supabase migration: `20261209114000_voice_vehicle_booking_guard.sql`
- `GET /api/voice/customer-context`: scoped vehicle bookings, legacy same-customer/missing-registration matches, and *already synced* CRM call summaries.
- `POST /api/voice/appointments`: requires vehicle registration, blocks an ambiguous same-customer legacy booking, calls atomic vehicle-aware RPC, supports separately approved *additional* service.
- `POST /api/voice/reschedule`: changes the existing reference only with explicit caller approval.
- Sarvam agent `Conversatio-95f7d6e8-61a2` has new tool definitions and an updated **draft** prompt; latest committed version 85 has not been republished.

## Activation order
1. Inspect migration against Supabase production schema and verify RLS and existing triggers.
2. Verify customer/vehicle matches for legacy records manually; **never blanket-backfill shared QA phones**.
3. Apply migration in a test environment, then execute real SQL integration tests:
   - Confirm same vehicle / same dealership / future active booking cannot be repeated, even with concurrent booking attempts.
   - Confirm two different vehicles with one phone can each book independently.
   - Confirm unlinked legacy same-name/phone booking generates an explicit hold.
   - Confirm a separate additional service requires an explicit customer request.
   - Confirm reschedule retains reference, writes audit row, updates reminder and invalidates stale driver allocation.
   - Confirm staff/direct CRM booking flows remain operational.
   - Confirm failed booking and read endpoints do not leak other dealership records.
4. Apply reviewed migration to production; verify schema and no existing records changed.
5. Merge PR, deploy Vercel production with the exact tested commit.
6. Run authenticated tests against endpoints and verify Sarvam tool response templates, including errors.
7. Run representative Sarvam **draft** QA conversations before committing the agent.
8. Commit Sarvam version only after all booking, reschedule, legacy and failure cases work.

## Must-not-confuse concepts
- Same mobile is *not* same vehicle. Use dealership + normalized vehicle registration and matched customer context.
- Existing legacy booking with null vehicle is **possible**, not proven, until caller clarifies.
- A CRM appointment is booked only after successful RPC; a call summary is never booking proof.
- Unlimited future slot capacity does not allow repeated active appointments for the same vehicle.
- Do not change relaxed conversational identity handling or confident pickup commitment wording.
- Never guarantee driver identity before assignment; existing driver invalidation trigger handles appointment moves.

## Known limitations before release
- Previous Sarvam Playground interactions are not consistently in `voice_call_records`. History returns only existing synchronized CRM summaries and prospect summaries.
- Existing CRM appointments have no registration. Do not attribute them automatically based on shared mobile alone.
- Legacy/manual bookings without vehicle registration cannot be fully guarded by a vehicle-based trigger; migrate staff booking input and data quality before claiming absolute system-wide duplicate prevention.
- Contract tests are source checks, not a substitute for SQL integration and a real Sarvam voice call.

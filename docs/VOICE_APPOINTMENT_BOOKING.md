# Kajal appointment booking: implementation and rollout

- Existing portal: /appointments lists requests. Added Workshop Slot Booking with capacity-controlled exact IST date/time slots, a staff booking action, and a distinct booking reference. Available to Super Admin or Dealership Manager; other dealership users can read appointments.
- The source of truth is public.crm_booking_slots plus crm_appointments, with RLS on slots and a service-role-only atomic frontier_reserve_appointment function. DB function locks the selected capacity slot and returns idempotent successful references. Confirmed pickup also creates crm_pickup_drop in the same database transaction.
- Booking requires an enabled slot with capacity, an exact future date/time, specific customer consent, and a complete pickup and drop address if relevant. Sunday 08:00 pickup is supported when a manager creates a Sunday 08:00 pickup slot; it is not silently assumed to have capacity.
- POST /api/voice/appointments with x-agent-booking-key header and JSON: {customer_name, mobile, appointment_date:"YYYY-MM-DD", appointment_time:"HH:mm", kind:"service"|"pickup", customer_approved:true, pickup_address?,drop_address?,notes?}. A 200 response with {booked:true,booking_reference} is the *only* success. 409 indicates no booking; do not claim a confirmed appointment.
- GET /api/voice/appointments?kind=service|pickup returns non-sensitive available slot times for the next 14 days, requiring the same header.
- Required production environment: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VOICE_BOOKING_AGENT_KEY (strong, private), VOICE_BOOKING_DEALERSHIP_ID, VOICE_BOOKING_ACTOR_ID. Never expose keys to browsers or commit them.
- Never provide the Sarvam tool with a public arbitrary-auth endpoint. Configure static header with the private matching key in Sarvam's tool manager. Test a synthetic reservation on an enabled test slot. Do not enable voice booking until production responds with a verified booking reference and a test can be seen in /appointments.
- Future additions: configurable slot recurrence, manager notifications, cancellations with reservation release, full booking audit trail and CRM SMS confirmations.

Security: voice service-role access is secret-protected, scoped to Frontier MG Noida and an existing authorized membership; no other dealer ID is accepted from the caller. Booking POST uses a deterministic idempotency key for mobile/date/time/kind. No live phone call is triggered by the booking API.

Audit: SQL migration applied to AI VOICE AGENT Supabase project 4 Dec 2026; tested transactional idempotency and slot capacity via rollback-only synthetic data. Production deployment should be verified before enabling agent tool.

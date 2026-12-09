import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
const booking=read("../src/app/api/voice/appointments/route.ts");
const context=read("../src/app/api/voice/customer-context/route.ts");
const reschedule=read("../src/app/api/voice/reschedule/route.ts");
const migration=read("../supabase/migrations/20261209114000_voice_vehicle_booking_guard.sql");

test("customer context is authorized and scopes history to dealership and mobile",()=>{
 assert.match(context,/if\(!allowed\(request\)\)/);
 assert.match(context,/VOICE_BOOKING_DEALERSHIP_ID/);
 assert.match(context,/vehicle_registration/);
 assert.match(context,/possible_legacy_bookings/);
 assert.match(context,/recent_calls/);
 assert.match(context,/\.eq\("dealership_id",dealer\)\.eq\("mobile",phone\)/);
 assert.doesNotMatch(context,/service_role.*NEXT_PUBLIC/);
});
test("voice booking requires vehicle registration and detects old ambiguous bookings",()=>{
 assert.match(booking,/VEHICLE_REGISTRATION_REQUIRED/);
 assert.match(booking,/POSSIBLE_LEGACY_BOOKING/);
 assert.match(booking,/frontvox_reserve_vehicle_appointment/);
 assert.match(booking,/separate_service_approved/);
 assert.match(booking,/separate_service_approval_statement/);
 assert.ok(booking.indexOf("POSSIBLE_LEGACY_BOOKING")<booking.indexOf('admin.rpc("frontvox_reserve_vehicle_appointment"'));
});
test("reschedule requires approval and keeps CRM reference",()=>{
 assert.match(reschedule,/if\(!authorized\(req\)\)/);
 assert.match(reschedule,/RESCHEDULE_APPROVAL_REQUIRED/);
 assert.match(reschedule,/frontvox_reschedule_vehicle_appointment/);
 assert.match(reschedule,/booking_reference:ref/);
 assert.match(reschedule,/UNCHANGED|unchanged:/i);
});
test("database protects against same-vehicle concurrent insertions and records changes",()=>{
 assert.match(migration,/pg_advisory_xact_lock/);
 assert.match(migration,/frontvox_vehicle_duplicate_guard/);
 assert.match(migration,/VEHICLE_ACTIVE_BOOKING_EXISTS/);
 assert.match(migration,/crm_appointment_changes/);
 assert.match(migration,/frontvox_reschedule_vehicle_appointment/);
 assert.match(migration,/grant execute.*service_role/s);
 assert.match(migration,/enable row level security/);
});

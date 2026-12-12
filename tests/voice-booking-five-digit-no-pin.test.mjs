import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const route=readFileSync(new URL("../src/app/api/voice/appointments/route.ts",import.meta.url),"utf8");
const migration=readFileSync(new URL("../db/20261204_five_digit_booking_refs.sql",import.meta.url),"utf8");
const foundation=readFileSync(new URL("../db/20261204_voice_appointment_booking.sql",import.meta.url),"utf8");

test("voice booking requires precise pickup/return addresses but never PIN code",()=>{
 assert.match(route,/assemblePickupAddress\(text\(input\.pickup_premise\),text\(input\.pickup_locality\),text\(input\.pickup_city\)\)/);
 assert.match(route,/assemblePickupAddress\(text\(input\.drop_premise\),text\(input\.drop_locality\),text\(input\.drop_city\)\)/);
 assert.doesNotMatch(route,/pickup_pincode|drop_pincode|postal\(/);
 assert.match(route,/COMPLETE_PICKUP_ADDRESS_REQUIRED/);
 assert.match(route,/drop_same_as_pickup_confirmed/);
 assert.ok(route.indexOf("COMPLETE_PICKUP_ADDRESS_REQUIRED")<route.indexOf('admin.rpc("frontvox_reserve_vehicle_appointment"'));
});
test("five digit booking references allocated atomically by database, without cycling",()=>{
 assert.match(migration,/create sequence if not exists public\.crm_booking_reference_five_digit_seq/);
 assert.match(migration,/minvalue 10000 maxvalue 99999/);
 assert.match(migration,/no cycle/);
 assert.match(migration,/nextval\('public\.crm_booking_reference_five_digit_seq'::regclass\)::text/);
 assert.match(foundation,/crm_appointments_booking_reference_uq/);
 assert.match(migration,/grant execute on function public\.frontier_reserve_appointment/);
 assert.doesNotMatch(migration,/v_reference:='MG-'/);
});
test("only a real successful booking response can produce a reference",()=>{
 assert.match(route,/record\.appointment_status!=="confirmed"/);
 assert.match(route,/booking_reference:record\.booking_reference/);
 assert.match(route,/EXPLICIT_APPROVAL_REQUIRED/);
});

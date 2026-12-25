import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const route=readFileSync("src/app/api/voice/kia-sarvam/book/route.ts","utf8");
const migration=readFileSync("supabase/migrations/20261225184500_kia_booking_registration_optional.sql","utf8");
test("KIA booking does not require registration",()=>{
 assert.doesNotMatch(route,/VEHICLE_REGISTRATION_REQUIRED/);
 assert.match(route,/vehicle=\/\^\[A-Z0-9\]\{5,20\}\$\/.test\(rawVehicle\)\?rawVehicle:null/);
 assert.match(route,/p_vehicle_registration:vehicle/);
 assert.doesNotMatch(route,/\[dealer,mobile,vehicle,when,kind\]/);
});
test("KIA database accepts missing registration and retains consent and idempotency",()=>{
 assert.match(migration,/if v_reg !~ '[^']+' then v_reg:=null; end if;/);
 assert.doesNotMatch(migration,/or v_reg !~ .*\n    or p_slot_at/);
 assert.match(migration,/booking_request_key=p_request_key/);
 assert.match(migration,/CUSTOMER_DO_NOT_CALL/);
 assert.match(migration,/p_mobile/);
});

test("KIA accepts partial pickup address and delegates verification to staff",()=>{
 assert.doesNotMatch(route,/assemblePickupAddress\(|return reject\("PICKUP_ADDRESS_REQUIRED"/);
 assert.match(route,/pickup=address\(/);
 assert.match(route,/human service team|staff verifies pickup details/);
 assert.doesNotMatch(migration,/then raise exception 'PICKUP_ADDRESS_REQUIRED'/);
 assert.match(migration,/Address to be confirmed by service team/);
});

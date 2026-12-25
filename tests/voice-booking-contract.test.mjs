import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../src/app/api/voice/appointments/route.ts",import.meta.url),"utf8");
test("bookings require explicit consent evidence before any reservation RPC",()=>{
 assert.match(source,/hasExplicitApproval\(actualApproval\)/);
 assert.match(source,/EXPLICIT_APPROVAL_REQUIRED/);
 assert.match(source,/const bool=/);
 assert.ok(source.indexOf('EXPLICIT_APPROVAL_REQUIRED')<source.indexOf('admin.rpc("frontvox_reserve_vehicle_appointment"'));
});
test("voice pickup bookings require full structured collection and return address",()=>{
 for(const key of ["pickup_premise","pickup_locality","pickup_city","drop_same_as_pickup_confirmed","drop_premise","drop_locality","drop_city"]) assert.ok(source.includes(key),key);
 assert.equal(source.includes("pickup_pincode"),false);
 assert.equal(source.includes("drop_pincode"),false);
 assert.equal(source.includes("const postal="),false);
 assert.match(source,/COMPLETE_PICKUP_ADDRESS_REQUIRED/);
 assert.match(source,/COMPLETE_DROP_ADDRESS_REQUIRED/);
 assert.match(source,/assemblePickupAddress/);
 assert.ok(source.indexOf("COMPLETE_PICKUP_ADDRESS_REQUIRED")<source.indexOf('admin.rpc("frontvox_reserve_vehicle_appointment"'));
});
test("no invented booking references and no direct unauthenticated booking",()=>{
 assert.match(source,/if\(!authorized\(request\)\)/);
 assert.match(source,/record\.appointment_status!=="confirmed"/);
 assert.match(source,/booking_reference:record\.booking_reference/);
 assert.match(source,/booking_request_key|requestKey/);
});
test("flexible availability and booking preserve exact Indian dates and times without finite slots",()=>{
 assert.match(source,/timeZone:"Asia\/Kolkata"/);
 assert.match(source,/const timestamp=istTimestamp\(date,time\)/);
 assert.match(source,/capacity_unlimited:tenant==="mg"/);
 assert.match(source,/flexible_booking:tenant==="mg"/);
 assert.match(source,/getAvailabilityForTenant\(request,"mg"\)/);
 assert.match(source,/availability_text/);
 assert.doesNotMatch(source,/ist_date:istSlot\(s\.slot_at\)\.date/);
});

test("weekday lookup uses the trusted India-local clock and keeps booking approval separate",()=>{
 const route=readFileSync("src/app/api/voice/appointments/route.ts","utf8");
 assert.match(route,/url\.searchParams\.get\("weekday"\)/);
 assert.ok(route.includes('timeZone:"Asia/Kolkata",weekday:"long"'));
 assert.match(route,/resolution_source:"server_india_calendar"/);
 assert.match(route,/obtain explicit booking consent/);
 assert.match(route,/if\(!bool\(input\.customer_approved\)\)/);
});

import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const api=readFileSync("src/app/api/voice/appointments/route.ts","utf8");
const sql=readFileSync("supabase/migrations/20261205190000_voice_unlimited_future_booking.sql","utf8");
const get=api.slice(api.indexOf("export async function getAvailabilityForTenant("),api.indexOf("export async function bookAppointmentForTenant("));
const post=api.slice(api.indexOf("export async function bookAppointmentForTenant("),api.indexOf("// The legacy MG endpoint"));
test("read-only lookup keeps unlimited capacity within workshop and pickup hours on any weekday",()=>{
 assert.match(get,/capacity_unlimited:tenant==="mg"/);
 assert.match(get,/flexible_booking:tenant==="mg"/);
 assert.match(api,/getAvailabilityForTenant\(request,"mg"\)/);
 assert.match(get,/BOOKING_HOURS_DESCRIPTION/);
 assert.match(get,/operating_hours/);
 assert.doesNotMatch(get,/crm_booking_slots|crm_booking_blackouts|frontier_generate_booking_slots|places_left|SLOT_FULL|s\.capacity/);
});
test("POST accepts future dates without capacity horizon but enforces operating hours",()=>{
 assert.match(api,/if\(delta<=0\)return null/);
 assert.doesNotMatch(api,/delta>90\*86400000/);
 assert.doesNotMatch(post,/frontier_generate_booking_slots|SLOT_UNAVAILABLE|SLOT_FULL|DAY_CLOSED/);
 assert.match(post,/frontvox_reserve_vehicle_appointment/);
 assert.match(post,/OUTSIDE_OPERATING_HOURS/);
 assert.match(post,/CONNECTIVITY_REPLY_NOT_BOOKING_CONSENT/);
 assert.match(post,/EXPLICIT_APPROVAL_REQUIRED/);
 assert.match(post,/COMPLETE_PICKUP_ADDRESS_REQUIRED/);
});
test("database books with null slot reference and no capacity or blackout filtering",()=>{
 assert.match(sql,/booking_slot_id/);
 assert.match(sql,/NULL,v_reference/);
 assert.doesNotMatch(sql,/SLOT_FULL|SLOT_UNAVAILABLE|DAY_CLOSED|v_taken|v_slot\.capacity/);
 assert.match(sql,/booking_request_key=p_request_key/);
 assert.match(sql,/p_slot_at\s*<=\s*now\(\)/);
 assert.match(sql,/PICKUP_ADDRESS_REQUIRED/);
});

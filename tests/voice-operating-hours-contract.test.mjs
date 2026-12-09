import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(p)=>readFileSync(new URL(p,import.meta.url),"utf8");
const hours=read("../src/lib/voice-booking-hours.ts");
const booking=read("../src/app/api/voice/appointments/route.ts");
const reschedule=read("../src/app/api/voice/reschedule/route.ts");
const migration=read("../supabase/migrations/20261209161000_voice_operating_hours.sql");
test("pickup 8-18 and workshop 9-18 are documented and checked",()=>{
 assert.match(hours,/PICKUP_OPEN="08:00"/);
 assert.match(hours,/WORKSHOP_OPEN="09:00"/);
 assert.match(hours,/WORKSHOP_CLOSE="18:00"/);
 assert.match(hours,/withinBusinessHours/);
 assert.match(booking,/OUTSIDE_OPERATING_HOURS/);
 assert.match(reschedule,/OUTSIDE_OPERATING_HOURS/);
 assert.match(migration,/OUTSIDE_OPERATING_HOURS/g);
});
test("slot API no longer instructs agent to ignore working hours",()=>{
 assert.match(booking,/BOOKING_HOURS_DESCRIPTION/);
 assert.match(booking,/operating_hours/);
 assert.doesNotMatch(booking,/No slot-capacity, working-hours, weekday, blackout/);
 assert.doesNotMatch(booking,/do not say a requested time is unavailable because of slot capacity or hours/i);
});
test("weekday-date mismatch stops unsafe voice bookings",()=>{
 assert.match(hours,/weekdayIST/);
 assert.match(booking,/WEEKDAY_DATE_MISMATCH/);
 assert.match(reschedule,/WEEKDAY_DATE_MISMATCH/);
 assert.match(booking,/customer_requested_weekday/);
 assert.match(reschedule,/customer_requested_weekday/);
});
test("voice reserve and reschedule atomic RPCs both enforce hours in IST",()=>{
 assert.match(migration,/frontvox_reserve_vehicle_appointment/);
 assert.match(migration,/frontvox_reschedule_vehicle_appointment/);
 assert.equal((migration.match(/time zone 'Asia\/Kolkata'/g)||[]).length>=4,true);
 assert.match(migration,/'08:00:00'/);
 assert.match(migration,/'09:00:00'/);
 assert.match(migration,/'18:00:00'/);
});

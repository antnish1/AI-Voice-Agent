import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const base="src/app/(portal)/appointments/";
const page=readFileSync(base+"page.tsx","utf8");
const consoleUI=readFileSync(base+"booking-console.tsx","utf8");
const actions=readFileSync(base+"booking-actions.ts","utf8");
test("appointments view uses actual customer records rather than finite slot inventory",()=>{
 assert.match(page,/from\("crm_appointments"\)/);
 assert.doesNotMatch(page,/frontier_generate_booking_slots|crm_booking_slots|crm_booking_blackouts|capacity/);
 assert.match(page,/offset<5000/);
});
test("calendar groups customers at identical appointment dates and times",()=>{
 assert.match(consoleUI,/new Map<string,Appointment\[\]>/);
 assert.match(consoleUI,/for\(const r of dayRecords\)/);
 assert.match(consoleUI,/rows\.length\} appointment/);
 assert.match(consoleUI,/\+ Add another/);
 assert.doesNotMatch(consoleUI,/0\/1 booked|Disabled|No slots|Free places|s\.capacity|slots\.filter/);
});
test("manual appointments use exact future customer date/time, without finite slot selection",()=>{
 assert.match(consoleUI,/name="date"/);
 assert.match(consoleUI,/name="time"/);
 assert.match(consoleUI,/name="customer_approved"/);
 assert.match(consoleUI,/name="pickup_address"/);
 assert.match(consoleUI,/name="drop_address"/);
 assert.doesNotMatch(consoleUI,/slotId|slot_id|Available slot/);
 assert.doesNotMatch(actions,/future slot within 90 days|No remaining capacity/);
 assert.match(actions,/frontier_reserve_appointment/);
});

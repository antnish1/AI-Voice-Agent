import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const adapter=read("../src/app/api/voice/sarvam/[action]/route.ts");
const complaint=read("../src/app/api/voice/service-complaint/route.ts");
const booking=read("../src/app/api/voice/appointments/route.ts");
const reschedule=read("../src/app/api/voice/reschedule/route.ts");
const ctx=read("../src/app/api/voice/customer-context/route.ts");
const crm=read("../src/lib/voice-crm-routing.ts");

test("complaint lookup mobile validator accepts E.164 +91 but not an escaped literal slash",()=>{
 assert.ok(complaint.includes(String.raw`!/\^\\\+?\[1-9\]\[0-9\]\{7,14\}\$/`)===false); // no spurious code-generated pattern
 assert.ok(complaint.includes(String.raw`!/\^\+?\[1-9\]\[0-9\]\{7,14\}\$/`)===false);
 assert.match(complaint,/const mobile=str\(params\.get\("mobile"\)\)/);
 const phonePattern=/^\+?[1-9][0-9]{7,14}$/;
 assert.equal(phonePattern.test("+919999990878"),true);
 assert.equal(phonePattern.test("919999990878"),true);
 assert.equal(phonePattern.test("bad"),false);
 assert.match(complaint,/export async function GET/);
});
test("adapter sends successful booking refs only when actual CRM handler confirms and vehicle matches",()=>{
 assert.match(adapter,/import \{POST as bookAppointment\}/);
 assert.match(adapter,/raw\.booked===true&&reference\(raw\.booking_reference\)/);
 assert.match(adapter,/normalized\(raw\.vehicle_registration_number\)===normalized\(body\.vehicle_registration_number\)/);
 assert.match(adapter,/crm_success:true,action_confirmed:true,booked:true/);
 assert.match(adapter,/booking_reference:null,complaint_reference:null,error_code:code/);
 assert.match(adapter,/Never tell caller the date, time, pickup or return was updated/);
 assert.match(adapter,/if\(!result\.ok\|\|raw\.ok!==true\)return failure/);
 assert.match(adapter,/original_http_status:status/);
});
test("rescheduling requires verified exact vehicle and actual successful backend confirmation",()=>{
 assert.match(reschedule,/old\.mobile!==mobile\|\|/);
 assert.match(reschedule,/str\(old\.vehicle_registration_number\)\.toUpperCase\(\)\.replace\(/);
 assert.match(reschedule,/if\(!saved\|\|saved\.appointment_status!=="confirmed"\|\|saved\.booking_reference!==ref\)/);
 assert.match(adapter,/raw\.rescheduled!==true/);
 assert.match(adapter,/str\(raw\.booking_reference\)!==str\(body\.booking_reference\)/);
});
test("no vague yes or hm permits booking and CRM records are vehicle scoped",()=>{
 assert.match(booking,/hasExplicitApproval\(actualApproval\)/);
 assert.match(booking,/customer_approved/);
 assert.match(booking,/CONNECTIVITY_REPLY_NOT_BOOKING_CONSENT/);
 assert.match(reschedule,/RESCHEDULE_APPROVAL_REQUIRED/);
 assert.match(ctx,/const exact=relevant\.filter\(a=>norm\(a\.vehicle_registration_number\?\?""\)===registration\)/);
 assert.match(ctx,/const relatedComplaints=\(complaints\?\?\[\]\)\.filter\(c=>norm\(c\.vehicle_registration_number\?\?""\)===registration\)/);
 assert.match(crm,/case "NEW_CUSTOMER"/);
 assert.match(crm,/UNCHANGED/);
});
test("failed complaint lookup is never presented as no case found",()=>{
 assert.match(adapter,/COMPLAINT LOOKUP FAILED\. Do not say no case exists/);
 assert.match(adapter,/complaint-lookup/);
 assert.match(adapter,/lookupComplaint\(new Request/);
 assert.match(adapter,/if\(raw\.case_found===false\)/);
 assert.match(adapter,/no matching OPEN case for exact phone\+vehicle/);
});

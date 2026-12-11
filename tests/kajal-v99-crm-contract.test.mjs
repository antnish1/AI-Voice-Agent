import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=(p)=>readFileSync(new URL(p,import.meta.url),"utf8");
const contracts=src("../src/lib/sarvam-crm-response.ts");
const booking=src("../src/app/api/voice/sarvam/book/route.ts");
const reschedule=src("../src/app/api/voice/sarvam/reschedule/route.ts");
const complaint=src("../src/app/api/voice/sarvam/complaint-lookup/route.ts");
const originalBooking=src("../src/app/api/voice/appointments/route.ts");
const originalReschedule=src("../src/app/api/voice/reschedule/route.ts");
const context=src("../src/app/api/voice/customer-context/route.ts");
test("Sarvam adapters delegate to existing authenticated CRM endpoints, not a second database writer",()=>{
 assert.match(booking,/POST as bookAppointment/);
 assert.match(booking,/sarvamCrmResult\(result,"book"\)/);
 assert.match(reschedule,/POST as rescheduleAppointment/);
 assert.match(reschedule,/sarvamCrmResult\(result,"reschedule"\)/);
 assert.match(complaint,/GET as lookupComplaint/);
 assert.match(complaint,/new Request\(u,\{method:"GET",headers:req.headers\}\)/);
 assert.match(complaint,/sarvamCrmResult\(result,"complaint_lookup"\)/);
});
test("No claimed booking on transport success alone or a failed backend confirmation",()=>{
 assert.match(contracts,/original\.ok&&body\.ok===true/);
 assert.match(contracts,/body\.booked===true/);
 assert.match(contracts,/body\.rescheduled===true/);
 assert.match(contracts,/body\.case_found===true/);
 assert.match(contracts,/\bconst actionConfirmed=booked\|\|rescheduled\|\|lookup;/);
 assert.match(contracts,/action_confirmed:actionConfirmed/);
 assert.match(contracts,/CRM FAILED/);
 assert.match(contracts,/error_code:errorCode/);
 assert.match(contracts,/original\.status===401\|\|original\.status===403/);
});
test("Case absence only after validated successful lookup, not on 422/503",()=>{
 assert.match(contracts,/const emptyLookup=action==="complaint_lookup"&&trusted&&body\.case_found===false/);
 assert.match(contracts,/Closed or historical cases may still exist/);
 assert.match(contracts,/complaint_reference:lookup\?ref:null/);
});
test("Original CRM writer still protects clear booking consent, vehicle ownership and time windows",()=>{
 assert.match(originalBooking,/EXPLICIT_APPROVAL_REQUIRED/);
 assert.match(originalBooking,/CUSTOMER_APPROVAL_REQUIRED/);
 assert.match(originalBooking,/VEHICLE_REGISTRATION_REQUIRED/);
 assert.match(originalBooking,/withinBusinessHours/);
 assert.match(originalReschedule,/BOOKING_NOT_FOUND/);
 assert.match(originalReschedule,/old\.mobile!==mobile/);
 assert.match(originalReschedule,/RESCHEDULE_APPROVAL_REQUIRED/);
 assert.match(context,/norm\(a\.vehicle_registration_number\?\?""\)===registration/);
 assert.match(context,/No verified prior vehicle history/);
});

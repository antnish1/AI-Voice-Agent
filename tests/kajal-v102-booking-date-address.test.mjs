import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const src=p=>readFileSync(new URL(p,import.meta.url),"utf8");
const load=async p=>{
 const result=ts.transpileModule(src(p),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
 return import("data:text/javascript;base64,"+Buffer.from(result.outputText).toString("base64"));
};
const {checkCustomerBookingDate}=await load("../src/lib/voice-booking-intent.ts");
const {assemblePickupAddress}=await load("../src/lib/voice-pickup-address.ts");
const now=new Date("2026-12-12T05:00:00.000Z");
test("ambiguous weekend never silently becomes Monday",()=>{
 assert.equal(checkCustomerBookingDate("2026-12-14","इस वीकेंड",now).code,"WEEKEND_DAY_CLARIFICATION_REQUIRED");
 assert.equal(checkCustomerBookingDate("2026-12-14","this weekend",now).valid,false);
 assert.equal(checkCustomerBookingDate("2026-12-14","Sunday 14 December",now).code,"WEEKDAY_DATE_MISMATCH");
 assert.equal(checkCustomerBookingDate("2026-12-14","संडे 14 दिसंबर",now).code,"WEEKDAY_DATE_MISMATCH");
 assert.equal(checkCustomerBookingDate("2026-12-14","हाँ",now).code,"EXACT_DATE_CLARIFICATION_REQUIRED");
});
test("valid explicit calendar dates remain bookable",()=>{
 assert.equal(checkCustomerBookingDate("2026-12-13","Sunday 13 December 2026",now).valid,true);
 assert.equal(checkCustomerBookingDate("2026-12-13","रविवार 13 दिसंबर",now).valid,true);
 assert.equal(checkCustomerBookingDate("2026-12-13","संडे, इसी वीकेंड",now).valid,true);
 assert.equal(checkCustomerBookingDate("2026-12-14","सोमवार 14 दिसंबर",now).valid,true);
 assert.equal(checkCustomerBookingDate("2026-12-15","पंद्रह दिसंबर",now).valid,true);
 assert.equal(checkCustomerBookingDate("2026-12-15","15 दिसंबर",now).valid,true);
 assert.equal(checkCustomerBookingDate("2026-12-15","15 December 2025",now).valid,false);
});
test("verified India-local relative dates can be booked without inventing a calendar date",()=>{
 assert.equal(checkCustomerBookingDate("2026-12-12","आज ही",now).valid,true);
 assert.equal(checkCustomerBookingDate("2026-12-12","today",now).valid,true);
 assert.equal(checkCustomerBookingDate("2026-12-13","कल",now).valid,true);
 assert.equal(checkCustomerBookingDate("2026-12-13","tomorrow",now).valid,true);
 assert.equal(checkCustomerBookingDate("2026-12-14","परसों",now).valid,true);
 assert.equal(checkCustomerBookingDate("2026-12-14","day after tomorrow",now).valid,true);
 assert.equal(checkCustomerBookingDate("2026-12-14","कल",now).code,"RELATIVE_DATE_MISMATCH");
 assert.equal(checkCustomerBookingDate("2026-12-13","आज",now).code,"RELATIVE_DATE_MISMATCH");
 assert.equal(checkCustomerBookingDate("2026-12-14","कल",now).valid,false);
 assert.equal(checkCustomerBookingDate("2026-12-13","कल सोमवार",now).code,"WEEKDAY_DATE_MISMATCH");
 assert.equal(checkCustomerBookingDate("2026-12-13","इस वीकेंड",now).valid,false);
 assert.equal(checkCustomerBookingDate("2026-12-13","हम्म",now).valid,false);
});
test("reschedule accepts explicit go-ahead words while retaining a backend consent gate",()=>{
 const api=src("../src/app/api/voice/reschedule/route.ts");
 assert.match(api,/RESCHEDULE_APPROVAL_REQUIRED/);
 assert.match(api,/\|करो\|चलेगा\|यस\)/);
 assert.match(api,/customer_approved/);
});
test("same validated premise/locality/city stays the same; full premise deduplicated",()=>{
 assert.equal(assemblePickupAddress("House Number 12","Sector 63","Noida"),"House Number 12, Sector 63, Noida");
 assert.equal(assemblePickupAddress("House Number 12, Sector 63, Noida","Sector 63","Noida"),"House Number 12, Sector 63, Noida");
 assert.equal(assemblePickupAddress("Sector 63, Noida","Sector 63","Noida"),null);
 assert.equal(assemblePickupAddress("Sector 63","Sector 63","Noida"),null);
 assert.equal(assemblePickupAddress("House 12 Sector 63 Noida","Sector 63","Noida"),null);
});
test("Sarvam adapters must verify customer phrase and backend computed weekday",()=>{
 for(const route of ["book","reschedule"]){
  const code=src("../src/app/api/voice/sarvam/"+route+"/route.ts");
  assert.match(code,/checkCustomerBookingDate\(date,phrase\)/);
  assert.match(code,/body\.customer_requested_weekday=check\.weekday/);
  assert.match(code,/!check\.valid/);
  assert.match(code,/No CRM write/);
 }
});

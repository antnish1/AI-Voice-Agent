import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const js=ts.transpileModule(readFileSync("src/lib/report-fields.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {reportCallCategory,reportValues}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
test("explicit appointment and pickup evidence produces combined status",()=>{
 for(const code of ["A1","A2","T1","C1",""]){
  const call={status:"answered",output_variables:{management_outcome_code:code,call_disposition:"APPOINTMENT_REQUESTED",pickup_drop_requested:true}};
  assert.equal(reportCallCategory(call),"Appointment & Pickup");
  assert.ok(reportValues([],call,undefined)[15]);
 }
});
test("pickup status and legacy codes recognized",()=>{
 for(const vars of [{pickup_drop_request_status:"REQUEST_INCOMPLETE"},{pickup_required:"true"},{management_outcome_code:"A2"},{call_disposition:"PICKUP_REQUESTED"}])assert.equal(reportCallCategory({status:"answered",output_variables:vars}),"Pickup Requested");
});
test("withdrawal, mere availability and unsuccessful calls do not become pickup requests",()=>{
 assert.equal(reportCallCategory({status:"answered",output_variables:{pickup_drop_requested:true,pickup_drop_request_status:"WITHDRAWN",management_outcome_code:"T1"}}),"Tentative Service Date");
 assert.equal(reportCallCategory({status:"answered",output_variables:{complimentary_pickup_drop_available:true,management_outcome_code:"A1"}}),"Self-visit Confirmed");
 assert.equal(reportCallCategory({status:"busy",output_variables:{pickup_drop_requested:true}}),"busy");
});
test("both KPI filters include combined status",()=>{const source=readFileSync("src/app/(portal)/reports/reports-directory.tsx","utf8");assert.ok(source.includes('["Pickup Requested","Appointment & Pickup"].includes'));assert.ok(source.includes('k==="appointment"?r.callCategory==="Appointment & Pickup"'));});

test("pickup plus explicit appointment request or confirmation is combined; tentative alone stays pickup",()=>{
 for(const extra of [{appointment_requested:true},{appointment_confirmation_status:"APPOINTMENT_REQUESTED"},{appointment_confirmation_status:"CONFIRMED"}])assert.equal(reportCallCategory({status:"answered",output_variables:{pickup_drop_requested:true,...extra}}),"Appointment & Pickup");
 for(const extra of [{management_outcome_code:"T1"},{appointment_requested:true,appointment_confirmation_status:"CANCELLED"}])assert.equal(reportCallCategory({status:"answered",output_variables:{pickup_drop_requested:true,...extra}}),"Pickup Requested");
 assert.equal(reportCallCategory({status:"answered",output_variables:{appointment_requested:true}}),"Appointment Requested");
});

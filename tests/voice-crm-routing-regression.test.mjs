import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
const routeSource=read("../src/lib/voice-crm-routing.ts");
const context=read("../src/app/api/voice/customer-context/route.ts");
const js=ts.transpileModule(routeSource,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {classifyCrmCall,openingPolicy}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
const scenario=(props={})=>({confirmedVehicleBookings:0,verifiedVehicleComplaints:0,
 verifiedVehicleCallbacks:0,verifiedVehiclePreviousCalls:0,unverifiedPhoneBookings:0,...props});
test("a truly new customer keeps the entire first-time flow, without manufactured context",()=>{
 const route=classifyCrmCall(scenario());
 assert.equal(route,"NEW_CUSTOMER");
 assert.match(openingPolicy(route),/UNCHANGED/);
 assert.match(openingPolicy(route),/greeting, service-due explanation, objection handling, consent, pickup process and closing/);
 assert.match(context,/first_time_flow_unchanged:route==="NEW_CUSTOMER"/);
 assert.match(context,/KEEP ORIGINAL FIRST-TIME CUSTOMER CALL FLOW UNCHANGED/);
});
test("confirmed booking takes precedence over ordinary history without duplicate pitch",()=>{
 const r=classifyCrmCall(scenario({confirmedVehicleBookings:1,verifiedVehiclePreviousCalls:4,unverifiedPhoneBookings:3}));
 assert.equal(r,"EXISTING_BOOKING");
 assert.match(openingPolicy(r),/existing reference\/date/);
});
test("unresolved verified complaint wins even when vehicle already has an appointment",()=>{
 const r=classifyCrmCall(scenario({confirmedVehicleBookings:1,verifiedVehicleComplaints:1,verifiedVehicleCallbacks:1}));
 assert.equal(r,"OPEN_COMPLAINT");
 assert.match(openingPolicy(r),/before any new service pitch/);
});
test("previous verified call / callback route only when attached to exact vehicle",()=>{
 assert.equal(classifyCrmCall(scenario({verifiedVehicleCallbacks:1})),"PENDING_CALLBACK");
 assert.equal(classifyCrmCall(scenario({verifiedVehiclePreviousCalls:1})),"RETURNING_CUSTOMER");
 assert.match(context,/norm\(c\.vehicle_registration_number\?\?""\)===registration/);
 assert.match(context,/c\.notes\?\.startsWith\("Complaint "\+ref\+":"/);
 assert.match(context,/verifiedPrevious/);
});
test("unverified same-phone legacy history cannot be attributed as vehicle history",()=>{
 assert.equal(classifyCrmCall(scenario({unverifiedPhoneBookings:2})),"HISTORY_UNVERIFIED");
 assert.match(openingPolicy("HISTORY_UNVERIFIED"),/UNKNOWN vehicle ownership/);
 assert.match(context,/possible_legacy_bookings:possible/);
});
test("backend returns explicit suppression advice without silently mutating campaigns",()=>{
 assert.match(context,/reminder_should_suppress/);
 assert.match(context,/confirmed_vehicle_booking/);
 assert.match(context,/open_vehicle_complaint/);
 assert.doesNotMatch(context,/\.from\("campaign_prospects"\)\.update\(/);
 assert.match(context,/if\(!allowed\(request\)\)/);
 assert.match(context,/\.eq\("dealership_id",dealer\)/);
});

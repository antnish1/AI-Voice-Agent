import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const text=p=>readFileSync(new URL(p,import.meta.url),"utf8");
const compiled=ts.transpileModule(text("../src/lib/voice-crm-routing.ts"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {classifyCrmCall,openingPolicy}=await import("data:text/javascript;base64,"+Buffer.from(compiled).toString("base64"));
const empty={confirmedVehicleBookings:0,verifiedVehicleComplaints:0,verifiedVehicleCallbacks:0,verifiedVehiclePreviousCalls:0,verifiedVehicleCancellations:0,unverifiedPhoneBookings:0};
test("new customers keep protected original first-time service opening",()=>{
 assert.equal(classifyCrmCall(empty),"NEW_CUSTOMER");
 assert.match(openingPolicy("NEW_CUSTOMER"),/UNCHANGED/);
});
test("recently cancelled exact-vehicle booking is never treated as active",()=>{
 const route=classifyCrmCall({...empty,verifiedVehicleCancellations:1});
 assert.equal(route,"RECENT_CANCELLATION");
 assert.match(openingPolicy(route),/CANCELLED/);
 assert.equal(classifyCrmCall({...empty,verifiedVehicleCancellations:1,confirmedVehicleBookings:1}),"EXISTING_BOOKING");
 assert.equal(classifyCrmCall({...empty,verifiedVehicleCancellations:1,verifiedVehicleComplaints:1}),"OPEN_COMPLAINT");
});
test("customer context splits cancelled and active exact-vehicle bookings",()=>{
 const s=text("../src/app/api/voice/customer-context/route.ts");
 assert.match(s,/\.in\("status",\["confirmed","pending","cancelled"\]\)/);
 assert.match(s,/a.status!=="cancelled"/);
 assert.match(s,/a.status==="cancelled"&&norm\(a.vehicle_registration_number\?\?""\)===registration/);
 assert.match(s,/recently_cancelled_bookings:cancelledExact\.map/);
 assert.match(s,/reminder_should_suppress:route==="EXISTING_BOOKING"\|\|route==="OPEN_COMPLAINT"\|\|route==="RECENT_CANCELLATION"/);
});

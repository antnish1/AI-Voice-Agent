import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const dir="src/app/(portal)/appointments/";
const ui=readFileSync(dir+"booking-console.tsx","utf8");
const page=readFileSync(dir+"page.tsx","utf8");
const css=readFileSync(dir+"appointment-ledger.css","utf8");
const helper=readFileSync("src/lib/appointment-table-data.ts","utf8");
const js=ts.transpileModule(helper,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {appointmentVehicleData,reminderLabel,driverLabel}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
test("nine columns show registration above model, reference under customer and no source",()=>{
 const section=ui.slice(ui.indexOf('{tab==="all"&&'),ui.indexOf('{tab==="requests"&&'));
 const labels=["Customer / Reference","Vehicle Details","Appointment Date &amp; Time (IST)","Service Type","Appointment Type","Reminder Status","Driver Status","Booking Status","View"];
 for(const label of labels)assert.ok(section.includes("<th>"+label+"</th>"),label);
 assert.equal((section.match(/<th>/g)||[]).length,9);
 assert.doesNotMatch(section,/Booking Source|<th>Reference<\/th>/);
 assert.match(section,/Ref \{r.booking_reference\?\?"—"\}/);
 assert.match(section,/ab-vehicle-cell"><strong>\{detail\?\.vehicle_number/);
 assert.match(section,/<small>\{detail\?\.vehicle_model/);
 assert.match(css,/position:sticky;left:192px/);
});
test("vehicle fields come from scoped actual campaign data, reminders and driver assignments from appointment IDs",()=>{
 assert.match(page,/\.eq\("dealership_id",dealer\)\.in\("mobile"/);
 assert.match(page,/\.eq\("dealership_id",dealer\)\.in\("registration_number"/);
 assert.match(page,/\.from\("crm_driver_assignments"\)/);
 assert.match(page,/\.select\("id,appointment_id,dealership_id,status,due_at/);
 assert.match(page,/appointmentVehicleData\(a,prospects\)/);
 assert.match(page,/reminderLabel\(remindersByAppointment\.get\(a.id\)/);
 assert.match(page,/driverLabel\(kind,driversByAppointment\.get\(a.id\)/);
});
test("vehicle matching refuses shared-phone ambiguity",()=>{
 const candidates=[
 {mobile:"+919999999999",customer_name:"Riya",registration_number:"UP16AA1234",vehicle_model:"Hector",service_type:"30K-P"},
 {mobile:"9999999999",customer_name:"Riya",registration_number:"UP16BB9876",vehicle_model:"Astor",service_type:"40K-P"},
 ];
 const a={mobile:"9999999999",customer_name:"Riya"};
 assert.deepEqual(appointmentVehicleData(a,candidates),{vehicle_number:"—",vehicle_model:"—",service_type:"—"});
 const exact=appointmentVehicleData({...a,vehicle_registration_number:"UP16AA1234"},candidates);
 assert.deepEqual(exact,{vehicle_number:"UP16AA1234",vehicle_model:"Hector",service_type:"30K-P"});
 const unique=appointmentVehicleData({mobile:"9999999999",customer_name:"Other"},candidates);
 assert.equal(unique.vehicle_number,"—");
});
test("reminder and driver status reflect stored facts only",()=>{
 assert.equal(reminderLabel([]),"—");
 assert.equal(reminderLabel([{status:"scheduled",due_at:"2026-12-05"},{status:"completed",due_at:"2026-12-08"}]),"completed");
 assert.equal(driverLabel("service",[]),"N/A");
 assert.equal(driverLabel("pickup",[]),"Unassigned");
 assert.equal(driverLabel("pickup",[{assignment_status:"cancelled"}]),"Unassigned");
 assert.equal(driverLabel("pickup",[{assignment_status:"assigned"}]),"Assigned");
});

import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const dir="src/app/(portal)/appointments/";
const ui=readFileSync(dir+"booking-console.tsx","utf8");
const page=readFileSync(dir+"page-data.ts","utf8");
const css=readFileSync(dir+"appointment-ledger.css","utf8");
const helper=readFileSync("src/lib/appointment-table-data.ts","utf8");
const js=ts.transpileModule(helper,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {appointmentVehicleData,reminderLabel,driverLabel}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
test("eight columns separate customer and mobile, nine for global users",()=>{
 const section=ui.slice(ui.indexOf('{tab==="all"&&<><div className="ab-table-wrap'),ui.indexOf('{tab==="requests"&&<div className="ab-requests">'));
 const labels=["Customer","Mobile Number","Appointment Date &amp; Time (IST)","Appointment Type","Reminder Status","Driver Status"];
 for(const label of labels)assert.ok(section.includes("<th>"+label+"</th>")||section.includes("<th className=\"ab-"+({"Appointment Date &amp; Time (IST)":"date","Appointment Type":"type","Reminder Status":"reminder","Driver Status":"driver"}[label])+"-column\">"+label+"</th>"),label);
 assert.equal((section.match(/<th(?:\s[^>]*)?>/g)||[]).length,9);
 assert.match(section,/isGlobalView&&<th className="ab-dealership-heading">Dealership<\/th>/);
 assert.match(css,/thead th\.ab-dealership-heading\{\s*top:0!important/);
 assert.doesNotMatch(section,/Booking Source|Booking Status|<th>Reference<\/th>/);
 assert.match(section,/<th>Customer<\/th><th>Mobile Number<\/th><th className="ab-reference-column">Ref\. No\.<\/th><th className="ab-campaign-column">Campaign No\.<\/th>/);
 assert.match(section,/className="ab-mobile-column">\{r.mobile\|\|"—"\}<\/td><td className="ab-reference-column">/);
 assert.doesNotMatch(section,/<small>Ref |Customer \/ Reference/);
 assert.match(css,/\.ab-reference-column\{\s*width:90px;min-width:90px;max-width:90px;text-align:center!important/);
 assert.match(css,/\.ab-appointments-expanded:has\(\.ab-dealership-heading\)\{min-width:1080px\}/);
 for(const name of ["dealership","date","type","reminder","driver"]) {
  assert.ok(section.includes('className="ab-'+name+'-column"'),name);
  assert.match(css,new RegExp('td\\.ab-'+name+'-column\\{min-width:'));
 }
 assert.doesNotMatch(section,/<th>View<\/th>|ab-view-column|ab-view-button/);
 assert.match(section,/className="ab-customer-details-trigger"/);
 assert.match(section,/aria-label=\{"View appointment details for "\+r.customer_name\}/);
 assert.match(section,/onClick=\{\(\)=>showRowDetails\(r\)\}/);
 assert.match(css,/\.ab-customer-details-trigger:focus-visible\{/);
  assert.doesNotMatch(section,/<th>Vehicle Details<\/th>|<th>Service Type<\/th>|ab-vehicle-cell/);
 assert.match(css,/position:sticky;left:0/);
 assert.match(css,/min-width:990px/);
});
test("vehicle fields come from scoped actual campaign data, reminders and driver assignments from appointment IDs",()=>{
 assert.match(page,/if\(!itUser\)query=query\.eq\("dealership_id",dealer\)/);
 assert.match(page,/prospectsByDealer\.get\(a\.dealership_id\)\?\?\[\]/);
 assert.match(page,/\.from\("crm_driver_assignments"\)/);
 assert.match(page,/\.select\("id,appointment_id,dealership_id,status,due_at/);
 assert.match(page,/appointmentVehicleData\(a,prospectsByDealer\.get\(a\.dealership_id\)\?\?\[\]\)/);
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

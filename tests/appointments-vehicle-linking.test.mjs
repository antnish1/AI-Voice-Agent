import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const pageView=readFileSync("src/app/(portal)/appointments/page.tsx","utf8");
const actions=readFileSync("src/app/(portal)/appointments/booking-actions.ts","utf8");
const page=readFileSync("src/app/(portal)/appointments/page-data.ts","utf8");
const ui=readFileSync("src/app/(portal)/appointments/booking-console.tsx","utf8");
const css=readFileSync("src/app/(portal)/appointments/appointment-ledger.css","utf8");
test("vehicle not assumed from phone without explicit registration",()=>{
 const helper=readFileSync("src/lib/appointment-table-data.ts","utf8");
 assert.match(helper,/regs.length===1/);
 assert.match(helper,/normalizedName\(p.customer_name\)===name/);
 assert.match(pageView,/vehicleOptions=\{vehicleOptions\}/);
 assert.match(page,/dealershipVehicles/);
 assert.match(page,/\.eq\("dealership_id",dealer\)\.not\("registration_number"/);
});
test("only dealership-authorized and customer-verified vehicle linking can write",()=>{
 assert.match(actions,/export async function linkAppointmentVehicle/);
 assert.match(actions,/form.get\("vehicle_verified"\)!=="on"/);
 assert.match(actions,/await context\(dealer\)/);
 assert.match(actions,/\.eq\("id",appointmentId\)\.eq\("dealership_id",dealer\)/);
 assert.match(actions,/matches.length!==1/);
 assert.match(actions,/vehicle_registration_number:matches\[0\]\.registration_number/);
 assert.match(actions,/revalidatePath\("\/appointments"\)/);
});
test("details popup has explicit vehicle selection, service type, and permission gating",()=>{
 assert.match(ui,/canManage&&\(!isGlobalView\|\|details\.dealership_id===dealershipId\)&&<form className="ab-vehicle-link-form"/);
 assert.match(ui,/linkAppointmentVehicle\(form\)/);
 assert.match(ui,/name="vehicle_registration_number"/);
 assert.match(ui,/name="vehicle_verified"/);
 assert.match(ui,/appointmentTable\[details.id\]\?\.service_type/);
 assert.match(ui,/vehicleOptions.map/);
});
test("All Appointments hides vehicle and service columns but keeps customer sticky and vehicle details in popup",()=>{
 const table=ui.slice(ui.indexOf('{tab==="all"&&'),ui.indexOf('{tab==="requests"&&'));
 assert.doesNotMatch(table,/<th>Vehicle Details<\/th>|<th>Service Type<\/th>|ab-vehicle-cell/);
 assert.match(css,/position:sticky;left:0/);
 assert.match(css,/position:static;\s*left:auto/);
 assert.match(ui,/appointmentTable\[details.id\]\?\.service_type/);
});

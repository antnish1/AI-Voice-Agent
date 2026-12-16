import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const pageView=readFileSync("src/app/(portal)/driver-assignments/page.tsx","utf8");
const page=readFileSync("src/app/(portal)/driver-assignments/page-data.ts","utf8");
const ui=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
const actions=readFileSync("src/app/(portal)/appointments/booking-actions.ts","utf8");
test("Driver Assignments uses actual, dealership-scoped vehicle data",()=>{
 assert.match(page,/vehicle_registration_number/);
 assert.match(page,/appointmentVehicleData\(booking,prospects\.filter\(p=>p\.dealership_id===booking\.dealership_id\)\)/);
 assert.match(page,/if\(!itUser\)query=query\.eq\("dealership_id",dealer\)/);
 assert.doesNotMatch(pageView,/canLinkVehicle=\{canLinkVehicle\}/);
 assert.doesNotMatch(pageView,/vehicleOptions=\{vehicleOptions\}/);
});
test("Missing vehicle data remains blank; staff can link vehicles in Appointments",()=>{
 assert.doesNotMatch(ui,/bo-link-vehicle-inline/);
 assert.doesNotMatch(ui,/bo-vehicle-backdrop/);
 assert.doesNotMatch(ui,/<th>Vehicle Details<\/th>|bo-pickup-vehicle/);
 assert.match(pageView,/vehicleByAppointment=\{vehicleByAppointment\}/);
 assert.match(actions,/export async function linkAppointmentVehicle/);
});
test("Vehicle Details column is removed while Customer column stays sticky",()=>{
 assert.match(css,/table\.bo-pickup-expanded\{\s*min-width:1370px/);
 assert.match(css,/position:sticky;left:0/);
 assert.match(css,/position:static;\s*left:auto/);
 assert.doesNotMatch(ui,/<th>Vehicle Details<\/th>|bo-pickup-vehicle/);
});

import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const page=readFileSync("src/app/(portal)/driver-assignments/page.tsx","utf8");
const ui=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
const actions=readFileSync("src/app/(portal)/appointments/booking-actions.ts","utf8");
test("Driver Assignments uses actual, dealership-scoped vehicle data",()=>{
 assert.match(page,/vehicle_registration_number/);
 assert.match(page,/appointmentVehicleData\(booking,prospects\)/);
 assert.match(page,/\.eq\("dealership_id",dealer\)\.not\("registration_number","is",null\)/);
 assert.doesNotMatch(page,/canLinkVehicle=\{canLinkVehicle\}/);
 assert.doesNotMatch(page,/vehicleOptions=\{vehicleOptions\}/);
});
test("Missing vehicle data remains blank; staff can link vehicles in Appointments",()=>{
 assert.doesNotMatch(ui,/bo-link-vehicle-inline/);
 assert.doesNotMatch(ui,/bo-vehicle-backdrop/);
 assert.match(ui,/vehicle\.vehicle_number!=="—"/);
 assert.match(ui,/vehicle\.vehicle_model!=="—"/);
 assert.match(actions,/export async function linkAppointmentVehicle/);
});
test("Vehicle Details divider is removed without deleting sticky columns",()=>{
 assert.match(css,/bo-pickup-expanded tr>:is\(th,td\):nth-child\(2\)\{\s*box-shadow:none!important;border-right:0!important/);
 assert.match(css,/position:sticky;left:190px/);
 assert.match(ui,/bo-pickup-vehicle/);
 assert.match(ui,/vehicle\?\.vehicle_number/);
 assert.match(ui,/vehicle\?\.vehicle_model/);
});

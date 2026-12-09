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
 assert.match(page,/canLinkVehicle=\{canLinkVehicle\}/);
 assert.match(page,/vehicleOptions=\{vehicleOptions\}/);
});
test("Staff may explicitly link a vehicle only after confirming customer and registration",()=>{
 assert.match(ui,/canLinkVehicle&&r\.booking/);
 assert.match(ui,/bo-link-vehicle-inline/);
 assert.match(ui,/linkAppointmentVehicle\(form\)/);
 assert.match(ui,/name="vehicle_verified"/);
 assert.match(ui,/name="vehicle_registration_number"/);
 assert.match(ui,/form\.set\("appointment_id",vehicleBooking\.id\)/);
 assert.match(actions,/await context\(dealer\)/);
 assert.match(actions,/matches.length!==1/);
 assert.match(actions,/\.eq\("id",appointmentId\)\.eq\("dealership_id",dealer\)/);
});
test("Vehicle Details divider is removed without deleting sticky columns",()=>{
 assert.match(css,/bo-pickup-expanded tr>:is\(th,td\):nth-child\(2\)\{\s*box-shadow:none!important;border-right:0!important/);
 assert.match(css,/position:sticky;left:190px/);
 assert.match(ui,/bo-pickup-vehicle/);
 assert.match(ui,/vehicle\?\.vehicle_number/);
 assert.match(ui,/vehicle\?\.vehicle_model/);
});

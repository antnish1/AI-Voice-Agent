import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const pageView=readFileSync("src/app/(portal)/driver-assignments/page.tsx","utf8");
const page=readFileSync("src/app/(portal)/driver-assignments/page-data.ts","utf8");
const ui=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
test("Driver assignments load actual saved vehicle registration on assigned historical bookings",()=>{
 assert.match(page,/crm_appointments\(id,dealership_id,customer_name,mobile,appointment_at,booking_reference,pickup_address,vehicle_registration_number\)/);
 assert.match(page,/const allAppointmentRows=new Map<string,PickupOption>\(\)/);
 assert.match(page,/for\(const item of items\)/);
 assert.match(page,/linked.dealership_id!==dealer/);
 assert.match(page,/allAppointmentRows\.set\(linked.id,linked\)/);
 assert.match(page,/const linkedAppointments=\[\.\.\.allAppointmentRows.values\(\)\]/);
 assert.match(page,/loadAppointmentCallVehicles\(supabase,linkedAppointments/);
 assert.match(page,/Object\.fromEntries\(linkedAppointments\.map/);
 assert.match(ui,/vehicle_registration_number:string\|null/);
});
test("Actual plates are preferred; missing plates aren't invented from a shared phone",()=>{
 const helper=readFileSync("src/lib/appointment-table-data.ts","utf8");
 assert.match(helper,/const registration=clean\(appointment.vehicle_registration_number\)/);
 assert.match(helper,/regs.length===1/);
 const verified=readFileSync("src/lib/verified-operation-vehicles.ts","utf8");
 assert.match(verified,/if\(current&&incoming&&current!==incoming\)return existing/);
 assert.doesNotMatch(ui,/<th>Vehicle Details<\/th>/);
 assert.match(pageView,/vehicleByAppointment=\{vehicleByAppointment\}/);
});

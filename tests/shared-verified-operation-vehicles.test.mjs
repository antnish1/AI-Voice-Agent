import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const resolver=readFileSync("src/lib/verified-operation-vehicles.ts","utf8");
const reports=readFileSync("src/app/api/reports/data/route.ts","utf8");
const callbacks=readFileSync("src/app/(portal)/callbacks/page-data.ts","utf8");
const appointments=readFileSync("src/app/(portal)/appointments/page-data.ts","utf8");
const drivers=readFileSync("src/app/(portal)/driver-assignments/page-data.ts","utf8");
test("same hash-verified recipient source powers Reports and operational pages",()=>{
 assert.match(reports,/loadCallRecipientDetails\(supabase,calls\)/);
 assert.match(resolver,/loadCallRecipientDetails\(supabase,calls\)/);
 assert.match(resolver,/callRecipientKey\(call\)/);
 assert.match(callbacks,/resolveVerifiedCallVehicles\(supabase,sourceCalls\)/);
});
test("callbacks require exact call id and same dealership",()=>{
 assert.match(callbacks,/source_call_record_id\?callVehicles\.get\(cb\.source_call_record_id\)/);
 assert.match(callbacks,/dealership_id===cb\.dealership_id/);
 assert.match(callbacks,/registration_number:vehicle\.vehicle_number/);
 assert.match(resolver,/\.from\("customer_import_rows"\)/);
 assert.match(resolver,/\.in\("customer_id",idsList\.slice/);
 assert.match(resolver,/registrations.length===1\?registrations\[0\]:""/);
});
test("appointments use exact booking reference, not phone or customer guess",()=>{
 assert.match(resolver,/varsFor\(call\.output_variables\)\.booking_reference/);
 assert.match(resolver,/\.eq\("dealership_id",dealer\)/);
 assert.match(resolver,/uniqueLinkedVehicle\(/);
 assert.match(resolver,/if\(regs\.size!==1\)return undefined/);
 assert.match(resolver,/if\(rosterReg&&outputReg&&rosterReg!==outputReg\)return ""/);
 assert.match(appointments,/verifiedBookingVehicles=await loadAppointmentCallVehicles/);
 assert.match(appointments,/mergeLinkedAppointmentVehicle\(appointmentVehicleData\(a,prospects\.filter\(p=>p\.dealership_id===a\.dealership_id\)\)/);
});
test("driver assignments shares same booking lookup and explicit registration precedence",()=>{
 assert.match(drivers,/loadAppointmentCallVehicles\(supabase,linkedAppointments/);
 assert.match(drivers,/mergeLinkedAppointmentVehicle\(appointmentVehicleData\(booking,prospects\.filter\(p=>p\.dealership_id===booking\.dealership_id\)\)/);
 assert.match(resolver,/if\(current&&incoming&&current!==incoming\)return existing/);
 assert.match(resolver,/if\(!registration\)continue/);
});

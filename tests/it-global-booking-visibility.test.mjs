import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const appointment=readFileSync("src/app/(portal)/appointments/page-data.ts","utf8");
const appointmentConsole=readFileSync("src/app/(portal)/appointments/booking-console.tsx","utf8");
const driver=readFileSync("src/app/(portal)/driver-assignments/page-data.ts","utf8");
const driverConsole=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
const pickup=readFileSync("src/app/(portal)/pickup-drop/page-data.ts","utf8");
const it=readFileSync("src/lib/it-access.ts","utf8");
const auth=readFileSync("src/lib/auth.ts","utf8");
const voiceRequests=readFileSync("src/app/(portal)/sarvam-request-data.ts","utf8");

test("verified IT global access requires immutable identity, email and super_admin role",()=>{
 assert.match(it,/userId===IT_SUPER_USER_ID/);
 assert.match(it,/email\.toLowerCase\(\)==="it@insureit\.in"/);
 assert.match(it,/role==="super_admin"/);
 assert.match(auth,/if\(isIt&&requested&&!membership\)/);
});
test("appointment reader conditionally limits ordinary users and aggregates IT bookings",()=>{
 assert.match(appointment,/const itUser=isItSuperUser\(/);
 assert.match(appointment,/if\(!itUser\)query=query\.eq\("dealership_id",dealer\)/);
 assert.match(appointment,/if\(!itUser\)reminderQuery=reminderQuery\.eq\("dealership_id",dealer\)/);
 assert.match(appointment,/if\(!itUser\)driversQuery=driversQuery\.eq\("dealership_id",dealer\)/);
 assert.match(appointment,/dealership_id:a\.dealership_id,booking_reference:a\.booking_reference/);
 assert.match(appointment,/prospects\.filter\(p=>p\.dealership_id===a\.dealership_id\)/);
 assert.match(appointmentConsole,/dealershipNames\[r\.dealership_id\]/);
 assert.match(appointmentConsole,/details\.dealership_id===dealershipId/);
});
test("driver reader shows all rows for IT but keeps per-record vehicle evidence tenant-safe",()=>{
 assert.match(driver,/const itUser=isItSuperUser\(/);
 assert.match(driver,/if\(!itUser\)query=query\.eq\("dealership_id",dealer\)/);
 assert.match(driver,/linked\.dealership_id!==item\.dealership_id/);
 assert.match(driver,/dealership_id:a\.dealership_id,booking_reference:a\.booking_reference/);
 assert.match(driver,/prospects\.filter\(p=>p\.dealership_id===booking\.dealership_id\)/);
 assert.match(driverConsole,/const canEditDealer=r\.dealershipId===dealer/);
 assert.match(driverConsole,/selectableBookings=bookings\.filter\(b=>b\.dealership_id===dealer\)/);
});
test("pickup records are global only to IT and retain per-row dealership identity",()=>{
 assert.match(pickup,/const itUser=isItSuperUser\(/);
 assert.match(pickup,/if\(!itUser\)query=query\.eq\("dealership_id",membership\.dealership_id\)/);
 assert.match(pickup,/dealershipNames/);
 assert.match(voiceRequests,/const itUser=isItSuperUser\(/);
 assert.match(voiceRequests,/if\(!itUser\)query=query\.eq\("dealership_id",membership\.dealership_id\)/);
});

import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const pageView=readFileSync("src/app/(portal)/driver-assignments/page.tsx","utf8");
const driver=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
const page=readFileSync("src/app/(portal)/driver-assignments/page-data.ts","utf8");
const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
const queue=driver.slice(driver.indexOf('<section className="bo-redesign-panel" aria-label="Pickup assignment queue">'),driver.indexOf('  {show&&<div className="bo-drawer-backdrop"'));
test("ten pickup queue columns with dedicated reference and dealership",()=>{
 const fields=["Customer Details","Reference No.","Dealership","Pickup Date &amp; Time (IST)","Pickup Address","Driver Details","Departure Time","Customer Call Status","Pickup Status","Action"];
 assert.equal((queue.match(/<th>/g)??[]).length,10);
 fields.forEach(f=>assert.ok(queue.includes("<th>"+f+"</th>"),f));
 assert.match(queue,/colSpan=\{10\}/);
 assert.doesNotMatch(queue,/<th>Vehicle Details<\/th>|bo-pickup-vehicle|vehicle\?\.vehicle_number|vehicle\?\.vehicle_model/);
 assert.match(queue,/r\.assignment\.driver_mobile/);
 assert.match(queue,/r\.assignment\.departure_at/);
 assert.doesNotMatch(queue,/Driver: \{r\.assignment\.driver_name\}/);
});
test("preserves driver operations, distinct call/pickup states and horizontal scrolling",()=>{
 for(const value of ['Assign Driver →','Review Booking','bo-pickup-call-status','bo-redesign-pill'])assert.ok(queue.includes(value),value);
 assert.match(queue,/<DriverStatusAction dealer=\{dealer\} id=\{r\.assignment!\.id\} mobile=\{r\.mobile\}\/>/);
 assert.match(driver,/function DriverStatusAction\(/);
 assert.match(driver,/>Update Status<\/button>/);
 assert.match(driver,/>Call Customer<\/a>/);
 assert.match(driver,/<Actions dealer=\{dealer\} id=\{id\} kind="driver"\/>/);
 assert.match(driver,/function run\(action:"called"\|"cancelled"\)/);
 assert.match(driver,/recordOperationalAction\(f\)/);
 assert.match(css,/table\.bo-pickup-expanded\{\s*min-width:1370px/);
 assert.match(css,/position:static;\s*left:auto/);
 assert.match(css,/position:sticky;left:0/);
 assert.match(driver,/r\.assignment\? r\.assignment\.notice_status/);
});
test("dealer-scoped vehicle lookup reuses conservative appointment matching",()=>{
 assert.match(page,/appointmentVehicleData\(booking,prospects\.filter\(p=>p\.dealership_id===booking\.dealership_id\)\)/);
 assert.match(page,/if\(!itUser\)query=query\.eq\("dealership_id",dealer\)/);
 assert.match(page,/dealership_id:a\.dealership_id/);
 assert.match(page,/vehicle_registration_number/);
 assert.match(pageView,/vehicleByAppointment=\{vehicleByAppointment\}/);
});

test("booking reference is separate from customer mobile and remains searchable",()=>{
 assert.match(queue,/<th>Customer Details<\/th><th>Reference No\.<\/th>/);
 assert.match(queue,/<small>\{r\.mobile\}<\/small><\/div><\/div><\/td>\s*<td className="bo-pickup-reference">\{r\.reference\?\?"—"\}<\/td>/);
 assert.doesNotMatch(queue,/<small>Ref /);
 assert.match(driver,/\[r\.customer,r\.mobile,r\.reference,/);
});

test("dealership is a separate cell and stays searchable",()=>{
 assert.match(queue,/<th>Reference No\.<\/th><th>Dealership<\/th>/);
 assert.match(queue,/<td className="bo-pickup-dealership">\{dealershipNames\[r\.dealershipId\]/);
 assert.doesNotMatch(queue,/<small>\{dealershipNames\[r\.dealershipId\]/);
 assert.match(driver,/r\.reference,dealershipNames\[r\.dealershipId\]/);
});

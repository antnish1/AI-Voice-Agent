import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const pageView=readFileSync("src/app/(portal)/driver-assignments/page.tsx","utf8");
const driver=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
const page=readFileSync("src/app/(portal)/driver-assignments/page-data.ts","utf8");
const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
const queue=driver.slice(driver.indexOf('<section className="bo-redesign-panel" aria-label="Pickup assignment queue">'),driver.indexOf('  {show&&<div className="bo-drawer-backdrop"'));
test("nine pickup queue columns with dedicated reference and dealership",()=>{
 const fields=["Customer Details","Reference No.","Dealership","Pickup Date &amp; Time (IST)","Pickup Address","Driver Details","Departure Time","Customer Call Status","Pickup Status"];
 assert.equal((queue.match(/<th>/g)??[]).length,9);
 fields.forEach(f=>assert.ok(queue.includes("<th>"+f+"</th>"),f));
 assert.match(queue,/colSpan=\{9\}/);
 assert.doesNotMatch(queue,/<th>Vehicle Details<\/th>|bo-pickup-vehicle|vehicle\?\.vehicle_number|vehicle\?\.vehicle_model/);
 assert.match(queue,/r\.assignment\.driver_mobile/);
 assert.match(queue,/r\.assignment\.departure_at/);
 assert.doesNotMatch(queue,/Driver: \{r\.assignment\.driver_name\}/);
});
test("preserves driver operations, distinct call/pickup states and horizontal scrolling",()=>{
 for(const value of ['bo-clickable-driver-row','router.push("/appointments")','bo-pickup-call-status','bo-redesign-pill'])assert.ok(queue.includes(value),value);
 assert.match(queue,/<DriverStatusAction dealer=\{dealer\} id=\{r\.assignment!\.id\} mobile=\{r\.mobile\}\/>/);
 assert.match(queue,/onKeyDown=\{e=>/);
 assert.match(driver,/function DriverStatusAction\(/);
 assert.match(driver,/>Update Status<\/button>/);
 assert.match(driver,/>Call Customer<\/a>/);
 assert.match(driver,/<Actions dealer=\{dealer\} id=\{id\} kind="driver"\/>/);
 assert.match(driver,/function run\(action:"called"\|"cancelled"\)/);
 assert.match(driver,/recordOperationalAction\(f\)/);
 assert.match(css,/@media\(max-width:1279px\)\{[\s\S]*min-width:1370px/);
 assert.match(css,/@media\(min-width:1280px\)\{[\s\S]*min-width:0!important;table-layout:fixed/);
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

test("driver queue pages filtered records while retaining empty state and operations",()=>{
 assert.match(driver,/const DRIVER_PAGE_SIZE=10;/);
 assert.match(driver,/const pages=Math\.max\(1,Math\.ceil\(filteredRows\.length\/DRIVER_PAGE_SIZE\)\)/);
 assert.match(driver,/const currentPage=Math\.min\(page,pages\)/);
 assert.match(driver,/filteredRows\.slice\(pageStart,pageStart\+DRIVER_PAGE_SIZE\)/);
 assert.match(driver,/useEffect\(\(\)=>\{setPage\(1\);\},\[search,filterStatus\]\)/);
 assert.match(queue,/\{pageRows\.map\(r=>/);
 assert.match(queue,/!filteredRows\.length&&<tr className="bo-glossy-empty-row">/);
 assert.match(queue,/bo-glossy-empty-content/);
 assert.match(queue,/Glossy%20Clipboard%20with%20Megaphone%20and%20Checkmark\.png/);
 assert.match(queue,/<Pagination label="Driver assignment pages" page=\{currentPage\} pages=\{pages\} onChange=\{setPage\}\/>/);
 assert.match(queue,/className="bo-driver-pagination"/);
 assert.match(queue,/open\(r\.booking\)/);
 assert.doesNotMatch(queue,/Assign Driver →/);
});
test("driver table fills height and fits desktop without hiding narrow-screen columns",()=>{
 assert.match(css,/\.bo-wrap\.bo-redesign\{\s*display:flex;flex-direction:column;[^}]*min-height:calc\(100dvh - 160px\)/);
 assert.match(css,/\.bo-redesign>\.bo-redesign-panel\{\s*display:flex;flex-direction:column;flex:1 1 auto/);
 assert.match(css,/\.bo-driver-pagination\{[\s\S]*?margin-top:auto/);
 assert.match(css,/@media\(min-width:1280px\)\{[\s\S]*?min-width:0!important;table-layout:fixed/);
 assert.match(css,/@media\(max-width:1279px\)\{[\s\S]*?min-width:1370px/);
 assert.match(css,/\.bo-redesign-table-scroll:has\(\.bo-pickup-expanded\)\{\s*flex:1 1 auto/);
});

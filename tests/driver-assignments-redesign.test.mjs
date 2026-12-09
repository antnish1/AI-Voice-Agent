import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
const driver=source.slice(source.indexOf("export function DriverDashboard"));
test("Driver Assignments uses illustrated customer-style KPIs and one assignment queue",()=>{
 for(const text of ["bo-redesign-hero","bo-redesign-stats","bo-redesign-table","Assignment Queue","Today's Pickups","Total Unassigned","Advance Calls Due"])assert.ok(driver.includes(text),text);
 assert.match(css,/\.bo-redesign-stats\{/);
 assert.match(driver,/assets\/robot-icons\//);
 assert.doesNotMatch(driver,/Driver Coordination/);
});
test("assignment, customer calling and existing safety workflow remain accessible",()=>{
 for(const text of ["assignDriver(f)","recordOperationalAction(f)","kind=\"driver\"","minutes>65","Review Booking","Call Customer","Mark called","Cancel"])assert.ok(source.includes(text),text);
 assert.ok(driver.includes("dateIST(r.pickupAt)"));
});
test("unwanted operational explanation copy is not rendered",()=>{
 for(const text of [
 "Automatically compares confirmed pickup bookings with active driver assignments",
 "Priority is based on pickup time, not driver availability",
 "Driver must contact the customer before departure",
 "Driver assignment and notification are separate from booking confirmation"
 ])assert.ok(!driver.includes(text),text);
});

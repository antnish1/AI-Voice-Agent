import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
const driver=source.slice(source.indexOf("export function DriverDashboard"));
test("Driver Assignments removes summary KPIs and retains the assignment queue",()=>{
 for(const text of ["bo-driver-unified-toolbar","bo-redesign-table","Driver Assignments"])assert.ok(driver.includes(text),text);
 assert.doesNotMatch(driver,/bo-redesign-stats|bo-redesign-stat|Today's Pickups|Today's Unassigned|Total Unassigned|Advance Calls Due/);
 assert.match(driver,/src="\/assets\/robot-icons\/contacts\.png"/);
 assert.doesNotMatch(driver,/Driver Coordination/);
});
test("Driver Assignments heading matches Reports typography and robot dimensions",()=>{
 const reports=readFileSync("src/app/(portal)/reports/reports-illustrated.css","utf8");
 assert.match(reports,/font-size:clamp\(22px,1\.8vw,26px\);line-height:1\.15;letter-spacing:-\.4px/);
 assert.match(css,/font-size:clamp\(22px,1\.8vw,26px\)!important;line-height:1\.15/);
 assert.match(css,/letter-spacing:-\.4px;font-weight:750/);
 assert.match(css,/\.bo-redesign-title\{gap:10px\}/);
 assert.match(css,/width:58px!important;height:58px!important;flex:0 0 58px!important/);
 assert.match(css,/width:46px!important;height:46px!important;flex-basis:46px!important/);
});
test("assignment, customer calling and existing safety workflow remain accessible",()=>{
 for(const text of ["assignDriver(f)","recordOperationalAction(f)","kind=\"driver\"","minutes>65","router.push(\"/appointments\")","Call Customer","Mark called","Cancel"])assert.ok(source.includes(text),text);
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

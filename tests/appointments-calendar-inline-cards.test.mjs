import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/appointments/booking-console.tsx","utf8");
const css=readFileSync("src/app/(portal)/appointments/appointment-ledger.css","utf8");
const calendar=ui.slice(ui.indexOf('{tab==="calendar"&&'),ui.indexOf('{tab==="all"&&<div className="ab-appointments-expanded"'));
const refinement=css.slice(css.indexOf("/* Calendar only: compact month occupies 31%"));
test("calendar uses 31/69 split while preserving full-height calendar and booking panel",()=>{
 assert.match(refinement,/grid-template-columns:minmax\(0,31fr\) minmax\(0,69fr\)/);
 assert.match(refinement,/grid-auto-rows:minmax\(40px,1fr\)/);
 assert.match(refinement,/\.ab-date-number\{font-size:15px\}/);
 assert.match(css,/\.ab\[data-appointment-view="calendar"\] \.ab-illustrated-panel \.ab-calendar-layout\{flex:1 1 auto/);
 assert.match(refinement,/@media\(min-width:851px\) and \(max-width:950px\)/);
});
test("appointment details are horizontal segments with preserved status, reference and navigation",()=>{
 assert.match(calendar,/<span className="ab-customer-info"><strong>\{r\.customer_name\}<\/strong>\{isGlobalView&&<small>/);
 assert.match(calendar,/<\/span><span className="ab-slot-meta"><svg/);
 assert.match(calendar,/<span className="ab-reference">\{r\.booking_reference/);
 assert.match(calendar,/<span className=\{"ab-status ab-"\+r\.status\}/);
 assert.match(calendar,/className="ab-arrow"/);
 assert.match(calendar,/onClick=\{\(\)=>setDetails\(r\)\}/);
 assert.match(refinement,/grid-template-columns:34px minmax\(100px,1fr\) minmax\(175px,1\.4fr\) auto auto 18px/);
 assert.match(refinement,/@media\(min-width:951px\) and \(max-width:1100px\)/);
});
test("booking, calendar selection, counts and actions are preserved",()=>{
 for(const token of ['setDay(d)','setCalendarPicker','+ Add another','+ Book this date','kindOf(r)==="pickup"','r.mobile','r.booking_reference','isGlobalView'])assert.ok(calendar.includes(token),token);
 assert.doesNotMatch(refinement,/display:none/);
});

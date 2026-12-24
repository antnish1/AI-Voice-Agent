import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/appointments/booking-console.tsx","utf8");
const css=readFileSync("src/app/(portal)/appointments/appointment-ledger.css","utf8");
const calendar=ui.slice(ui.indexOf('<aside className="ab-month">'),ui.indexOf('<div className="ab-month-grid">'));
const scoped=css.slice(css.indexOf("/* Only Calendar tab: fill available portal height"));
test("calendar picker offers arrow-free scrollable month/year choices, today and closes outside",()=>{
 for(const label of ["Choose calendar month","Choose calendar year","Choose month","Choose year"])assert.ok(calendar.includes(label));
 assert.doesNotMatch(calendar,/Previous month|Next month|nextMonth/);
 assert.match(calendar,/yearOptions\.map\(y=>/);
 assert.match(calendar,/calendarMonths\.map\(\(name,index\)=>/);
 assert.match(calendar,/setMonth\(today.slice\(0,7\)\);setDay\(today\);setCalendarPicker\(null\)/);
 assert.match(ui,/document.addEventListener\("pointerdown",closeOutside\)/);
 assert.match(ui,/event.key==="Escape"/);
 assert.match(ui,/calendarPickerRef.current\?\.contains\(event.target\)/);
 assert.match(ui,/if\(d.startsWith\(targetMonth\)\)counts.set\(d,/);
 assert.match(ui,/setDay\(\[\.\.\.counts\]\.sort\(/);
 assert.match(ui,/targetMonth\+"-01"/);
 assert.match(scoped,/max-height:215px;overflow-y:auto/);
});
test("calendar fills portal workspace with responsive compact two-panel layout",()=>{
 assert.match(scoped,/\.ab\[data-appointment-view="calendar"\]\{display:flex;flex-direction:column;width:100%!important/);
 assert.match(scoped,/min-height:calc\(100dvh - 220px\)!important/);
 assert.match(scoped,/grid-template-columns:minmax\(0,38fr\) minmax\(0,62fr\)/);
 assert.match(scoped,/gap:8px!important;padding:6px!important/);
 assert.match(scoped,/@media\(max-width:850px\)/);
});

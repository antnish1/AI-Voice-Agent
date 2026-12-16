import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/appointments/booking-console.tsx","utf8");
const css=readFileSync("src/app/(portal)/appointments/appointment-ledger.css","utf8");
test("summary KPI state is removed without disturbing appointment tabs and filters",()=>{
 assert.doesNotMatch(ui,/summaryFilter|selectSummary|className="ab-stats"/);
 for(const token of ['setTab("calendar")','setTab("all")','setTab("requests")','setTab("reminders")','setKind(e.target.value as Kind)','setStatus(e.target.value)','setSearch(e.target.value)'])assert.ok(ui.includes(token),token);
 assert.match(ui,/const matched=useMemo\(\(\)=>real\.filter/);
});
test("all appointment headers remain sticky on both axes with Dealership in global view",()=>{
 assert.match(ui,/isGlobalView&&<th className="ab-dealership-heading">Dealership<\/th>/);
 assert.match(css,/\.ab-appointments-expanded thead th\{\s*position:sticky!important;top:0!important/);
 assert.match(css,/\.ab-appointments-expanded thead th:first-child\{\s*left:0!important;z-index:6/);
 assert.match(css,/thead th\.ab-dealership-heading\{\s*top:0!important/);
 assert.match(css,/overflow-x:auto!important;overflow-y:auto!important/);
});

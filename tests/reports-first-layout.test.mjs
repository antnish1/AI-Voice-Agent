import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const page=read("src/app/(portal)/reports/reports-directory.tsx");
const css=read("src/app/(portal)/reports/reports-first.css");
const shared=read("src/app/kpi-single-row.css");
test("report-first layout starts with analytics collapsed and accessible toggle",()=>{
 assert.match(page,/\[analyticsOpen,setAnalyticsOpen\]=useState\(false\)/);
 assert.match(page,/aria-expanded=\{analyticsOpen\} aria-controls="reports-first-analytics-panel"/);
 assert.match(page,/id="reports-first-analytics-panel" hidden=\{!analyticsOpen\}/);
 assert.match(page,/\{analyticsOpen&&<div className="reports-ref-chart-grid">/);
 assert.ok(page.indexOf('reports-first-analytics-panel')<page.indexOf('<section className="reports-ref-table-card">'));
});
test("report KPIs remain in global one-row strip and table headers stay sticky",()=>{
 assert.match(shared,/\.reports-ref-kpis/);
 assert.match(shared,/flex-wrap:nowrap!important/);
 assert.match(css,/\.reports-ref-table-card>\.tablewrap\{[^}]*overflow:auto!important/);
 assert.match(css,/\.reports-ref-table th\{position:sticky;top:0/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});
test("all five report categories and existing actions remain available",()=>{
 for(const key of ["campaign","agent","customer","detailed","test"])assert.match(page,new RegExp('key:"'+key+'"'));
 for(const value of ["Sync Call Details","Import from Sarvam","<TestCallReports","exportCampaign(c)","openDetail(r)"])assert.ok(page.includes(value));
 assert.match(page,/usePremiumMotion\(\)/);
});

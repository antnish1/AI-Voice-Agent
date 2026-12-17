import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
const read=path=>readFileSync(path,"utf8");
const css=read("src/app/(portal)/reports/reports-first.css");
const skeleton=read("src/components/portal-skeleton.tsx");
const styles=read("src/components/portal-skeleton.css");
test("Reports summary cards use tracked 3D illustrations in icon-label-count order",()=>{
 for(const name of ["total-calls.webp","appointment.webp","callback.webp","pickup-drop.webp"])assert.ok(existsSync("public/reports/"+name));
 assert.match(css,/\.reports-ref-kpis>\.reports-category-card\{[\s\S]*?display:flex!important;flex-direction:row!important/);
 assert.match(css,/\.reports-ref-kpis>\.reports-category-card>div\{[\s\S]*?display:flex!important;flex:1 1 auto!important/);
 assert.match(css,/\.reports-ref-kpis>\.reports-category-card>div>strong\{[\s\S]*?margin-inline-start:auto!important/);
});
test("Reports hide only tab scroller chrome, retain horizontal tab navigation",()=>{
 assert.match(css,/\.reports-ref-toolbar \.reports-ref-tabs\{[\s\S]*?scrollbar-width:none!important/);
 assert.match(css,/\.reports-ref-toolbar \.reports-ref-tabs::-webkit-scrollbar\{/);
 assert.match(css,/display:none!important;width:0!important;height:0!important/);
});
test("Reports first-load skeleton represents collapsed analytics and ten customer rows",()=>{
 const block=skeleton.slice(skeleton.indexOf("function ReportsSkeleton(){"),skeleton.indexOf("export function PortalTableSkeleton"));
 assert.match(block,/ps-report-current-kpis/);
 assert.match(block,/length:4/);
 assert.match(block,/ps-report-current-analytics/);
 assert.match(block,/ps-report-current-toolbar/);
 assert.match(block,/<Rows count=\{10\}\/>/);
 assert.doesNotMatch(block,/ps-reports-charts|ps-report-donut/);
 assert.match(styles,/\.ps-report-current-kpi\{display:flex;flex-direction:row/);
});

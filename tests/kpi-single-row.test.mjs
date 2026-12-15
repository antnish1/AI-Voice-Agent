import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync("src/app/kpi-single-row.css","utf8");
const layout=readFileSync("src/app/layout.tsx","utf8");
test("single-row KPI policy is imported globally",()=>assert.match(layout,/import "\.\/kpi-single-row\.css"/));
test("all known KPI containers share non-wrapping horizontal overflow",()=>{
 const rule=css.slice(0,css.indexOf("}"));
 for(const name of ["ref-kpi-grid","dashboard-separated-kpis","fc-campaign-stats","cp-kpis","agent-stats-grid","customers-stats","calllogs-stats","appointments-metrics","aw-stats","ab-stats","bo-stats","bo-redesign-stats","bo-metrics","crm-cb-kpis","cb-stat-grid","pd-metrics","reports-ref-kpis","reports-ref-operational-stats","it-user-stats","crm-ops-stats","approvals-stats","docs-stats","metric-grid","ref-kpi-joined"])assert.ok(rule.includes("."+name),name);
 assert.match(rule,/flex-wrap:nowrap!important/);
 assert.match(rule,/overflow-x:auto!important/);
 assert.match(rule,/min-width:0!important/);
 assert.match(rule,/max-width:100%!important/);
 assert.match(css,/flex:1 0 var\(--kpi-card-min-width, 174px\)!important/);
});

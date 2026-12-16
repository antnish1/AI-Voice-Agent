import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/campaigns/campaign-progress.tsx","utf8");
const css=readFileSync("src/app/(portal)/campaigns/campaign-progress.css","utf8");
test("campaign KPI visibility excludes zero and unknown counts",()=>{
 const predicate=ui.match(/const visibleKpis=kpis\.filter\(([^\n]+)\);/)[1];
 const select=Function("k","return ("+predicate+")(k)");
 assert.deepEqual([0,null,1,5,-1].map(value=>select({value})),[false,false,true,true,false]);
 assert.match(ui,/visibleKpis\.length>0&&/);
 assert.match(ui,/visibleKpis\.length>5\?" cp-kpis-scroll":" cp-kpis-fit"/);
 assert.match(ui,/visibleKpis\.map\(k=>/);
 assert.match(ui,/filter="\{activeFilter\}"|filter=\{activeFilter\}/);
});
test("only overflowing KPI groups scroll and small groups fit",()=>{
 assert.match(css,/\.cp-kpis\.cp-kpis-fit\{[^}]*grid-template-columns:repeat\(var\(--cp-kpi-count\),minmax\(0,1fr\)\)!important/);
 assert.match(css,/\.cp-kpis\.cp-kpis-scroll\{[^}]*overflow-x:auto!important/);
});
test("one accessible toggle controls both existing analytics cards",()=>{
 assert.match(ui,/\[analyticsExpanded,setAnalyticsExpanded\]=useState\(true\)/);
 assert.match(ui,/aria-expanded=\{analyticsExpanded\} aria-controls="cp-analytics-charts"/);
 assert.match(ui,/analyticsExpanded\?"Hide Analytics":"Show Analytics"/);
 assert.match(ui,/id="cp-analytics-charts"[^\n]*inert=\{!analyticsExpanded\}/);
 assert.match(ui,/<CampaignPerformance daily=\{p.daily\}/);
 assert.match(ui,/Call Outcomes/);
 assert.match(css,/grid-template-rows:0fr/);
 assert.match(css,/grid-template-rows:1fr/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});

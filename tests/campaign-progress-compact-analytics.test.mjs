import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/campaigns/campaign-progress.tsx","utf8");
const css=readFileSync("src/app/(portal)/campaigns/campaign-progress.css","utf8");
test("campaign KPI visibility excludes zero and unknown counts",()=>{
 const predicate=ui.match(/const visibleKpis=kpis\.filter\(([^\n]+)\);/)[1];
 const select=Function("k","return ("+predicate+")(k)");
 assert.deepEqual([0,null,1,5,-1].map(value=>select({value})),[false,false,true,true,false]);
 const threshold=ui.match(/const showKpis=([^;]+);/)[1];
 const shouldShow=Function("visibleKpis","return "+threshold);
 for(let n=0;n<=8;n++)assert.equal(shouldShow(Array(n)),n>5);
 assert.match(ui,/\{showKpis&&<div className="cp-kpis cp-kpis-dynamic cp-kpis-scroll"/);
 assert.match(ui,/const activeFilter=showKpis&&/);
 assert.match(ui,/visibleKpis\.map\(k=>/);
 assert.match(ui,/filter="\{activeFilter\}"|filter=\{activeFilter\}/);
});
test("only groups above the threshold are displayed and scroll",()=>{
 assert.doesNotMatch(ui,/cp-kpis-fit/);
 assert.match(css,/\.cp-kpis\.cp-kpis-scroll\{[^}]*overflow-x:auto!important/);
});
test("one accessible toggle controls both existing analytics cards",()=>{
 assert.match(ui,/\[analyticsExpanded,setAnalyticsExpanded\]=useState\(false\)/);
 assert.match(ui,/aria-expanded=\{analyticsExpanded\} aria-controls="cp-analytics-charts"/);
 assert.match(ui,/analyticsExpanded\?"Hide Analytics":"Show Analytics"/);
 assert.match(ui,/id="cp-analytics-charts"[^\n]*inert=\{!analyticsExpanded\}/);
 assert.match(ui,/<CampaignPerformance daily=\{p.daily\}/);
 assert.match(ui,/Call Outcomes/);
 assert.match(css,/grid-template-rows:0fr/);
 assert.match(css,/grid-template-rows:1fr/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});

test("progress follows the heading and analytics precedes the lifecycle badge",()=>{
 const heading=ui.slice(ui.indexOf('className="cp-heading"'),ui.indexOf('className="cp-meta"'));
 const title=heading.indexOf("Campaign Progress</h1>");
 const ring=heading.indexOf('className="cp-compact-progress"');
 const actions=heading.indexOf('className="cp-header-progress"');
 const toggle=heading.indexOf('className="cp-analytics-toggle"');
 const badge=heading.indexOf('status-pill campaign-status-badge');
 assert.ok(title>=0&&ring>title&&actions>ring&&toggle>actions&&badge>toggle);
 assert.equal((ui.match(/className="cp-analytics-toggle"/g)||[]).length,1);
 assert.match(css,/\.cp-heading-identity\{display:flex;align-items:center/);
 assert.match(css,/\.cp-analytics:not\(\.is-expanded\)\{margin-bottom:-10px/);
});

test("Campaign actions follow records without sticky positioning",()=>{
 const footer=css.match(/\.crm-app \.cp-page > footer\.cp-footer\{([^}]+)\}/)?.[1];
 assert.ok(footer);
 assert.match(footer,/position:static;/);
 assert.doesNotMatch(footer,/bottom:|z-index:|position:(?:sticky|fixed)|safe-area-inset-bottom/);
 assert.match(footer,/border-radius:12px;/);
 const records=ui.indexOf('className="campaign-review cp-uploaded-records"');
 const actions=ui.indexOf('<footer className="crm-panel cp-panel cp-footer">');
 assert.ok(records>=0&&actions>records);
 const markup=ui.slice(actions,ui.indexOf("</footer>",actions));
 for(const token of ["Refresh Status","Back","p.canPause","p.canResume","p.canCancel","p.readOnly","refresh(true)","onClick={goBack}"])assert.ok(markup.includes(token),token);
});

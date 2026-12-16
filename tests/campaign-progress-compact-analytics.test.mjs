import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("src/app/(portal)/campaigns/campaign-progress.tsx","utf8");
const css=readFileSync("src/app/(portal)/campaigns/campaign-progress.css","utf8");
test("campaign KPI visibility excludes zero and unknown counts",()=>{
 const predicate=ui.match(/const visibleKpis=kpis\.filter\(([^\n]+)\);/)[1];
 const select=Function("k","return ("+predicate+")(k)");
 assert.deepEqual([0,null,1,5,-1].map(value=>select({value})),[false,false,true,true,false]);
 assert.match(ui,/const showKpis=visibleKpis\.length>5;/);
 assert.match(ui,/\{showKpis&&<div className="cp-kpis cp-kpis-dynamic cp-kpis-scroll">/);
 const show=Function("visibleKpis","return "+ui.match(/const showKpis=([^;]+);/)[1]);
 for(const n of [0,1,3,5,6,8])assert.equal(show(Array(n)),n>5);
 const active=Function("filter","showKpis","visibleKpis","return "+ui.match(/const activeFilter=([^;]+);/)[1]);
 assert.equal(active("Connected",false,[{filter:"Connected"}]),"All");
 assert.equal(active("Connected",true,[{filter:"Connected"}]),"Connected");
 assert.equal(active("Busy",true,[{filter:"Connected"}]),"All");
 assert.match(ui,/visibleKpis\.map\(k=>/);
 assert.match(ui,/filter="\{activeFilter\}"|filter=\{activeFilter\}/);
});
test("visible KPI groups retain horizontal scrolling",()=>{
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

test("progress is beside title and analytics is immediately before status",()=>{
 const header=ui.slice(ui.indexOf('<div className="cp-heading">'),ui.indexOf('<div className="cp-meta">'));
 const identity=header.indexOf('className="cp-heading-identity"');
 const title=header.indexOf('Campaign Progress</h1>');
 const ring=header.indexOf('className="cp-compact-progress"');
 const actions=header.indexOf('className="cp-header-progress"');
 const toggle=header.indexOf('className="cp-analytics-toggle"');
 const status=header.indexOf('className={"status-pill campaign-status-badge');
 assert.ok(identity>=0&&identity<title&&title<ring&&ring<actions&&actions<toggle&&toggle<status);
 assert.equal(ui.match(/className="cp-analytics-toggle"/g).length,1);
 assert.match(css,/\.cp-analytics\.is-collapsed\{margin-top:-10px\}/);
});

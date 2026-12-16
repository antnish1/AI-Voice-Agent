import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("call log status cards and average duration placement",()=>{const ui=readFileSync("src/app/(portal)/call-logs/call-logs-directory.tsx","utf8");assert.match(ui,/key:"no_answer",label:"No Answer"/);assert.match(ui,/key:"other",label:"Other"/);assert.match(ui,/counts\[card.key\]/);assert.doesNotMatch(ui,/label:"Avg. Call Duration"/);assert.match(ui,/calllogs-distribution-content.*calllogs-average-duration.*Avg. Call Duration/);});

test("six compact status cards replace duplicate records tabs without removing filtering",()=>{
 const ui=readFileSync("src/app/(portal)/call-logs/call-logs-directory.tsx","utf8");
 const css=readFileSync("src/app/(portal)/call-logs/call-logs-redesign.css","utf8");
 const art=readFileSync("scripts/prepare-artwork.mjs","utf8");
 assert.match(ui,/key:"busy",label:"Busy Calls"/);
 assert.match(ui,/const busy=scoped\.filter\(c=>c\.status==="busy"\)\.length/);
 assert.equal((ui.match(/key:"(?:all|answered|failed|busy|no_answer|other)",label:/g)??[]).length,6);
 assert.match(ui,/aria-pressed=\{tab===card.key\}/);
 assert.match(ui,/setTab\(card.key\);setPage\(1\)/);
 assert.doesNotMatch(ui,/className="calllogs-tabs"/);
 assert.match(ui,/<h2 id="calllogs-records-heading">Call Records<\/h2><div className="calllogs-search-controls">/);
 assert.match(css,/grid-template-columns:repeat\(6,minmax\(0,1fr\)\)!important/);
 assert.match(css,/justify-content:flex-start;align-items:center;gap:12px;padding:8px 12px/);
 assert.match(art,/\['busy-calls-phone','#347ac5'/);
});


test("call logs analytics starts collapsed and toggles both existing charts",()=>{
 const ui=readFileSync("src/app/(portal)/call-logs/call-logs-directory.tsx","utf8");
 const css=readFileSync("src/app/(portal)/call-logs/call-logs-redesign.css","utf8");
 assert.match(ui,/\[analyticsExpanded,setAnalyticsExpanded\]=useState\(false\)/);
 assert.match(ui,/aria-expanded=\{analyticsExpanded\} aria-controls="calllogs-analytics-charts"/);
 assert.match(ui,/analyticsExpanded\?"Hide Analytics":"Show Analytics"/);
 assert.match(ui,/onClick=\{\(\)=>setAnalyticsExpanded\(v=>!v\)\}/);
 assert.match(ui,/id="calllogs-analytics-charts"[^\n]*aria-hidden=\{!analyticsExpanded\} inert=\{!analyticsExpanded\}/);
 const toolbarStart=ui.indexOf('<div className="calllogs-table-top"');
 const analyticsStart=ui.indexOf('<section className="calllogs-analytics"');
 const tableStart=ui.indexOf('<section className="calllogs-table-card"');
 assert.ok(toolbarStart>=0&&toolbarStart<analyticsStart&&analyticsStart<tableStart);
 const toolbar=ui.slice(toolbarStart,analyticsStart);
 assert.match(toolbar,/calllogs-search-controls[^]*className="calllogs-analytics-toggle"/);
 assert.equal((ui.match(/className="calllogs-analytics-toggle"/g)??[]).length,1);
 assert.match(css,/\.calllogs-table-top>\.calllogs-analytics-toggle\{[^}]*margin-inline-start:auto/);
 const section=ui.slice(analyticsStart,tableStart);
 assert.match(section,/Call Overview/);
 assert.match(section,/Call Status Distribution/);
 assert.match(section,/Avg\. Call Duration/);
 assert.match(css,/calllogs-analytics-disclosure\{[^}]*grid-template-rows:0fr/);
 assert.match(css,/calllogs-analytics-disclosure\.is-expanded\{[^}]*grid-template-rows:1fr/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)[^]*calllogs-analytics-disclosure/);
});

test("Call Logs heading, six KPI cards, analytics and table share a Reports-style panel",()=>{
 const ui=readFileSync("src/app/(portal)/call-logs/call-logs-directory.tsx","utf8");
 const css=readFileSync("src/app/(portal)/call-logs/call-logs-redesign.css","utf8");
 const panel=ui.indexOf('className="calllogs-records-card calllogs-unified-panel"');
 const heading=ui.indexOf('className="calllogs-ref-heading"',panel);
 const stats=ui.indexOf('className="calllogs-stats"',heading);
 const toolbar=ui.indexOf('className="calllogs-table-top"',stats);
 const table=ui.indexOf('className="calllogs-table-card"',toolbar);
 const footer=ui.indexOf('className="calllogs-table-footer"',table);
 assert.ok(panel>=0&&panel<heading&&heading<stats&&stats<toolbar&&toolbar<table&&table<footer);
 assert.match(css,/\.calllogs-reference>\.calllogs-unified-panel\{[^}]*background:#fff!important/);
 assert.match(css,/\.calllogs-unified-panel \.calllogs-heading-left h1\{font-size:21px!important/);
 assert.match(css,/\.calllogs-unified-panel \.calllogs-ref-heading \.calllogs-heading-left \.calllogs-main-icon\{width:36px!important;height:36px!important/);
});

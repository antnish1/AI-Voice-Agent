import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {test} from "node:test";
const css=readFileSync(new URL("../src/app/(portal)/campaigns/campaigns-reference.css",import.meta.url),"utf8");
const ui=readFileSync(new URL("../src/app/(portal)/campaigns/campaign-list.tsx",import.meta.url),"utf8");
const section=css.slice(css.lastIndexOf("/* Campaigns: remove only the enclosing summary panel."));
test("campaign summary outer container becomes transparent while seven cards remain individual",()=>{
 assert.match(section,/\.fc-campaign-stats\{\s*background:transparent!important;background-image:none!important;/);
 assert.match(section,/border:0!important;border-radius:0!important;box-shadow:none!important;/);
 assert.match(section,/padding:0!important;gap:12px/);
 assert.match(section,/>\.fc-count-card\{\s*background:#fff!important/);
 assert.match(section,/border:1px solid #e1e7ef!important;border-radius:14px!important/);
 assert.match(section,/\[aria-pressed="true"\]/);
 assert.match(section,/border-color:#d71920!important/);
 assert.match(section,/:root\[data-theme="dark"\]/);
});
test("all seven original counters and clickable status filtering remain unchanged",()=>{
 for(const label of ["Total Campaigns","Active","Pending","Hold","Ended","Needs Review","Cancelled"]){assert.ok(ui.includes('label:"'+label+'"'),label)}
 assert.match(ui,/className="fc-campaign-stats"/);
 assert.match(ui,/aria-pressed=\{selected\}/);
 assert.match(ui,/onClick=\{\(\)=>update\(\{status:c.status,view:""\}\)\}/);
});

test("Campaigns header, original KPI cards and ledger share one enclosing panel",()=>{
 const panel=ui.indexOf('<section className="fc-campaign-list fc-unified-campaign-panel"');
 const header=ui.indexOf('<header className="fc-campaign-hero">',panel);
 const kpis=ui.indexOf('className="fc-campaign-stats"',header);
 const filters=ui.indexOf('className="fc-list-toolbar"',kpis);
 const table=ui.indexOf('className="fc-tablewrap"',filters);
 const end=ui.indexOf('</section>',table);
 assert.ok(panel>=0&&panel<header&&header<kpis&&kpis<filters&&filters<table&&table<end);
 assert.match(css,/\.fc-campaign-page>\.fc-unified-campaign-panel\{[^}]*background:#fff!important/);
});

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

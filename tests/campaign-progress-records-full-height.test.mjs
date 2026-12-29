import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const progress=readFileSync("src/app/(portal)/campaigns/campaign-progress.tsx","utf8");
const records=readFileSync("src/app/(portal)/campaigns/campaign-call-records.tsx","utf8");
const css=readFileSync("src/app/(portal)/campaigns/campaign-progress.css","utf8");
const layout=css.slice(css.lastIndexOf("/* Campaign Progress only: close the analytics gap"));

test("Campaign Progress uses compact spacing with no collapsed analytics gap",()=>{
 assert.match(layout,/\.crm-app \.cp-page\{\s*display:flex;\s*flex-direction:column;\s*gap:8px;/);
 assert.match(layout,/\.cp-page>\.cp-analytics:not\(\.is-expanded\)\{\s*display:none;\s*margin:0;/);
 assert.match(progress,/analyticsExpanded\?" is-expanded":""/);
 assert.match(progress,/aria-expanded=\{analyticsExpanded\}/);
});

test("call records fill remaining desktop height and footer remains outside records",()=>{
 assert.match(layout,/@media\(min-width:761px\)/);
 assert.match(layout,/min-height:calc\(100dvh - 145px\)/);
 assert.match(layout,/\.cp-page>\.cp-uploaded-records\{\s*flex:1 1 auto;\s*display:flex;\s*flex-direction:column/);
 assert.match(layout,/\.cp-uploaded-records>\.review-panel\{\s*flex:1 1 auto;\s*display:flex;\s*flex-direction:column/);
 assert.match(layout,/\.review-panel>\.review-table\{\s*flex:1 1 auto;\s*min-height:0;/);
 assert.match(layout,/\.review-panel>\.review-pagination\{\s*flex:0 0 auto;\s*margin-top:auto;/);
 assert.match(layout,/\.cp-page>footer\.cp-footer\{\s*flex:0 0 auto;/);
 assert.ok(progress.indexOf('className="campaign-review cp-uploaded-records"')<progress.indexOf('className="crm-panel cp-panel cp-footer"'));
});

test("call record logic and mobile overflow are unchanged",()=>{
 assert.match(records,/filtered\.slice\(offset,offset\+15\)\.map/);
 assert.match(records,/<Pagination label="Campaign call record pages" page=\{current\} pages=\{pages\} onChange=\{setPage\}\/>/);
 assert.match(records,/className="cp-clickable-call-row" role="button" tabIndex=\{0\}/);
 assert.match(records,/setSelected\(group\)/);
 assert.doesNotMatch(records,/<th>Actions<\/th>/);
 assert.match(records,/className="cp-excel-download-group review-download-records"/);
 assert.match(layout,/@media\(max-width:760px\)/);
 assert.match(layout,/overflow-x:auto/);
});

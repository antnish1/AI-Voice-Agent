import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync("src/app/(portal)/callbacks/callback-redesign.css","utf8");
const ui=readFileSync("src/app/(portal)/workflow-manager.tsx","utf8");
test("Callbacks uses remaining viewport height with compact rows and pagination outside the scrolling region",()=>{
 const section=css.slice(css.lastIndexOf("/* Callbacks: viewport-filling card"));
 assert.match(section,/height:calc\(100dvh - 110px\)/);
 assert.match(section,/\.crm-callback-redesign\{[\s\S]*?flex:1 1 0/);
 assert.match(section,/\.tablewrap\{[\s\S]*?flex:1 1 0[\s\S]*?overflow-x:auto;overflow-y:auto/);
 assert.match(section,/\.crm-ops-table\{[\s\S]*?height:auto;min-height:0/);
 assert.match(section,/position:sticky;top:0/);
 assert.match(section,/\.crm-callback-pagination\{[\s\S]*?flex:0 0 auto/);
 assert.match(ui,/<\/tbody><\/table><\/div>\s*\{kind==="callbacks"&&<footer className="crm-callback-pagination"/);
});
test("Callbacks alone paginates the filtered list by ten, resets and clamps page",()=>{
 assert.match(ui,/const CALLBACK_PAGE_SIZE=10/);
 assert.match(ui,/Math\.ceil\(filtered\.length\/CALLBACK_PAGE_SIZE\)/);
 assert.match(ui,/Math\.min\(callbackPage,callbackPages\)/);
 assert.match(ui,/kind==="callbacks"\?filtered\.slice\(callbackOffset,callbackOffset\+CALLBACK_PAGE_SIZE\):filtered/);
 assert.match(ui,/visibleRecords\.map/);
 assert.match(ui,/setQuery\(e\.target\.value\);if\(kind==="callbacks"\)changeCallbackPage\(1\)/);
 assert.match(ui,/setFilter\(e\.target\.value\);if\(kind==="callbacks"\)changeCallbackPage\(1\)/);
 assert.match(ui,/<Pagination page=\{currentCallbackPage\} pages=\{callbackPages\}/);
 assert.match(ui,/filtered\.length\?callbackOffset\+1:0/);
});
test("Mobile callback table retains horizontal and vertical scrolling",()=>{
 const section=css.slice(css.lastIndexOf("@media(max-width:760px)"));
 assert.match(section,/min-height:260px/);
 assert.match(section,/overflow-x:auto;overflow-y:auto/);
});

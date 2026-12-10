import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync("src/app/(portal)/callbacks/callback-redesign.css","utf8");
const ui=readFileSync("src/app/(portal)/workflow-manager.tsx","utf8");
test("Callbacks table expands into available vertical space instead of leaving unused blank panel",()=>{
 const section=css.slice(css.lastIndexOf("/* Callbacks: use the available vertical table area"));
 assert.match(section,/\.crm-callback-redesign \.tablewrap\{\s*height:clamp\(390px,calc\(100dvh - 350px\),1300px\)/);
 assert.match(section,/\.crm-callback-redesign \.crm-ops-table\{\s*height:100%;\s*min-height:100%/);
 assert.match(section,/tbody tr\{\s*height:auto/);
 assert.match(section,/overflow|vertical-align:middle/);
 assert.match(css,/\.crm-ops-table\{\s*display:table/);
 assert.match(ui,/className="tablewrap"><table className="crm-ops-table"/);
});
test("Mobile callback table fills available space and keeps its horizontal scroll behavior",()=>{
 assert.match(css,/\.crm-callback-redesign \.tablewrap\{[\s\S]*?overflow-x:auto/);
 const section=css.slice(css.lastIndexOf("/* Callbacks: use the available vertical table area"));
 assert.match(section,/@media\(max-width:760px\)/);
 assert.match(section,/height:clamp\(300px,calc\(100dvh - 320px\),900px\)/);
});

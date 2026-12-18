import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
const css=readFileSync("src/app/(portal)/reports/reports-first.css","utf8");
const ui=readFileSync("src/app/(portal)/reports/reports-directory.tsx","utf8");
const section=css.slice(css.indexOf("/* Reports icon repair:"));
test("Reports all four KPI icon sources and heading reference tracked public assets",()=>{
 for(const filename of ["reports-icon.webp","total-calls.webp","appointment.webp","callback.webp","pickup-drop.webp"]){
  assert.ok(existsSync("public/reports/"+filename),"Missing icon asset: "+filename);
  assert.ok(section.includes('/reports/'+filename),"Missing Reports CSS asset: "+filename);
 }
 assert.doesNotMatch(section,/url\("\/assets\/reports-crisp\//);
});
test("Reports KPI cards are removed without removing report categories",()=>{
 assert.doesNotMatch(ui,/className="reports-ref-kpis"/);
 for(const name of ["all","appointment","callback","pickup"])assert.ok(ui.includes(name),name);
 assert.match(section,/visibility:visible!important;opacity:1!important/);
 assert.match(section,/background-size:contain!important;background-position:center!important;background-repeat:no-repeat!important/);
 assert.match(section,/mask-image:none!important;-webkit-mask-image:none!important/);
 assert.match(css,/\.reports-ref-kpis>\.reports-category-card>\.reports-ref-kpi-icon\{display:grid!important/);
});

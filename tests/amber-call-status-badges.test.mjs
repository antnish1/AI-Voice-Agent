import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const palette=readFileSync("src/lib/call-status-badge.ts","utf8");
const report=readFileSync("src/lib/report-fields.ts","utf8");
test("shared call status grey Other and unknown fallback use amber gold without changing named statuses",()=>{
 assert.match(palette,/other:"#C88719"/);
 assert.match(palette,/return badgeColors\[status\]\?\?badgeColors\.other/);
 for(const pair of ['answered:"#087A54"','failed:"#C72C41"','busy:"#195BB7"','no_answer:"#7840B7"','cancelled:"#785765"'])assert.ok(palette.includes(pair));
});
test("reports answered categories without a specific classification use amber, preserving other categories",()=>{
 assert.match(report,/export function reportCategoryColor/);
 assert.match(report,/return "#C88719";/);
 for(const color of ["#087b55","#315ca8","#b33a3a"])assert.ok(report.includes(color));
});

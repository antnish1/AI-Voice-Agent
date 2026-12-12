import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("dashboard shows five recent campaigns and twelve latest combined activity entries",()=>{const source=readFileSync("src/app/(portal)/dashboard/page-data.ts","utf8");assert.match(source,/const recent=activityCampaigns.slice\(0,5\)/);assert.match(source,/const activity=\[\.\.\.activityCampaigns.map/);assert.match(source,/\.sort\(\(a,b\)=>Date.parse\(b.at\)-Date.parse\(a.at\)\)\.slice\(0,12\)/);assert.ok(source.split(".limit(12)").length>=3);});

import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("campaign performance defaults to all time and retains explicit chart filters",()=>{const source=readFileSync("src/app/(portal)/dashboard/page-data.ts","utf8");assert.ok(source.includes('const chartPeriod=["all","today","mtd","custom"].includes(params.chartPeriod??"")?params.chartPeriod!:"all";'));assert.match(source,/const chartFrom=from&&from>ownFrom\?from:ownFrom/);});

import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("campaign report uses stored counts and execution state",()=>{const ui=readFileSync("src/app/(portal)/reports/reports-directory.tsx","utf8");const page=readFileSync("src/app/api/reports/data/route.ts","utf8");assert.doesNotMatch(ui,/<td>Not (?:connected|imported)<\/td>/);assert.match(ui,/summary\.sync/);assert.match(ui,/summary\.connected/);assert.match(page,/campaign_recipient_batches/);assert.match(page,/voice_campaign_launches/);assert.match(page,/campaign\.totalCalls=actual.length/);});

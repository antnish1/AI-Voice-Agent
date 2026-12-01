import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("call log status cards and average duration placement",()=>{const ui=readFileSync("src/app/(portal)/call-logs/call-logs-directory.tsx","utf8");assert.match(ui,/key:"no_answer",label:"No Answer"/);assert.match(ui,/key:"other",label:"Other"/);assert.match(ui,/counts\[card.key\]/);assert.doesNotMatch(ui,/label:"Avg. Call Duration"/);assert.match(ui,/calllogs-distribution-content.*calllogs-average-duration.*Avg. Call Duration/);});

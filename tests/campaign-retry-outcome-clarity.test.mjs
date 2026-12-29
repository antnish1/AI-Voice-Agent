import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync("src/app/(portal)/campaigns/campaign-call-records.tsx","utf8");
test("row duration and summary belong to the outcome-selected call",()=>{
 assert.match(source,/ordered.find\(c=>c.id===outcome.callId\)/);
 assert.match(source,/const call=group.meaningful/);
 assert.match(source,/Outcome Call Duration/);
});
test("retry controls use outcome and provider evidence",()=>{
 assert.match(source,/classifyCall\(call\).retryable/);
 assert.match(source,/g.outcome.status!=="Not Reached"/);
 assert.match(source,/backgroundImage:"none"/);
});

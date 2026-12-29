import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const tsx=readFileSync("src/app/(portal)/campaigns/campaign-call-records.tsx","utf8");
const css=readFileSync("src/app/(portal)/campaigns/campaign-progress.css","utf8");
test("campaign call records use two separate date/time lines while preserving IST and original fallback",()=>{
 assert.match(tsx,/return \{date:"—",time:""\}/);
 assert.match(tsx,/date:d\.toLocaleDateString\("en-IN",\{timeZone:"Asia\/Kolkata"/);
 assert.match(tsx,/time:source==="started"\|\|source==="attempted"\?d\.toLocaleTimeString\("en-IN",\{timeZone:"Asia\/Kolkata"/);
 assert.match(tsx,/if\(source==="synced"\|\|/);
 assert.match(tsx,/End date; start unknown/);
 assert.match(tsx,/<strong>\{date\}<\/strong>\{time&&<small>\{time\}<\/small>\}/);
 assert.match(css,/\.cp-call-record-date\{[^}]*flex-direction:column/);
});

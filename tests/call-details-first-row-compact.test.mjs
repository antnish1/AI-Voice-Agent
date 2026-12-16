import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync("src/app/(portal)/call-logs/call-logs-directory.tsx","utf8");
const from=source.indexOf('<div className="ccm-identity">');
const to=source.indexOf('<dl className="ccm-metrics">',from);
const firstRow=source.slice(from,to);
test("Call Details first identity row displays customer, phone and registration without secondary captions",()=>{
 assert.ok(from>=0&&to>from);
 assert.match(firstRow,/className="ccm-person"/);
 assert.match(firstRow,/transcriptOpen.customer_name/);
 assert.match(firstRow,/transcriptOpen.dialed_number/);
 assert.match(firstRow,/transcriptOpen.registration_number/);
 assert.doesNotMatch(firstRow,/<small>|transcriptOpen.vehicle_model/);
});
test("Call Details retains status, summary, next action, transcript and technical information",()=>{
 for(const section of ['className="ccm-metrics"','className="ccm-summary"','className="ccm-action"','className="ccm-transcript"','className="ccm-report-fields"'])assert.ok(source.includes(section),section);
 assert.match(source,/calllogs-expanded-table/);
 assert.match(source,/transcriptOpen.service_type/);
 assert.match(source,/transcriptOpen.disposition/);
});

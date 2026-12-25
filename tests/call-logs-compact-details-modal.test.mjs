import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source=readFileSync("src/app/(portal)/call-logs/call-logs-directory.tsx","utf8");
const css=readFileSync("src/app/(portal)/call-logs/call-details-dialog.css","utf8");
const dialog=source.slice(source.indexOf('{transcriptOpen&&<dialog'),source.indexOf('  </dialog>}',source.indexOf('{transcriptOpen&&<dialog'))+12);
const compact=css.slice(css.indexOf("/* Call Logs details only: compact vertical rhythm"));

test("Call Logs modal has no top-right close cross but preserves all three close methods",()=>{
 assert.ok(dialog.includes('className="campaign-call-modal calllogs-compact-modal"'));
 assert.doesNotMatch(dialog,/<button[^>]+className="ccm-close"/);
 assert.match(dialog,/<h2 id="call-details-heading">Call Details<\/h2>/);
 assert.match(dialog,/<button type="button" className="btn-outline" onClick=\{closeDetails\}>Close<\/button>/);
 assert.match(dialog,/onCancel=\{e=>\{e\.preventDefault\(\);closeDetails\(\);\}\}/);
 assert.match(dialog,/onClick=\{e=>\{if\(e\.target===e\.currentTarget\)/);
});

test("Compact spacing and identity separators are isolated to Call Logs",()=>{
 assert.match(compact,/dialog\.campaign-call-modal\.calllogs-compact-modal \.ccm-content\{\s*padding:10px 14px;\s*gap:6px;/);
 assert.match(compact,/\.ccm-identity>div\+div\{\s*border-left:1px solid var\(--ccm-border,#e2e7ef\);/);
 assert.match(compact,/\.ccm-identity \.ccm-vehicle\{\s*border-radius:0;\s*background:transparent;/);
 assert.match(compact,/\.ccm-metrics>div\{\s*min-height:57px;/);
 assert.match(compact,/\.ccm-footer\{padding:6px 12px\}/);
 assert.match(compact,/@media\(max-width:680px\)/);
 assert.match(compact,/@media\(max-width:420px\)/);
 assert.doesNotMatch(compact,/\.campaign-call-modal:not\(/);
});

test("Call details keep identity, metrics, summary, transcript, and technical details",()=>{
 for(const section of ['className="ccm-identity"','className="ccm-metrics"','className="ccm-summary"','className="ccm-action"','className="ccm-transcript"','className="ccm-report-fields"'])assert.ok(dialog.includes(section),section);
 assert.doesNotMatch(dialog,/ccm-recording|CallRecordingPlayer/);
 for(const field of ["transcriptOpen.customer_name","transcriptOpen.dialed_number","transcriptOpen.registration_number","transcriptOpen.started_at","transcriptOpen.service_type","transcriptOpen.duration_seconds","transcriptOpen.call_summary","transcriptOpen.next_action","transcriptOpen.sarvam_attempt_id"])assert.ok(dialog.includes(field),field);
});

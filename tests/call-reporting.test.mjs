import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const source=readFileSync("src/lib/call-reporting.ts","utf8");
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {hasTerminalCallOutcome,callReportingDate}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
test("unsuccessful terminal outcomes count without fabricated end times",()=>{
 for(const status of ["answered","busy","no_answer","failed","cancelled","not_answered","canceled"])assert.equal(hasTerminalCallOutcome({status}),true);
 for(const status of ["pending","in_progress","other",""])assert.equal(hasTerminalCallOutcome({status}),false);
 assert.equal(hasTerminalCallOutcome({status:"other",ended_at:"2026-12-01T09:15:00Z"}),true);
});
test("reporting date prefers provider timestamps and labels sync fallback",()=>{
 const started_at="2026-12-01T09:14:00Z",ended_at="2026-12-01T09:15:00Z",last_synced_at="2026-12-01T09:16:00Z";
 assert.equal(callReportingDate({started_at,ended_at,last_synced_at}).source,"started");
 assert.equal(callReportingDate({ended_at,last_synced_at}).source,"ended");
 assert.deepEqual(callReportingDate({last_synced_at}),{date:"2026-12-01T09:16:00.000Z",source:"synced"});
 assert.deepEqual(callReportingDate({}),{date:null,source:null});
});
test("both campaign progress paths use terminal outcome predicate",()=>{
 for(const path of ["src/app/(portal)/campaigns/page-data.ts","src/app/(portal)/campaigns/[id]/progress/page-data.ts"])assert.match(readFileSync(path,"utf8"),/hasTerminalCallOutcome\(/);
});

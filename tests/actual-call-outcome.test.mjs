import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const source=readFileSync("src/lib/report-fields.ts","utf8");
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {reportCallCategory}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
const call=(summary,extra={})=>({status:"answered",output_variables:{call_summary:summary,...extra}});
test("explicit service refusal differs from appointment deferral",()=>{
 assert.equal(reportCallCategory(call("The customer explicitly stated that he does not want to get the service done.")),"Service Declined");
 assert.equal(reportCallCategory(call("The customer declined to schedule a date at this time and stated they would inform the center.")),"Appointment Deferred");
});
test("preserves structured outcomes and transport statuses",()=>{
 assert.equal(reportCallCategory(call("",{management_outcome_code:"C1"})),"CRM Callback Agreed");
 assert.equal(reportCallCategory({status:"busy"}),"busy");
 assert.equal(reportCallCategory(call("",{call_disposition:"SERVICE_ALREADY_DONE"})),"Service Already Done");
});
test("uses customer speech but not agent offers; uncertain records require review",()=>{
 assert.equal(reportCallCategory({status:"answered",transcript:[{role:"user",en_text:"I don't want to get the service done."}]}),"Service Declined");
 assert.equal(reportCallCategory({status:"answered",transcript:[{role:"agent",en_text:"Would you like to book an appointment?"}]}),"Review Required");
 assert.equal(reportCallCategory(call("",{call_disposition:"OUTCOME_UNCLASSIFIED"})),"Review Required");
 assert.equal(reportCallCategory(call("")),"Review Required");
});
test("report UI has no obsolete fallback",()=>{
 assert.doesNotMatch(readFileSync("src/app/(portal)/reports/reports-directory.tsx","utf8"),/Outcome Unclassified/i);
});

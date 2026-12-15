import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const source=readFileSync(new URL("../src/lib/report-fields.ts",import.meta.url),"utf8");
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {reportCallbackValue,reportValues,matchesReportCallback}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
const call=(status="answered",output_variables={})=>({id:"call-a",status,output_variables});
const linked={source:"verified_call_result",source_call_record_id:"call-a",status:"pending",preferred_callback_at:"2026-12-16T10:00:00+05:30"};
test("blank and unsuccessful calls never appear as callbacks",()=>{
 for(const c of [undefined,call(""),call("busy"),call("no_answer"),call("failed")]){
  assert.equal(reportCallbackValue(c,linked),"");
  assert.equal(reportValues([],c,undefined,{callback:linked})[8],"");
 }
});
test("genuine answered callbacks retain agreed times or request status",()=>{
 assert.equal(reportCallbackValue(call("answered",{management_outcome_code:"C1"})),"Requested");
 assert.equal(reportCallbackValue(call("answered",{callback_required:true,callback_preferred_datetime:"tomorrow"})),"tomorrow");
 assert.equal(reportCallbackValue(call(),linked),linked.preferred_callback_at);
});
test("unrelated, manual, or cancelled callback rows cannot leak onto a call",()=>{
 for(const row of [{...linked,source_call_record_id:"call-b"},{...linked,source:"manual"},{...linked,status:"cancelled"}])assert.equal(reportCallbackValue(call(),row),"");
});
test("declined or opted-out calls are not callbacks",()=>{
 assert.equal(reportCallbackValue(call("answered",{management_outcome_code:"N1",callback_required:true}),linked),"");
 assert.equal(reportCallbackValue(call("answered",{do_not_call:true,callback_required:true}),linked),"");
 assert.equal(reportCallbackValue(call("answered",{call_disposition:"SERVICE_DECLINED",callback_required:true}),linked),"");
});
test("callback KPI and table require a real answered call and a valid callback value",()=>{
 const row=(callId,status,callback)=>{const values=[];values[5]=status;values[8]=callback;return {id:"row",callId,values,date:""};};
 assert.equal(matchesReportCallback(row(undefined,"","tomorrow")),false);
 assert.equal(matchesReportCallback(row("call-a","busy","tomorrow")),false);
 assert.equal(matchesReportCallback(row("call-a","answered","—")),false);
 assert.equal(matchesReportCallback(row("call-a","answered","Requested")),true);
 const dir=readFileSync(new URL("../src/app/(portal)/reports/reports-directory.tsx",import.meta.url),"utf8");
 assert.ok(dir.includes("matchesReportCallback(r)"));
 assert.ok(dir.includes("periodScoped.filter(r=>matchesCategory(r,x.key))"));
 assert.ok(dir.includes("campaignScoped.filter(r=>matchesCategory(r,category)"));
});

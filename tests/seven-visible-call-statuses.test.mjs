import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
const source=stripTypeScriptTypes(readFileSync("src/lib/campaign-call-outcome.ts","utf8"));
const {VISIBLE_CALL_STATUSES,visibleCallStatus,visibleStatusColor}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
test("seven requested statuses have seven distinct colours",()=>{
 assert.deepEqual([...VISIBLE_CALL_STATUSES],["Busy","No Answer","Not Connected","Voicemail","No Decision","Follow Up","Appointment"]);
 assert.equal(new Set(VISIBLE_CALL_STATUSES.map(visibleStatusColor)).size,7);
});
test("visible statuses distinguish transport outcomes and verified customer outcomes",()=>{
 for(const [status,reason,human,expected] of [
 ["Booked","CRM appointment verified",true,"Appointment"],
 ["Action Required","Callback recorded in CRM",true,"Follow Up"],
 ["Service Planned","Date unconfirmed",true,"Follow Up"],
 ["No Decision","No agreement",true,"No Decision"],
 ["Not Reached","Busy",false,"Busy"],
 ["Not Reached","No answer",false,"No Answer"],
 ["Not Reached","Voicemail",false,"Voicemail"],
 ["Pending","Awaiting result",false,"Not Connected"],
 ["Call Failed","Provider failure",false,"Not Connected"]]){
 assert.equal(visibleCallStatus({status,reason,human,callId:"synthetic",retryable:false,ruleVersion:1}),expected);
 }
});

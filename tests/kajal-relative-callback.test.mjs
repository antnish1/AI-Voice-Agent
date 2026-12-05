import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

const source=fs.readFileSync(path.resolve(import.meta.dirname,"../src/lib/sarvam/call-actions.ts"),"utf8");
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const exports={},module={exports};
vm.runInNewContext(js,{module,exports,require:(id)=>{
 if(id==="server-only")return {};
 if(id==="./recipient-validation")return {normalizePhone:(x)=>x};
 throw Error("unexpected import: "+id);
},Date,Intl,Number,String,RegExp,JSON,Set,Map,console});

const {parseCallbackTime,classifyHumanTranscript,callbackRequested}=module.exports;

test("tomorrow at 1 PM resolves to the next IST calendar day",()=>{
 const call=new Date("2026-12-04T12:08:00Z"); // 17:38 IST
 assert.equal(parseCallbackTime("tomorrow at 1 PM",call)?.toISOString(),"2026-12-05T07:30:00.000Z");
 assert.equal(parseCallbackTime("kal at 1 PM",call)?.toISOString(),"2026-12-05T07:30:00.000Z");
 assert.equal(parseCallbackTime("कल at 1 PM",call)?.toISOString(),"2026-12-05T07:30:00.000Z");
});

test("tomorrow resolves correctly across an IST month and year boundary",()=>{
 const call=new Date("2026-12-31T20:00:00Z"); // Jan 1, 2027, 01:30 IST
 assert.equal(parseCallbackTime("tomorrow at 1 PM",call)?.toISOString(),"2027-01-02T07:30:00.000Z");
});

test("relative date without a specific time never creates a schedule",()=>{
 const call=new Date("2026-12-04T12:08:00Z");
 assert.equal(parseCallbackTime("tomorrow",call),null);
 assert.equal(parseCallbackTime("next week",call),null);
});

test("existing explicit and half-hour callback formats remain unchanged",()=>{
 const call=new Date("2026-12-04T12:08:00Z");
 assert.equal(parseCallbackTime("in half an hour",call)?.toISOString(),"2026-12-04T12:38:00.000Z");
 assert.equal(parseCallbackTime("5th at 1 PM",call)?.toISOString(),"2026-12-05T07:30:00.000Z");
});

test("voicemail remains separate from real customer answers",()=>{
 assert.equal(classifyHumanTranscript([{role:"user",en_text:"Please leave a message after the tone."}]),"voicemail");
 assert.equal(classifyHumanTranscript([{role:"user",en_text:"Yes, please call me back."}]),"human");
});

test("a customer saying please call me at 4 PM is explicit callback authorization",()=>{
 assert.equal(callbackRequested("No ma'am, please call me at 4 PM in the evening."),true);
 assert.equal(callbackRequested("Can you give me your service center phone number?"),false);
 assert.equal(callbackRequested("No, do not call me again."),false);
});
test("same-day 4 PM resolves against original call-end IST date",()=>{
 const end=new Date("2026-12-05T08:40:38Z");
 assert.equal(parseCallbackTime("today at 4 PM",end)?.toISOString(),"2026-12-05T10:30:00.000Z");
 assert.equal(parseCallbackTime("this evening at 4 PM",end)?.toISOString(),"2026-12-05T10:30:00.000Z");
 assert.equal(parseCallbackTime("आज शाम 4 PM",end)?.toISOString(),"2026-12-05T10:30:00.000Z");
});

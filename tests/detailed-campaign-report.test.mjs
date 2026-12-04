import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const load=async(path,replace=x=>x)=>import("data:text/javascript;base64,"+Buffer.from(ts.transpileModule(replace(readFileSync(path,"utf8")),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString("base64"));
const fields=await load("src/lib/detailed-campaign-report.ts",s=>s.replace(/import .* from "\.\/report-fields";/,'const textValue=(v)=>["string","number","boolean"].includes(typeof v)?String(v):"";'));
test("42 columns, original inputs and outputs remain distinct",()=>{
 const row=fields.detailedFields({dialed_number:"000123",status:"answered",output_variables:{last_reported_mileage:999,current_mileage:42,do_not_call:false,call_summary:"=1+1"}},{customer_name:"Example",registration_number:"TEST",vehicle_model:"Demo",service_type:"Paid",exportInputs:{last_reported_mileage:"20"}},undefined);
 const record={campaignId:"a",exportFields:row,recordingLinked:true,callId:"00000000-0000-0000-0000-000000000000"};
 const result=fields.detailedRows([record,{...record,campaignId:"b"}],"a","https://example.com");
 assert.equal(fields.DETAIL_HEADERS.length,42);assert.equal(result.length,1);assert.equal(result[0].length,42);
 for(const [header,value] of [["Last Reported KM","20"],["Current KM","42"],["Do Not Call","false"],["Mobile Number","000123"],["Call Summary","=1+1"]])assert.equal(result[0][fields.DETAIL_HEADERS.indexOf(header)],value);
 assert.match(result[0][7],/\/api\/reports\/recording\?id=/);
});
test("unattempted and unavailable fields stay blank",()=>{const row=fields.detailedFields(undefined,undefined,{customer_name:"Example",mobile:"0001"});assert.equal(row[2],"");assert.equal(row.at(-1),"");});
test("workbook has both sheets, filter, frozen headers and literal strings",async()=>{
 const excel=await load("src/lib/campaign-excel.ts",s=>s.replace(/import .* from "\.\/sarvam\/recipient-template";/,'const RECIPIENT_TEMPLATE_HEADERS=[],RECIPIENT_BOOLEAN_HEADERS=[];').replace(/export \{RECIPIENT_TEMPLATE_HEADERS\} from "\.\/sarvam\/recipient-template";/,""));
 const row=Array(42).fill("");row[7]="https://example.com/api/reports/recording?id=00000000-0000-0000-0000-000000000000";row[41]="=1+1";
 const blob=excel.makeDetailedCampaignWorkbook([["Campaign"],["Example"]],fields.DETAIL_HEADERS,[row]);
 const bytes=Buffer.from(await blob.arrayBuffer());assert.equal(bytes.readUInt32LE(0),0x04034b50);
 const text=bytes.toString("utf8");for(const token of ["Campaign Summary","Detailed Call Report",'autoFilter ref="A1:AP2"','state="frozen"','TargetMode="External"','t="inlineStr"',"=1+1"])assert.ok(text.includes(token),token);
 assert.ok(!text.includes("<f>"));
});

test("eight verified imported recipients produce exactly eight rows despite retries or missing calls",()=>{
 const roster=Array.from({length:8},(_,i)=>({id:"verified-export-recipient:a:"+i,campaignId:"a",date:"",exportFields:fields.detailedFields(undefined,undefined,{customer_name:"Customer "+i,mobile:"+91900000000"+i,registration_number:"TEST"+i})}));
 const attempt=(i,id,status,date,summary)=>({id,callId:id,campaignId:"a",date,exportFields:fields.detailedFields({dialed_number:"+91900000000"+i,status,output_variables:{call_summary:summary}},undefined,undefined)});
 const records=[...roster,attempt(0,"first","answered","2026-12-01","Original conversation"),attempt(0,"retry","busy","2026-12-02",""),attempt(1,"second","no_answer","2026-12-02",""),attempt(9,"outside","answered","2026-12-02","Unmatched")];
 const rows=fields.detailedRows(records,"a","https://example.com");
 assert.equal(rows.length,8);
 assert.equal(new Set(rows.map(r=>r[9])).size,8);
 assert.equal(rows[0][3],"Answered");assert.equal(rows[0][4],"2");assert.equal(rows[0][41],"Original conversation");
 assert.equal(rows[2][3],"Not Called");assert.equal(rows[2][4],"0");assert.equal(rows[2][8],"Customer 2");
 assert.ok(!rows.some(r=>r[41]==="Unmatched"));
});
test("historical attempts consolidate by phone and registration without merging different vehicles",()=>{
 const call=(id,reg,status)=>({id,callId:id,campaignId:"a",date:id,exportFields:fields.detailedFields({dialed_number:"9876543210",status},undefined,{registration_number:reg})});
 const rows=fields.detailedRows([call("1","ABC","busy"),call("2","ABC","answered"),call("3","DEF","busy")],"a","https://example.com");
 assert.equal(rows.length,2);assert.equal(rows[0][4],"2");assert.equal(rows[1][4],"1");
});

test("export uses CRM outcome, IST and explicit reporting-date fallback",()=>{
 const make=(id,status,extra={})=>({id,callId:id,campaignId:"a",date:"2026-12-04T07:01:03Z",dateSource:"synced",exportFields:fields.detailedFields({dialed_number:id,status},undefined,undefined),...extra});
 const rows=fields.detailedRows([make("111","busy",{recordingLinked:true}),make("222","answered",{callCategory:"Appointment & Pickup",recordingLinked:true}),make("333","answered")],"a","https://example.com");
 assert.equal(rows[0][3],"Busy");assert.equal(rows[0][7],"");
 assert.equal(rows[0][1],"04/12/2026 12:31:03 IST (Sync date; call time unknown)");
 assert.equal(rows[1][3],"Appointment & Pickup");assert.match(rows[1][7],/recording/);
 assert.equal(rows[2][7],"");
 assert.equal(fields.exportDateTime("2026-12-02T09:30:20.464+00:00"),"02/12/2026 15:00:20 IST");
 assert.equal(fields.exportDateTime(""),"");
});

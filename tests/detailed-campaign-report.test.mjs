import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const load=async(path,replace=x=>x)=>import("data:text/javascript;base64,"+Buffer.from(ts.transpileModule(replace(readFileSync(path,"utf8")),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString("base64"));
const fields=await load("src/lib/detailed-campaign-report.ts",s=>s.replace(/import .* from "\.\/report-fields";/,'const textValue=(v)=>["string","number","boolean"].includes(typeof v)?String(v):"";'));
test("42 columns, original inputs and outputs remain distinct",()=>{
 const row=fields.detailedFields({dialed_number:"000123",status:"answered",output_variables:{last_reported_mileage:999,current_mileage:42,do_not_call:false,call_summary:"=1+1"}},{customer_name:"Example",registration_number:"TEST",vehicle_model:"Demo",service_type:"Paid",exportInputs:{last_reported_mileage:"20"}},undefined);
 const record={campaignId:"a",exportFields:row,callId:"00000000-0000-0000-0000-000000000000"};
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

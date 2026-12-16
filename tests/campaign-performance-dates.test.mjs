import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const source=readFileSync(new URL("../src/lib/campaign-performance-dates.ts",import.meta.url),"utf8");
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {campaignPerformanceBuckets,campaignPerformanceDate,UNKNOWN_CALL_DATE}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
const row=(date,dateSource,status="answered",callId="synthetic")=>({id:"synthetic",callId,date,dateSource,values:["","","","","",status]});
test("all-time chart preserves total and labels sync-only records under sync day",()=>{
 const rows=[...Array.from({length:65},()=>row("2026-11-21T06:00:00Z","started")),...Array.from({length:11},()=>row("2026-12-05T06:00:00Z","started")),...Array.from({length:6},()=>row("2026-12-07T06:00:00Z","synced","busy"))];
 const result=campaignPerformanceBuckets(rows,"all");
 assert.equal(result.total,82);assert.equal(result.undated,0);assert.equal(result.synced,6);
 assert.deepEqual(result.daily.map(([day,b])=>[day,b.total]),[["2026-11-21",65],["2026-12-05",11],["2026-12-07",6]]);
});
test("date filtering excludes unknown dates, retains an explicit unknown count",()=>{
 const rows=[row("2026-12-05T06:00:00Z","attempted"),row("2026-12-07T06:00:00Z","synced"),row("2026-11-21T06:00:00Z","started"),row("",null)];
 const result=campaignPerformanceBuckets(rows,"15",Date.parse("2026-12-16T00:00:00Z"));
 assert.equal(result.total,2);assert.equal(result.undated,1);assert.equal(result.synced,1);assert.equal(result.daily[0][0],"2026-12-05");
});
test("IST boundary and unverified dates",()=>{
 assert.equal(campaignPerformanceDate(row("2026-12-05T20:00:00Z","started")),"2026-12-06");
 assert.equal(campaignPerformanceDate(row("2026-12-05T20:00:00Z","ended")),"2026-12-06");
 assert.equal(campaignPerformanceDate(row("bad","started")),null);
 assert.equal(campaignPerformanceDate(row("2026-12-05T20:00:00Z",null)),null);
 assert.equal(campaignPerformanceBuckets([{...row("2026-12-05T20:00:00Z","started"),callId:undefined}],"all").total,0);
});

test("actual and sync dates share a day without hiding provenance; truly unknown remains separate",()=>{
 const result=campaignPerformanceBuckets([row("2026-12-07T06:00:00Z","started"),row("2026-12-07T07:00:00Z","synced","busy"),row("",null)],"all");
 assert.equal(result.total,3);assert.equal(result.synced,1);assert.equal(result.undated,1);
 assert.deepEqual(result.daily.map(([day,b])=>[day,b.total,b.synced]),[["2026-12-07",2,1],[UNKNOWN_CALL_DATE,1,0]]);
});

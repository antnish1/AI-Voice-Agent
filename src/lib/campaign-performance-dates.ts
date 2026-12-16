import type {OperationalReport} from "./report-fields";

export const UNKNOWN_CALL_DATE="Date Unavailable";
export function campaignPerformanceDate(row:OperationalReport):string|null {
 if(!row.callId||!row.dateSource||row.dateSource==="synced"||!row.date||!Number.isFinite(Date.parse(row.date)))return null;
 return new Date(row.date).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});
}
export function campaignPerformanceBuckets(rows:OperationalReport[],period:string,now=Date.now()){
 const map=new Map<string,{total:number;connected:number;appointments:number}>();
 let undated=0;
 for(const row of rows){
  if(!row.callId)continue;
  const day=campaignPerformanceDate(row);
  if(!day){undated++;if(period!=="all")continue;}
  if(day&&period!=="all"&&Date.parse(row.date)<now-Number(period)*86400000)continue;
  const key=day??UNKNOWN_CALL_DATE;
  const bucket=map.get(key)??{total:0,connected:0,appointments:0};
  bucket.total++;if(row.values[5]==="answered")bucket.connected++;if(row.values[7])bucket.appointments++;
  map.set(key,bucket);
 }
 const daily=Array.from(map.entries()).sort(([a],[b])=>a===UNKNOWN_CALL_DATE?1:b===UNKNOWN_CALL_DATE?-1:a.localeCompare(b));
 return {daily,undated,total:daily.reduce((n,[,b])=>n+b.total,0)};
}

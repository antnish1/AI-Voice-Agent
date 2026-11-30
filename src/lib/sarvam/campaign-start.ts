export const MIN_CAMPAIGN_LEAD_MS=5*60_000;
export function earliestCampaignStart(now:number):number{
 return Math.ceil((now+MIN_CAMPAIGN_LEAD_MS)/60_000)*60_000;
}
export function resolveCampaignStart(approvedStart:number,now:number,mode:"now"|"custom"|undefined):number{
 return mode==="now"?Math.max(approvedStart,earliestCampaignStart(now)):approvedStart;
}
export function hasCallingWindow(start:Date,end:Date,days:string[],from:string,to:string):boolean{
 const formatter=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
 // Check each minute up to 30 days; bounded and independent of host timezone.
 // Jump to the next day when outside the current day's window.
 for(let t=start.getTime();t<end.getTime();){
  const parts=formatter.formatToParts(new Date(t));
  const get=(type:string)=>parts.find(p=>p.type===type)?.value??"";
  const clock=get("hour")+":"+get("minute");
  if(days.includes(get("weekday"))&&clock>=from&&clock<to)return true;
  const mins=Number(get("hour"))*60+Number(get("minute"));
  const opening=Number(from.slice(0,2))*60+Number(from.slice(3));
  t+=(days.includes(get("weekday"))&&clock<from?opening-mins:1440-mins)*60_000;
 }
 return false;
}

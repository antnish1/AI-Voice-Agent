// Callbacks are allowed only within the dealership's controlled 10:00-18:00 IST window,
// Monday-Saturday. The due-at timestamp is a preference; do not dial outside these hours.
export function inCallbackCallingWindow(date:Date):boolean{
 if(!(date instanceof Date)||!Number.isFinite(date.getTime()))return false;
 const parts=new Intl.DateTimeFormat("en-GB",{
  timeZone:"Asia/Kolkata",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"
 }).formatToParts(date);
 const get=(type:string)=>parts.find(p=>p.type===type)?.value??"";
 const day=get("weekday"),time=get("hour")+":"+get("minute");
 return day!=="Sun"&&["Mon","Tue","Wed","Thu","Fri","Sat"].includes(day)&&time>="10:00"&&time<"18:00";
}

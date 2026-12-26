export type RetryCandidate={phone:string;status:string;humanStatus?:"human"|"voicemail"|"unknown";appointment?:boolean;completedFeedback?:boolean;optedOut?:boolean;callbackPending?:boolean;activeAttempt?:boolean;pendingRetry?:boolean;noConversationEvidence?:boolean};
export type ManualRetryPolicy={attempts:number;intervalMinutes:number};
export const DEFAULT_MANUAL_RETRY_POLICY:ManualRetryPolicy={attempts:2,intervalMinutes:10};
export function validateManualRetryPolicy(p:ManualRetryPolicy){
 if(!Number.isInteger(p.attempts)||p.attempts<1||p.attempts>5)throw Error("Select 1 to 5 additional attempts.");
 if(!Number.isInteger(p.intervalMinutes)||p.intervalMinutes<5||p.intervalMinutes>1440)throw Error("Select an interval of 5 to 1440 minutes.");
 return p;
}
export function manualRetryEligibility(c:RetryCandidate):{eligible:boolean;reason:string}{
 if(!c.phone)return {eligible:false,reason:"Missing verified phone."};
 if(c.optedOut)return {eligible:false,reason:"Customer opted out."};
 if(c.appointment||c.completedFeedback)return {eligible:false,reason:"Intended outcome already completed."};
 if(c.callbackPending)return {eligible:false,reason:"Agreed callback pending."};
 if(c.activeAttempt||c.pendingRetry)return {eligible:false,reason:"A call or retry is already pending."};
 if(c.humanStatus==="human"||c.humanStatus==="voicemail")return {eligible:false,reason:"Human conversation or voicemail must not be automatically redialed."};
 if(["busy","no_answer","not_answered","failed"].includes(c.status)||(c.status==="other"&&c.noConversationEvidence))return {eligible:true,reason:""};
 return {eligible:false,reason:"Last call status is not safely retryable."};
}
export function nextPermittedRetryStart(from:Date,schedule:{timezone:"Asia/Kolkata";from:string;to:string;days:string[]}):Date{
 const start=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(schedule.from),end=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(schedule.to);
 if(!start||!end||schedule.from>=schedule.to||!schedule.days.length)throw Error("Invalid calling window.");
 const days=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],earliest=from.getTime();
 for(let offset=0;offset<15;offset++){
  const local=new Date(earliest+330*60000+offset*86400000),year=local.getUTCFullYear(),month=local.getUTCMonth(),date=local.getUTCDate();
  if(!schedule.days.includes(days[new Date(Date.UTC(year,month,date)).getUTCDay()]))continue;
  const utc=(clock:RegExpExecArray)=>Date.UTC(year,month,date,Number(clock[1]),Number(clock[2]))-330*60000;
  const candidate=Math.max(earliest,utc(start));
  if(candidate<utc(end))return new Date(candidate);
 }
 throw Error("No permitted calling window in the next 14 days.");
}

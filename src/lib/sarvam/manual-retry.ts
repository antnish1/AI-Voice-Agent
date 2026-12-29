import {classifyCall} from "../campaign-call-outcome";
export type RetryCandidate={phone:string;status:string;humanStatus?:"human"|"voicemail"|"unknown";appointment?:boolean;completedFeedback?:boolean;optedOut?:boolean;callbackPending?:boolean;activeAttempt?:boolean;pendingRetry?:boolean;noConversationEvidence?:boolean};
export type ManualRetryPolicy={attempts:number;intervalMinutes:number};
export const DEFAULT_MANUAL_RETRY_POLICY:ManualRetryPolicy={attempts:2,intervalMinutes:10};
export function validateManualRetryPolicy(p:ManualRetryPolicy){
 if(!Number.isInteger(p.attempts)||p.attempts<1||p.attempts>5)throw Error("Select 1 to 5 additional attempts.");
 if(!Number.isInteger(p.intervalMinutes)||p.intervalMinutes<5||p.intervalMinutes>1440)throw Error("Select an interval of 5 to 1440 minutes.");
 return p;
}
// Empty provider transcript arrays and explicit FALSE outputs are not evidence
// of a conversation. Preserve the conservative exclusion of real conversations.
export function retryHasTranscript(value:unknown):boolean{
 if(Array.isArray(value))return value.length>0;
 if(typeof value==="string")return !["","[]","{}","null"].includes(value.trim().toLowerCase());
 return value!==null&&value!==undefined&&typeof value==="object"&&Object.keys(value).length>0;
}
export function retryHasValue(value:unknown):boolean{
 return value===true||(typeof value==="string"&&!["","false","no","0","null","none","n/a"].includes(value.trim().toLowerCase()))||(typeof value==="number"&&value!==0);
}
export function retryHasConversation(item:{status?:unknown;human_status?:unknown;transcript?:unknown;output_variables?:unknown;duration_seconds?:unknown}):boolean{
 const out=item.output_variables&&typeof item.output_variables==="object"?item.output_variables as Record<string,unknown>:{};
 const outcome=classifyCall({id:"retry-check",status:String(item.status??"answered"),humanStatus:String(item.human_status??"unknown"),transcript:item.transcript,output:out,summary:String(out.call_summary??""),duration:typeof item.duration_seconds==="number"?item.duration_seconds:null});
 return outcome.human||!outcome.retryable||["booking_reference","appointment_id","booking_confirmed","callback_requested","callback_required","feedback_completed","do_not_call"].some(key=>retryHasValue(out[key]));
}
export function manualRetryEligibility(c:RetryCandidate):{eligible:boolean;reason:string}{
 if(!c.phone)return {eligible:false,reason:"Missing verified phone."};
 if(c.optedOut)return {eligible:false,reason:"Customer opted out."};
 if(c.appointment||c.completedFeedback)return {eligible:false,reason:"Intended outcome already completed."};
 if(c.callbackPending)return {eligible:false,reason:"Agreed callback pending."};
 if(c.activeAttempt||c.pendingRetry)return {eligible:false,reason:"A call or retry is already pending."};
 if(c.humanStatus==="human")return {eligible:false,reason:"Human conversation requires staff follow-up."};
 if(c.humanStatus==="voicemail"&&c.noConversationEvidence)return {eligible:true,reason:""};
 if(["busy","no_answer","not_answered","failed"].includes(c.status)||(["other","answered"].includes(c.status)&&c.humanStatus==="unknown"&&c.noConversationEvidence))return {eligible:true,reason:""};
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

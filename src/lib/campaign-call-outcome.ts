/** Versioned, read-only interpretation. Never rewrites provider history. */
export const OUTCOME_RULE_VERSION=1;
export const CUSTOMER_STATUSES=["Booked","Action Required","Service Planned","Closed","No Decision","Not Reached","Call Failed","Pending"] as const;
export type CustomerStatus=typeof CUSTOMER_STATUSES[number];
export type OutcomeCall={id:string;status:string;humanStatus?:string;transcript?:unknown;summary?:string;duration?:number|null;category?:string;output?:Record<string,unknown>;appointment?:boolean;callbackRecorded?:boolean;reportingDate?:string|null;reportingSource?:string|null;resultFinal?:boolean};
export type CallOutcome={status:CustomerStatus;reason:string;human:boolean;retryable:boolean;callId:string;ruleVersion:number};
const text=(v:unknown)=>typeof v==="string"?v.trim():"";
const yes=(v:unknown)=>v===true||String(v).toLowerCase()==="true";
export function customerSpeech(value:unknown):boolean{
 if(typeof value==="string"){try{return customerSpeech(JSON.parse(value));}catch{return false;}}
 if(!Array.isArray(value))return false;
 return value.some(turn=>{
  if(!turn||typeof turn!=="object")return false;
  const t=turn as Record<string,unknown>;
  return ["user","customer","human"].includes(text(t.role).toLowerCase())&&
   [t.en_text,t.indic_text,t.content,t.text].some(v=>!!text(v)&&!/^\[?(?:silence|noise|inaudible|no response)\]?$/i.test(text(v)));
 });
}
export function classifyCall(c:OutcomeCall):CallOutcome{
 const v=c.output??{},status=c.status.toLowerCase(),speech=customerSpeech(c.transcript);
 const evidence=(c.summary??"")+" "+text(v.customer_remarks);
 const machine=c.humanStatus==="voicemail"||/\b(?:answered by (?:a |an )?(?:voicemail|automated|answering machine)|no live (?:person|interaction)|automated (?:recording|voicemail))\b/i.test(evidence);
 const result=(status:CustomerStatus,reason:string,human=false,retryable=false):CallOutcome=>({status,reason,human,retryable,callId:c.id,ruleVersion:OUTCOME_RULE_VERSION});
 if(yes(v.do_not_call))return result("Closed","Do not call",speech&&!machine);
 // appointment is supplied exclusively by the server's matching active CRM record.
 if(c.appointment)return result("Booked","CRM appointment verified",speech&&!machine);
 if(c.callbackRecorded)return result("Action Required","Callback recorded in CRM",speech&&!machine);
 if(machine)return speech||c.humanStatus==="human"?result("Pending","Needs review: conflicting voicemail evidence"):result("Not Reached","Voicemail",false,true);
 if(["busy","no_answer","not_answered","unreachable","switched_off"].includes(status))return result("Not Reached",status==="busy"?"Busy":status.includes("answer")?"No answer":"Unreachable",false,true);
 if(["failed","error"].includes(status))return result("Call Failed","Provider failure",false,true);
 if(status!=="answered"&&status!=="connected")return result("Pending",["cancelled","canceled"].includes(status)?"Cancelled attempt":"Awaiting result");
 // A provider human flag, elapsed time and agent-only speech are insufficient.
 if(!speech){
  if(/no response|did not respond|no customer response|silence/i.test(evidence))return result("Not Reached","No response",false,true);
  return result("Pending",!c.resultFinal&&(c.duration===0||c.duration==null)?"Awaiting result":"Needs review: no verified customer response");
 }
 const disposition=text(v.call_disposition).toUpperCase();
 const closure:Record<string,string>={SERVICE_ALREADY_DONE:"Already serviced",SERVICED_ELSEWHERE:"Serviced elsewhere",VEHICLE_SOLD:"Vehicle sold",SOLD_VEHICLE:"Vehicle sold",WRONG_NUMBER:"Wrong number",SERVICE_DECLINED:"Service declined",NOT_INTERESTED:"Not interested",DO_NOT_CALL:"Do not call"};
 if(closure[disposition])return result("Closed",closure[disposition],true);
 // Ambiguous legacy codes are not treated as definitive closure/booking.
 if(text(v.management_outcome_code)==="S2")return result("Pending","Needs review: sold vehicle or wrong number",true);
 if(text(v.management_outcome_code)==="S1")return result("Closed","Serviced elsewhere",true);
 if(["FAILED","ERROR","BOOKING_FAILED"].includes(text(v.appointment_confirmation_status).toUpperCase()))return result("Action Required","Booking failed",true);
 if(yes(v.callback_required)||yes(v.callback_requested)||yes(v.followup_requested)||text(v.management_outcome_code)==="C1"||text(v.callback_preferred_datetime))return result("Action Required","Callback requested; verify CRM task",true);
 if(yes(v.advisor_followup_required)||yes(v.complaint_reported))return result("Action Required","Advisor follow-up required",true);
 if(yes(v.appointment_requested)||yes(v.pickup_drop_requested)||["A1","A2"].includes(text(v.management_outcome_code)))return result("Action Required","Booking request; no active CRM confirmation",true);
 if(text(v.appointment_preferred_date)||["SERVICE_PLANNED","SERVICE_POSTPONED","APPOINTMENT_DEFERRED"].includes(disposition))return result("Service Planned","Date or booking unconfirmed",true);
 return result("No Decision","Conversation without agreed next step",true);
}
/** Calls supplied oldest first. Later human decisions replace earlier intentions;
 * unanswered retries do not erase an unresolved customer request. */
export function customerOutcome(calls:OutcomeCall[]):CallOutcome{
 const outcomes=calls.map(classifyCall);
 const dnc=outcomes.find(o=>o.reason==="Do not call");if(dnc)return dnc;
 const booking=outcomes.findLast(o=>o.status==="Booked");if(booking)return booking;
 const recorded=outcomes.findLast(o=>o.reason==="Callback recorded in CRM");if(recorded)return recorded;
 return outcomes.findLast(o=>o.human&&o.status!=="No Decision")??outcomes.findLast(o=>o.human)??outcomes.at(-1)??{status:"Pending",reason:"Not called",human:false,retryable:false,callId:"",ruleVersion:OUTCOME_RULE_VERSION};
}
export const customerStatusColor=(status:string)=>({Booked:"#075e3c","Action Required":"#a56709","Service Planned":"#2155a5",Closed:"#64748b","No Decision":"#087b68","Not Reached":"#64748b","Call Failed":"#b72c3d",Pending:"#64748b"} as Record<string,string>)[status]??"#64748b";

export const VISIBLE_CALL_STATUSES=["Busy","No Answer","Not Connected","Voicemail","No Decision","Follow Up","Appointment"] as const;
export function visibleCallStatus(o:CallOutcome):typeof VISIBLE_CALL_STATUSES[number]{
 if(o.status==="Booked")return "Appointment";
 if(o.status==="Action Required"||o.status==="Service Planned")return "Follow Up";
 if(o.human||o.status==="Closed")return "No Decision";
 if(/voicemail/i.test(o.reason))return "Voicemail";
 if(o.reason==="Busy")return "Busy";
 if(o.reason==="No answer")return "No Answer";
 return "Not Connected";
}
export const visibleStatusColor=(status:string)=>({"Busy":"#B4690E","No Answer":"#C0392B","Not Connected":"#596579","Voicemail":"#7041A6","No Decision":"#167D8D","Follow Up":"#245AC4","Appointment":"#13834B"} as Record<string,string>)[status]??"#596579";

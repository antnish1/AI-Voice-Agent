import "server-only";
import type {SupabaseClient} from "@supabase/supabase-js";
import {normalizePhone} from "./recipient-validation";

type RecordRow={
 id:string;dealership_id:string;sarvam_campaign_id:string|null;sarvam_interaction_id?:string|null;dialed_number:string|null;
 transcript:unknown;output_variables:unknown;ended_at:string|null;started_at:string|null;attempted_at:string|null;
 status:string;human_status?:string;
};
type Outcome={processed:boolean;human_status:"unknown"|"human"|"voicemail";outcome:string;callback_created:boolean;actions:string[]};
type Turn={role?:unknown;en_text?:unknown;indic_text?:unknown};
const text=(v:unknown,max=1800)=>typeof v==="string"?v.trim().slice(0,max):"";
const recordObject=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const when=(v:unknown)=>typeof v==="string"&&Number.isFinite(Date.parse(v))?new Date(v):null;
export function classifyHumanTranscript(transcript:unknown):"unknown"|"human"|"voicemail"{
 const turns=Array.isArray(transcript)?transcript as Turn[]:[];
 const customer=turns.filter(x=>x.role==="user").map(x=>text(x.en_text||x.indic_text,500)).join(" ").toLowerCase();
 if(!customer)return "unknown";
 // Detect automated phone-system recordings as NON-HUMAN. Do not classify
 // a hold announcement as a customer answer or an agreed callback.
 const machine=/when you have finished recording|finish(?:ed)? (?:the )?recording|you may hang up|please leave (?:your|a) message|after the (?:beep|tone)|voicemail|record your message|please (?:stay|remain) on (?:the )?line|please hold|your call is important|automated (?:attendant|message)|आप अपना संदेश|रिकॉर्डिंग.*(?:खत्म|बंद)|लाइन पर बने रहिए/i;
 if(turns.filter(x=>x.role==="user").every(x=>machine.test(text(x.en_text||x.indic_text,500))))return "voicemail";
 return "human";
}
function spokenCustomer(transcript:unknown){
 return Array.isArray(transcript)?(transcript as Turn[]).filter(x=>x.role==="user").map(x=>text(x.en_text||x.indic_text,650)).join(" ").toLowerCase():"";
}
function soldVehicle(customer:string){
 return /\b(?:i (?:have |had )?sold|i sold|i have sell|sold my|sold the car|car was sold|vehicle was sold|maine.*(?:sold|sell)|(?:sold|sell) (?:off|kar di|kar diya)|no longer own)\b|(?:मैंने|मैने).*(?:बेच|सेल)|(?:गाड़ी|गाड़ी).*(?:बेच|बिक)/i.test(customer);
}
function explicitOptOut(customer:string){
 return /\b(?:do not call|don't call|stop calling|never call|no more calls|remove my (?:phone|number)|delete my (?:phone|number)|don't contact me|do not contact me)\b|(?:फोन|कॉल).*(?:मत|नहीं).*(?:करना|करिए|कीजिये)|(?:दोबारा|अब से).*(?:फोन|कॉल).*(?:मत|नहीं)/i.test(customer);
}
export function callbackRequested(customer:string){
 if(explicitOptOut(customer))return false;
 // Do not turn incidental time mentions into unauthorized outbound calls.
 if(!/(?:\b(?:call|callback|phone|ring)\b|कॉल|फोन)/i.test(customer))return false;
 return /\b(?:(?:please\s+)?call (?:me|us)(?:\s+(?:back|later|after|in|at|on|tomorrow|today))?|call back|callback|phone me (?:later|back)|ring me back|arrange.*callback)\b|\b(?:kal|tomorrow)\b.{0,75}\b(?:call|phone|callback)\b|\b(?:advisor|adviser)\b.{0,75}\b(?:call|phone|callback)\b|\b(?:\d+|one|two|three|four|five|six|teen)\s*(?:hours?|hrs?|ghante?|minutes?|mins?)\s*(?:baad|later)?\b|(?:बाद|आधे घंटे|कल|पांच|पाँच|घंटे|घण्टे).*(?:कॉल|फोन)|(?:कॉल|फोन).*(?:कर लेना|कर दीजिए|कर देना|बैक)|(?:\b(?:3|three|teen)\s*ghante?\s*baad\b)/i.test(customer);
}
export function callbackMode(speech:string,quoteRequested=false):"ai"|"human"{
 // Service-advisor and estimate requests are always human tasks, never AI auto-dials.
 if(quoteRequested||/\b(?:advisor|adviser|manager|service executive|human|person|staff)\b|(?:एडवाइजर|मैनेजर|स्टाफ|कर्मचारी)/i.test(speech))return "human";
 return "ai";
}
function quoteRequested(customer:string){
 return /\b(?:estimate|quotation|quote|price|cost|service charge|charges|kitna kharcha)\b|(?:एस्टीमेट|खर्च|रेट|कितना लगेगा|कोटेशन)/i.test(customer);
}
function istParts(date:Date){
 const p=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
 const get=(key:string)=>Number(p.find(x=>x.type===key)?.value||"0");
 return {year:get("year"),month:get("month"),day:get("day")};
}
function inIndia(year:number,month:number,day:number,hour:number,minute:number){
 const d=new Date(Date.UTC(year,month-1,day,hour,minute)-330*60_000);
 const v=istParts(d);
 return v.year===year&&v.month===month&&v.day===day?d:null;
}

const weekdayNumbers:Record<string,number>={
 sunday:0,monday:1,tuesday:2,wednesday:3,thursday:4,friday:5,saturday:6,
 रविवार:0,सोमवार:1,मंगलवार:2,बुधवार:3,गुरुवार:4,बृहस्पतिवार:4,शुक्रवार:5,शनिवार:6
};
const weekdayPattern="(sunday|monday|tuesday|wednesday|thursday|friday|saturday|रविवार|सोमवार|मंगलवार|बुधवार|गुरुवार|बृहस्पतिवार|शुक्रवार|शनिवार)";
function nextWeekday(base:Date,word:string):string|null{
 const n=weekdayNumbers[word.toLowerCase()];
 if(n===undefined||!Number.isFinite(base.getTime()))return null;
 const p=istParts(base),day=new Date(Date.UTC(p.year,p.month-1,p.day));
 day.setUTCDate(day.getUTCDate()+(n-day.getUTCDay()+7)%7);
 return day.toISOString().slice(0,10);
}
/** Infer date only from the customer's explicit callback or pickup weekday,
 * not the model's post-call date guess; no calling hour is invented.
 * Last instruction wins when the customer corrects Wednesday to Thursday.
 */
function requestedWeekday(speech:string,base:Date,kind:"callback"|"pickup"):string|null{
 if(!Number.isFinite(base.getTime()))return null;
 const patterns=kind==="callback"?
  [
   new RegExp("(?:\\b(?:call|phone|ring)\\b|फोन|कॉल)(?:[\\s\\S]{0,28}?)(?:\\b(?:on|this|next)\\s+|को\\s*)?"+weekdayPattern,"gi"),
   new RegExp(weekdayPattern+"(?:[\\s\\S]{0,18}?)(?:\\b(?:call|phone|ring)\\b|फोन|कॉल)","gi")
  ]:
  [
   new RegExp("(?:\\b(?:pickup|pick[ -]?up|picked[ -]?up|collect)\\b|पिकअप|पिक|उठवा)(?:[\\s\\S]{0,65}?)(?:\\b(?:on|for|this|next)\\s+|को\\s*)?"+weekdayPattern,"gi"),
   new RegExp("\\b(?:pick|picked)\\b(?:[\\s\\S]{0,35}?)\\bup\\b(?:[\\s\\S]{0,35}?)"+weekdayPattern,"gi"),
   new RegExp(weekdayPattern+"(?:[\\s\\S]{0,40}?)(?:\\b(?:pickup|pick|collect)\\b|(?:गाड़ी|गाड़ी).{0,14}(?:उठवा|पिक))","gi")
  ];
 const normalized=speech.toLowerCase();let bestIndex=-1,bestDay:string|null=null;
 for(const expression of patterns){
  let match:RegExpExecArray|null;
  while((match=expression.exec(normalized))!==null){
   const word=match[1];
   if(match.index>=bestIndex){bestIndex=match.index;bestDay=nextWeekday(base,word);}
   if(!match[0].length)expression.lastIndex++;
  }
 }
 return bestDay;
}
export function parseCallbackDay(speech:string,base:Date):string|null{
 return requestedWeekday(speech,base,"callback");
}
export function parsePickupDay(speech:string,base:Date):string|null{
 return requestedWeekday(speech,base,"pickup");
}

export function parseCallbackTime(preference:unknown,base:Date):Date|null{
 const s=text(preference,160).toLowerCase();
 if(!s||!Number.isFinite(base.getTime()))return null;
 const half=s.match(/\b(?:in\s+)?(half\s+an?\s+hour|30\s+minutes|thirty\s+minutes)\b|आधे घंटे/i);
 if(half)return new Date(base.getTime()+30*60_000);
 // A callback request is anchored to the ORIGINAL call end time, never when a worker later processes it.
 const words:Record<string,number>={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,teen:3,ek:1,do:2,teenh:3,तीन:3,दो:2,एक:1,चार:4,पांच:5,पाँच:5};
 const relative=s.match(/\b(?:after|in)\s+(one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\s*(hours?|hrs?|minutes?|mins?|ghante?|ghante|ghanta)\b|\b(\d{1,2}|one|two|three|four|five|six|teen|ek|do)\s*(hours?|hrs?|minutes?|mins?|ghante?|ghanta)\s*(?:baad|later)\b|(?:([0-9]{1,2}|एक|दो|तीन|चार|पांच|पाँच)\s*(घंटे|घण्टे|मिनट)\s*(?:बाद)?)/i);
 if(relative){
  const countToken=relative[1]||relative[3]||relative[5]||"";
  const quantity=words[countToken]??Number(countToken);
  const unit=(relative[2]||relative[4]||relative[6]||"").toLowerCase();
  const minutes=/min|मिनट/.test(unit)?quantity:quantity*60;
  if(Number.isInteger(quantity)&&quantity>=1&&minutes<=7*24*60)
   return new Date(base.getTime()+minutes*60_000);
  return null;
 }
 const iso=s.match(/(20\d{2})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})/);
 if(iso)return inIndia(+iso[1],+iso[2],+iso[3],+iso[4],+iso[5]);
 const day=s.match(/(?:\b(?:on\s+the\s+)?(\d{1,2})(?:st|nd|rd|th)?\b|(?:पाँच|पांच)\s*तारीख)/i);
 const clock=s.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/i);
 // The agent may extract "tomorrow at 1 PM" rather than an absolute date.
 // Resolve relative dates against the original interaction's IST date, not server UTC.
 if(/\b(?:today|this evening|this afternoon|aaj)\b|आज|शाम/i.test(s)&&clock){
  const p=istParts(base);let hour=Number(clock[1])%12;
  if(/p/i.test(clock[3]))hour+=12;
  return inIndia(p.year,p.month,p.day,hour,Number(clock[2]||"0"));
 }
 if(/\b(?:tomorrow|next day|kal)\b|कल/i.test(s)&&clock){
  const p=istParts(base);
  const next=istParts(new Date(Date.UTC(p.year,p.month-1,p.day+1,12)));
  let hour=Number(clock[1])%12;
  if(/p/i.test(clock[3]))hour+=12;
  return inIndia(next.year,next.month,next.day,hour,Number(clock[2]||"0"));
 }
 if(!day||!clock)return null;
 const parts=istParts(base),dd=day[1]?Number(day[1]):5;
 let hh=Number(clock[1])%12,mm=Number(clock[2]||"0");if(/p/i.test(clock[3]))hh+=12;
 if(dd<1||dd>31||hh>23||mm>59)return null;
 let date=inIndia(parts.year,parts.month,dd,hh,mm);
 if(date&&date.getTime()<base.getTime()-60_000){
  const nextMonth=new Date(Date.UTC(parts.year,parts.month,1));
  const next=istParts(nextMonth);
  date=inIndia(next.year,next.month,dd,hh,mm);
 }
 return date;
}
const uniqueInsert=async(db:SupabaseClient,table:string,row:Record<string,unknown>)=>{
 const {error}=await db.from(table).insert(row);
 if(error&&error.code!=="23505")throw new Error("Could not save verified call follow-through: "+table);
 return !error;
};
export async function processVerifiedCallActions(db:SupabaseClient,call:RecordRow):Promise<Outcome>{
 const human=classifyHumanTranscript(call.transcript);
 const outcome:Outcome={processed:false,human_status:human,outcome:"",callback_created:false,actions:[]};
 if(!call.sarvam_campaign_id||!call.dialed_number||call.status!=="answered")return outcome;
 const phone=normalizePhone(call.dialed_number);if(!phone)return outcome;
 const {data:originalLink,error:le}=await db.from("voice_campaign_links").select("campaign_id,dealership_id,agent_id").eq("sarvam_campaign_id",call.sarvam_campaign_id).eq("dealership_id",call.dealership_id).maybeSingle();
 if(le)throw Error("Verified campaign linkage unavailable");
 let link=originalLink;
 if(!link){
  const {data:retry,error:re}=await db.from("voice_campaign_manual_retry_requests")
   .select("campaign_id,dealership_id,retry_agent_id,state").eq("provider_campaign_id",call.sarvam_campaign_id)
   .eq("dealership_id",call.dealership_id).eq("recipient_phone",phone).maybeSingle();
  if(re||!retry||!["submitting","submitted","completed","needs_reconciliation"].includes(retry.state))throw Error("Verified retry linkage missing");
  const {data:snapshot,error:se}=await db.from("voice_campaign_input_snapshots").select("agent_id").eq("campaign_id",retry.campaign_id).eq("dealership_id",call.dealership_id).maybeSingle();
  if(se||!snapshot?.agent_id||retry.retry_agent_id&&retry.retry_agent_id!==snapshot.agent_id)throw Error("Verified retry agent missing");
  link={campaign_id:retry.campaign_id,dealership_id:retry.dealership_id,agent_id:snapshot.agent_id};
 }
 if(!link)throw Error("Verified campaign linkage missing");
 const {data:campaign,error:ce}=await db.from("campaigns").select("id,created_by").eq("id",link.campaign_id).eq("dealership_id",call.dealership_id).maybeSingle();
 if(ce||!campaign?.created_by)throw Error("Campaign owner unavailable");
 const {data:snap,error:se}=await db.from("voice_campaign_input_snapshots").select("payload").eq("campaign_id",campaign.id).eq("dealership_id",call.dealership_id).maybeSingle();
 if(se)throw Error("Recipient snapshot unavailable");
 const recipient=Array.isArray(snap?.payload)?(snap.payload as Array<{user_phone_number?:string;app_variables?:Record<string,string>}>).find(x=>normalizePhone(x.user_phone_number||"")===phone):null;
 const vars=recipient?.app_variables??{};
 const name=text(vars.customer_name,150)||"Customer";
 const registration=text(vars.vehicle_registration_number,30).replace(/[^a-zA-Z0-9]/g,"").toUpperCase();
 const {data:customer,error:customerError}=await db.from("customers").select("id,do_not_call").eq("dealership_id",call.dealership_id).eq("mobile",phone).limit(2);
 if(customerError)throw Error("Customer lookup unavailable");
 const customerId=customer?.length===1?customer[0].id:null;
 const speech=spokenCustomer(call.transcript);
 const sold=human==="human"&&soldVehicle(speech);
 const optOut=human==="human"&&explicitOptOut(speech);
 const wantsCallback=human==="human"&&callbackRequested(speech);
 const wantsQuote=human==="human"&&quoteRequested(speech);
 // Recording a request must not promise an AI return call to people outside
 // the explicitly enabled and authorized single-number deployment. These
 // contacts go to staff Callback Management instead of a stranded AI queue.
 const phoneAllowlisted=String(process.env.AI_CALLBACK_ALLOWED_NUMBERS??"").split(",")
  .map(item=>normalizePhone(item.trim())).includes(phone);
 const aiCallbackEnabled=process.env.ENABLE_AI_CALLBACKS==="true"&&
  process.env.AI_CALLBACK_CONTEXT_MODE==="generic_v77"&&
  call.dealership_id===process.env.AI_CALLBACK_ALLOWED_DEALERSHIP_ID&&phoneAllowlisted;
 const mode=callbackMode(speech,wantsQuote)==="ai"&&aiCallbackEnabled?"ai":"human";
 const serviceDispute=human==="human"&&(/\b(?:i already (?:did|had)|already (?:got|had|done)|recently (?:got|had|did)|service done (?:last|recently)|service date is wrong|wrong service (?:due|date)|my service record is wrong)\b|(?:सर्विस|service).*(?:अभी करवा|हाल ही|पहले हो|गलत|नहीं दिख)/i.test(speech));
 const output=recordObject(call.output_variables);
 const at=when(call.ended_at)||when(call.started_at)||when(call.attempted_at)||new Date();
 // Only the explicit customer instruction can authorize a callback.
 // The model's extracted time is useful but not an authorization substitute.
 const callbackDay=wantsCallback?parseCallbackDay(speech,at):null;
 // Model-extracted timestamps cannot create invented calling hours. The caller
 // must speak an actual time/relative duration before a timed callback is saved.
 const explicitTiming=/\b\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?|o'clock|baje)\b|\b(?:half an hour|\d+\s*(?:minutes?|hours?|hrs?))\b|\d{1,2}\s*बजे|आधे घंटे/i.test(speech);
 let callbackAt=wantsCallback&&explicitTiming?parseCallbackTime(output.callback_preferred_datetime,at):null;
 if(callbackAt&&callbackAt.getTime()<=Date.now())callbackAt=null;
 if(callbackAt&&callbackDay){
  const p=istParts(callbackAt);
  if(p.year+"-"+String(p.month).padStart(2,"0")+"-"+String(p.day).padStart(2,"0")!==callbackDay)callbackAt=null;
 }
 const pickupRequested=human==="human"&&/\b(?:pickup|pick[ -]?up|picked[ -]?up|collect)\b|(?:गाड़ी|गाड़ी).*(?:पिक|उठवा)/i.test(speech);
 const pickupDay=pickupRequested?parsePickupDay(speech,at):null;
 const report:Record<string,unknown>={...output};
 if(human==="voicemail")outcome.outcome="X1";
 else if(optOut)outcome.outcome="N1";
 else if(sold)outcome.outcome="S2";
 else if(serviceDispute)outcome.outcome="E1";
 else if(wantsCallback&&(callbackAt||callbackDay))outcome.outcome="C1";
 else if(text(output.management_outcome_code,2))outcome.outcome=text(output.management_outcome_code,2);
 if(outcome.outcome&&outcome.outcome!==text(output.management_outcome_code,2)){
  report.provider_management_outcome_code=output.management_outcome_code??"";
  report.management_outcome_code=outcome.outcome;
 }
 const action=(kind:string,details:string,requestedAt:Date|null=null)=>uniqueInsert(db,"crm_voice_actions",{
  dealership_id:call.dealership_id,call_record_id:call.id,customer_id:customerId,mobile:phone,
  customer_name:name,registration_number:registration,kind,status:"pending",
  assigned_to:campaign.created_by,requested_at:requestedAt?.toISOString()||null,details:details.slice(0,1900)
 });
 if(sold){
  if(registration){
   await uniqueInsert(db,"crm_vehicle_outreach_suppressions",{
    dealership_id:call.dealership_id,mobile:phone,registration_number:registration,reason:"sold_vehicle",source_call_record_id:call.id
   });
   outcome.actions.push("vehicle_suppressed");
  }
  await action("sold_vehicle","Customer reported selling vehicle; verify ownership transfer and retire "+(registration||"the previous vehicle")+" from service reminders.");
 }
 if(optOut){
  await uniqueInsert(db,"crm_contact_suppressions",{
   dealership_id:call.dealership_id,mobile:phone,reason:"explicit_opt_out",source_call_record_id:call.id
  });
  if(customerId)await db.from("customers").update({do_not_call:true}).eq("id",customerId).eq("dealership_id",call.dealership_id);
  await action("do_not_call","Explicitly requested no future calls. Suppress all outbound calling immediately.");
  outcome.actions.push("explicit_dnc");
 }
 if(wantsCallback){
  // A date-only follow-up is a real HUMAN CRM task, never a fake 09:00/00:00
  // AI call. Staff must still confirm an exact call time if one is needed.
  if(callbackAt||callbackDay){
   const p=callbackAt?istParts(callbackAt):null;
   const callbackDate=callbackDay||(p?p.year+"-"+String(p.month).padStart(2,"0")+"-"+String(p.day).padStart(2,"0"):null);
   const existing=callbackDate?await db.from("crm_callbacks").select("id").eq("dealership_id",call.dealership_id)
    .eq("mobile",phone).eq("callback_mode","human").eq("customer_followup_date",callbackDate)
    .in("status",["pending","scheduled","in_progress"]).limit(1):{data:[],error:null};
   if(existing.error)throw Error("Could not check for existing customer follow-up");
   if(!existing.data?.length){
    const saved=await db.from("crm_callbacks").insert({
     dealership_id:call.dealership_id,customer_id:customerId,customer_name:name,mobile:phone,
     requested_at:new Date().toISOString(),preferred_callback_at:callbackAt?.toISOString()??null,
     customer_followup_date:callbackDate,status:callbackAt&&callbackAt.getTime()>Date.now()?"scheduled":"pending",
     callback_mode:callbackAt?mode:"human",ai_dispatch_status:callbackAt&&mode==="ai"&&callbackAt.getTime()>Date.now()?"queued":"none",
     priority:wantsQuote?"high":"medium",
     notes:("Customer-requested follow-up, subject to human staff confirmation. "+
       (callbackAt?"Verified exact time: "+callbackAt.toISOString()+". ":"Customer agreed weekday/date only; no hour confirmed. ")+
       "Spoken preference: "+speech.slice(-500)+". Source call: "+call.sarvam_interaction_id).slice(0,1900),
     source:"verified_call_result",created_by:campaign.created_by,source_call_record_id:call.id
    });
    if(saved.error&&saved.error.code!=="23505")throw new Error("Could not save verified callback");
   }
   outcome.callback_created=true;
   outcome.actions.push(callbackAt?"callback_record":"callback_date_only");
  }else{
   await action("callback_review","Customer callback request needs staff attention: no unambiguous weekday/date and no exact verified time. "+
      "Customer words: "+speech.slice(-500));
   outcome.actions.push("callback_review");
  }
 }
 if(pickupRequested){
  await action("pickup_review",
   "Customer requested a vehicle pickup. Preferred day: "+(pickupDay||"not explicitly settled")+
   ". NOT a confirmed booking or pickup; workshop staff must verify availability, complete address, any pickup time and service consent. Customer words: "+speech.slice(-520));
  outcome.actions.push("pickup_review");
 }
 if(serviceDispute){
  await action("service_record_dispute","Customer disputes a recorded service date or reports recent service. Verify workshop service history before making another due-service claim. Customer words: "+speech.slice(0,380));
  outcome.actions.push("service_record_dispute");
 }
 if(wantsQuote){
  await action("advisor_quote","Customer asked for a preliminary service estimate before committing to booking. Only quote approved pricing.",callbackAt);
  outcome.actions.push("advisor_quote");
 }
 if((human!=="unknown"&&human!==call.human_status)||report.management_outcome_code!==output.management_outcome_code){
  const {error:up}=await db.from("voice_call_records").update({human_status:human,output_variables:report}).eq("id",call.id).eq("dealership_id",call.dealership_id);
  if(up)throw Error("Could not update call outcome");
 }
 outcome.processed=true;
 return outcome;
}

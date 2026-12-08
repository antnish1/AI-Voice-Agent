import "server-only";
import type {SupabaseClient} from "@supabase/supabase-js";
import {normalizePhone} from "./recipient-validation";
import {callingEnabled,sarvamPost,sarvamPath} from "./outbound-provider";
import {sarvamRetryConfig} from "./campaign-retry-policy";
import {inCallbackCallingWindow} from "./ai-callback-policy";

/** Dedicated, non-booking, committed Sarvam reminder agent. Never use Kajal V85 booking agent as a reminder dialer. */
const REMINDER_AGENT="Kajal---App-02719169-df7b";
const REMINDER_AGENT_VERSION=1;
const WEEKDAYS=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const phonePattern=/^\+?[1-9]\d{9,14}$/;
type Booking={id:string;dealership_id:string;customer_name:string;mobile:string;appointment_at:string;booking_reference:string|null;status:string;pickup_address:string|null};
type Due={id:string;dealership_id:string;appointment_id:string;due_at:string;created_at:string;dispatch_status:string;crm_appointments:Booking|null};
type Stats={enabled:boolean;reason?:string;claimed:number;submitted:number;unknown:number;blocked:number};

function timeInIst(date:Date){
 const p=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(date);
 const get=(k:string)=>p.find(x=>x.type===k)?.value??"";
 return {weekday:get("weekday"),clock:get("hour")+":"+get("minute")};
}
function safeError(value:unknown){
 if(value instanceof Error&&value.name==="SarvamRequestError")return "Sarvam provider rejected reminder campaign";
 return "Reminder provider submission requires reconciliation";
}
function validActivation(){
 const t=new Date(process.env.BOOKING_REMINDER_ACTIVATED_AT??"").getTime();
 return Number.isFinite(t)&&t<=Date.now()?new Date(t).toISOString():null;
}
export async function dispatchBookingReminders(db:SupabaseClient):Promise<Stats>{
 const stats:Stats={enabled:false,claimed:0,submitted:0,unknown:0,blocked:0};
 if(process.env.ENABLE_BOOKING_REMINDER_CALLS!=="true"||!callingEnabled("campaign"))
   return {...stats,reason:"Automatic reminder calling is not enabled"};
 const activated=validActivation();
 if(!activated)return {...stats,reason:"Reminder activation time has not been approved"};
 const dealer=process.env.BOOKING_REMINDER_ALLOWED_DEALERSHIP_ID??"";
 if(!/^[0-9a-f-]{36}$/i.test(dealer))return {...stats,reason:"Reminder dealership is not authorized"};
 const allowlist=(process.env.BOOKING_REMINDER_ALLOWED_NUMBERS??"").split(",").map(x=>normalizePhone(x.trim())).filter(Boolean) as string[];
 if(process.env.BOOKING_REMINDER_ROLLOUT!=="all"&&!allowlist.length)
   return {...stats,reason:"Reminder QA allowlist is empty"};
 if(!process.env.SARVAM_STORED_WEBHOOK_ID||!process.env.SARVAM_API_KEY||!process.env.SARVAM_ORG_ID||!process.env.SARVAM_WORKSPACE_ID)
   return {...stats,reason:"Verified Sarvam calling integration unavailable"};
 const now=new Date(),local=timeInIst(now);
 // Allow enough time for Sarvam's mandatory five-minute campaign scheduling lead.
 if(!inCallbackCallingWindow(now)||local.clock>"16:15")
   return {...stats,reason:"Outside approved reminder dispatch hours"};
 const {data:global,error:globalError}=await db.from("global_voice_defaults")
  .select("agent_id,connection_id,caller_number,active").eq("singleton",true).maybeSingle();
 const caller=normalizePhone(global?.caller_number??"");
 if(globalError||!global?.active||!global.connection_id||!caller)
   return {...stats,reason:"Verified outbound caller connection unavailable"};
 stats.enabled=true;
 const {data:rows,error}=await db.from("crm_booking_reminders")
  .select("id,dealership_id,appointment_id,due_at,created_at,dispatch_status,crm_appointments!inner(id,dealership_id,customer_name,mobile,appointment_at,booking_reference,status,pickup_address)")
  .eq("dealership_id",dealer).eq("status","due").eq("dispatch_status","not_requested")
  .lte("due_at",now.toISOString()).gte("created_at",activated).order("due_at",{ascending:true}).limit(5);
 if(error)return {...stats,reason:"Due reminder queue unavailable"};
 for(const row of rows??[]){
  const job=row as unknown as Due,book=job.crm_appointments;
  if(!book||book.status!=="confirmed"||book.dealership_id!==dealer||!book.booking_reference||!/^\d{5}$/.test(book.booking_reference)||new Date(book.appointment_at).getTime()<Date.now()+4*60*60_000){stats.blocked++;continue;}
  const mobile=normalizePhone(book.mobile);
  if(!mobile||!phonePattern.test(mobile)||(process.env.BOOKING_REMINDER_ROLLOUT!=="all"&&!allowlist.includes(mobile))){stats.blocked++;continue;}
  const [stop,customers,other]=await Promise.all([
   db.from("crm_contact_suppressions").select("id").eq("dealership_id",dealer).eq("mobile",mobile).limit(1),
   db.from("customers").select("do_not_call,consent_status").eq("dealership_id",dealer).eq("mobile",mobile).limit(2),
   db.from("crm_booking_reminders").select("id").eq("dealership_id",dealer).eq("dispatch_status","submitted").neq("id",job.id).limit(1)
  ]);
  if(stop.error||customers.error||other.error||stop.data?.length||customers.data?.some(x=>x.do_not_call||["declined","denied","revoked","withdrawn","opted_out","no","false","rejected"].includes(String(x.consent_status??"").toLowerCase()))){stats.blocked++;continue;}
  // Atomic single-winner claim; a retry never places a duplicate unverified phone call.
  const {data:claimed,error:claimError}=await db.from("crm_booking_reminders")
   .update({dispatch_status:"claimed",delivery_mode:"ai_call",dispatch_claimed_at:new Date().toISOString(),updated_at:new Date().toISOString()})
   .eq("id",job.id).eq("status","due").eq("dispatch_status","not_requested").select("id").maybeSingle();
  if(claimError||!claimed)continue;
  stats.claimed++;
  let providerCampaign="";
  try{
   const start=new Date(Math.ceil((Date.now()+6*60_000)/60_000)*60_000);
   const end=new Date(start.getTime()+90*60_000);
   if(timeInIst(end).clock>"18:00")throw Error("Outside approved calling window");
   const t=new Date(book.appointment_at),date=new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"long",year:"numeric"}).format(t);
   const time=new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",hour:"numeric",minute:"2-digit",hour12:true}).format(t);
   const isPickup=Boolean(book.pickup_address);
   const payload={
    name:("Booking Reminder "+book.booking_reference+" "+date).slice(0,120),
    description:"One confirmed Frontier MG Noida appointment reminder",
    app_config:{app_id:REMINDER_AGENT,app_version:REMINDER_AGENT_VERSION,app_type:"agent",attempts_per_second:1,
     connection_configs:[{connection_id:global.connection_id,phone_numbers:[caller],weight:1}],
     retry_config:sarvamRetryConfig({max_retries:0,retry_interval_minutes:60}),
     webhook_config:{webhook_id:process.env.SARVAM_STORED_WEBHOOK_ID}},
    start_timestamp:start.toISOString(),end_timestamp:end.toISOString(),
    allowed_schedule:{timezone:"Asia/Kolkata",allowed_start_time:"10:00",allowed_end_time:"18:00",allowed_days:WEEKDAYS}
   };
   const created=await sarvamPost(sarvamPath("campaigns"),payload);
   if(typeof created.campaign_id!=="string"||!created.campaign_id)throw Error("Unconfirmed campaign");
   providerCampaign=created.campaign_id;
   const linked=await db.from("crm_booking_reminders").update({sarvam_campaign_id:providerCampaign,dispatch_status:"campaign_created",updated_at:new Date().toISOString()}).eq("id",job.id).eq("dispatch_status","claimed");
   if(linked.error)throw Error("Campaign not linked in CRM");
   const cohort=await sarvamPost(sarvamPath("campaigns","/"+encodeURIComponent(providerCampaign)+"/cohorts/stream"),{
    name:("Reminder_"+book.booking_reference).slice(0,50),
    users:[{user_phone_number:mobile,app_variables:{
      customer_name:book.customer_name,reminder_appointment_date:date,reminder_appointment_time:time,
      reminder_kind:isPickup?"pickup and drop":"self visit",reminder_booking_reference:book.booking_reference,
      reminder_pickup_address:isPickup?book.pickup_address??"":"",reminder_driver_notice_confirmed:"FALSE",
      dealer_official_phone:process.env.BOOKING_REMINDER_OFFICIAL_PHONE??"",reminder_whatsapp_verified:"FALSE"
    }}]
   });
   const cohortId=typeof cohort.cohort_id==="string"?cohort.cohort_id:typeof cohort.id==="string"?cohort.id:"";
   if(!cohortId)throw Error("Unconfirmed recipient cohort");
   const saved=await db.from("crm_booking_reminders").update({sarvam_cohort_id:cohortId,dispatch_status:"submitted",dispatched_at:new Date().toISOString(),updated_at:new Date().toISOString()})
    .eq("id",job.id).eq("sarvam_campaign_id",providerCampaign).eq("dispatch_status","campaign_created");
   if(saved.error)throw Error("Dispatch state unavailable");
   stats.submitted++;
  }catch(e){
   stats.unknown++;
   await db.from("crm_booking_reminders").update({dispatch_status:"unknown",dispatch_error:safeError(e),updated_at:new Date().toISOString(),...(providerCampaign?{sarvam_campaign_id:providerCampaign}:{})}).eq("id",job.id).in("dispatch_status",["claimed","campaign_created"]);
  }
 }
 return stats;
}

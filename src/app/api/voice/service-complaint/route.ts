import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {randomUUID,timingSafeEqual} from "node:crypto";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const respond=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
function authorized(req:Request){
 const secret=process.env.VOICE_BOOKING_AGENT_KEY,provided=req.headers.get("x-agent-booking-key");
 if(!secret||secret.length<32||!provided)return false;
 const a=Buffer.from(secret),b=Buffer.from(provided);
 return a.length===b.length&&timingSafeEqual(a,b);
}
function db(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw new Error("CONFIG_UNAVAILABLE");
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
function ist(day:string,time:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
 const at=new Date(day+"T"+time+":00+05:30");
 if(!Number.isFinite(at.valueOf())||at<=new Date())return null;
 const fmt=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(at);
 const x=(k:string)=>fmt.find(t=>t.type===k)?.value;
 return x("year")+"-"+x("month")+"-"+x("day")===day&&x("hour")+":"+x("minute")===time?at.toISOString():null;
}
export async function POST(req:Request){
 if(!authorized(req))return respond({ok:false,error:"Unauthorized"},401);
 try{
  const dealer=process.env.VOICE_BOOKING_DEALERSHIP_ID,actor=process.env.VOICE_BOOKING_ACTOR_ID;
  if(!dealer||!actor)return respond({ok:false,error:"CRM not configured"},503);
  let data:Record<string,unknown>;
  try{data=await req.json() as Record<string,unknown>;}catch{return respond({ok:false,error:"INVALID_JSON"},400);}
  const name=str(data.customer_name),mobile=str(data.mobile),vehicle=str(data.vehicle_registration_number).toUpperCase().replace(/[^A-Z0-9]/g,"");
  const rawCategory=str(data.category),details=str(data.customer_allegation),priority=str(data.priority)||"medium";
  const category=rawCategory==="other"&&/(बार.?बार|दोबारा|repeated|multiple calls|reminder|फोन|फ़ोन|कॉल|call)/i.test(details)
   ?"repeated_service_reminders":rawCategory;
  const interactionId=str(data.source_interaction_id);
  const advisor=data.advisor_followup_requested!==false&&data.advisor_followup_requested!=="false";
  const day=str(data.callback_date),time=str(data.callback_time);
  if(!/^\+?[1-9][0-9]{7,14}$/.test(mobile)||name.length<2||name.length>150
   ||vehicle.length<5||vehicle.length>20||interactionId.length>150||!["service_quality","parts_not_replaced","staff_conduct","vehicle_damage","repeated_service_reminders","other"].includes(category)
   ||details.length<12||details.length>2000||!["low","medium","high"].includes(priority))
   return respond({ok:false,error:"INVALID_COMPLAINT_DETAILS"},422);
  if((day&&!time)||(!day&&time))return respond({ok:false,error:"INCOMPLETE_CALLBACK_TIME"},422);
  const at=day?ist(day,time):null;
  if(day&&!at)return respond({ok:false,error:"INVALID_CALLBACK_TIME"},422);
  // The database serializes the verified vehicle+topic, independent of LLM wording.
  // A new record gets a unique request key, while unresolved duplicates reuse the
  // existing case and append distinct attributed customer statements.
  const requestKey="v96-"+randomUUID();
  const {data:result,error}=await db().rpc("frontvox_upsert_service_complaint_v96",{
   p_dealership_id:dealer,p_created_by:actor,p_customer_name:name,p_mobile:mobile,
   p_vehicle_registration:vehicle,p_category:category,p_customer_statement:details,
   p_priority:priority,p_request_key:requestKey,p_source_interaction_id:interactionId||null,
   p_requested_at:at,p_need_advisor:advisor
  });
  if(error)return respond({ok:false,error:"COMPLAINT_NOT_SAVED",
   message:"CRM did not confirm the complaint. Do not say the complaint was recorded or invent a case number."},503);
  const row=Array.isArray(result)?result[0]:null;
  if(!row?.complaint_reference)return respond({ok:false,error:"COMPLAINT_NOT_CONFIRMED"},503);
  return respond({
   ok:true,complaint_registered:true,complaint_reference:row.complaint_reference,
   complaint_category:category,reused_case:row.reused_case===true,
   duplicate_request:row.reused_case===true,statement_added:row.statement_added===true,
   callback_recorded:row.callback_recorded===true,advisor_followup_requested:advisor,
   callback_requested_at:row.callback_recorded?at:null,
   message:"VERIFIED CRM CASE "+row.complaint_reference+
    (row.reused_case?" already existed; reused.":" created.")+
    " State this exact case reference to caller NOW. "+
    (row.callback_recorded?"Human follow-up is queued, not guaranteed at a fixed time.":"No callback recorded.")
  });
 }catch{return respond({ok:false,error:"COMPLAINT_UNAVAILABLE"},503);}
}

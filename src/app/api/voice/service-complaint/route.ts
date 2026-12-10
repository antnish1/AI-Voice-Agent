import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {createHash,timingSafeEqual} from "node:crypto";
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
  const category=str(data.category),details=str(data.customer_allegation),priority=str(data.priority)||"high";
  const advisor=data.advisor_followup_requested!==false&&data.advisor_followup_requested!=="false";
  const day=str(data.callback_date),time=str(data.callback_time);
  if(!/^\+?[1-9][0-9]{7,14}$/.test(mobile)||name.length<2||name.length>150
   ||vehicle.length>20||!["service_quality","parts_not_replaced","staff_conduct","vehicle_damage","other"].includes(category)
   ||details.length<12||details.length>2000||!["low","medium","high"].includes(priority))
   return respond({ok:false,error:"INVALID_COMPLAINT_DETAILS"},422);
  if((day&&!time)||(!day&&time))return respond({ok:false,error:"INCOMPLETE_CALLBACK_TIME"},422);
  const at=day?ist(day,time):null;
  if(day&&!at)return respond({ok:false,error:"INVALID_CALLBACK_TIME"},422);
  // Caller says what happened; we do not treat allegations as findings.
  const digest=createHash("sha256").update([dealer,mobile,vehicle,category,details.toLowerCase().replace(/\s+/g," "),new Date().toISOString().slice(0,10)].join("|")).digest("hex");
  const {data:result,error}=await db().rpc("frontvox_record_service_followup",{
   p_dealership_id:dealer,p_created_by:actor,p_customer_name:name,p_mobile:mobile,
   p_vehicle_registration:vehicle,p_category:category,p_details:details,p_priority:priority,
   p_request_key:digest,p_requested_at:at,p_need_advisor:advisor
  });
  if(error)return respond({ok:false,error:"COMPLAINT_NOT_SAVED",message:"Complaint was not recorded. Do not promise a registered case or callback."},503);
  const row=Array.isArray(result)?result[0]:null;
  if(!row?.complaint_reference)return respond({ok:false,error:"COMPLAINT_NOT_CONFIRMED"},503);
  return respond({ok:true,complaint_registered:true,complaint_reference:row.complaint_reference,
   advisor_followup_requested:advisor,callback_recorded:!!row.callback_id,
   callback_requested_at:row.callback_id?at:null,duplicate_request:row.duplicate_request===true,
   message:row.callback_id
    ?"CRM complaint and requested human advisor callback saved. Exact time is a preference, not a guaranteed outbound call."
    :"CRM complaint registered for team review. No scheduled callback was confirmed."});
 }catch{return respond({ok:false,error:"COMPLAINT_UNAVAILABLE"},503);}
}

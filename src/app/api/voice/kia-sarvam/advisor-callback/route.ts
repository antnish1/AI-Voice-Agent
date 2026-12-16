import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {timingSafeEqual} from "node:crypto";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const output=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const asText=(v:unknown)=>typeof v==="string"?v.trim():"";
const blockedConsent=new Set(["declined","denied","revoked","withdrawn","opted_out","no","false","rejected"]);
function authorized(req:Request){
 const key=process.env.VOICE_BOOKING_AGENT_KEY,got=req.headers.get("x-agent-booking-key");
 if(!key||key.length<32||!got)return false;
 const a=Buffer.from(key),b=Buffer.from(got);
 return a.length===b.length&&timingSafeEqual(a,b);
}
function failure(code:string,status=200){
 return output({ok:false,crm_success:false,callback_recorded:false,error_code:code,
  message_to_agent:"The KIA service team follow-up was NOT saved. Do not claim an advisor will contact the customer until CRM confirms it."},status);
}
/** KIA-only, authenticated human service callback. No date is required. */
export async function POST(req:Request){
 if(!authorized(req))return failure("UNAUTHORIZED",401);
 try{
  const dealer=process.env.VOICE_KIA_FOLLOWUP_DEALERSHIP_ID||"";
  const actor=process.env.VOICE_KIA_FOLLOWUP_ACTOR_ID||"";
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL||"";
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY||"";
  if(!/^[\da-f-]{36}$/i.test(dealer)||!/^[\da-f-]{36}$/i.test(actor)||!url||!key)return failure("KIA_CALLBACK_NOT_CONFIGURED");
  const b=await req.json() as Record<string,unknown>;
  const name=asText(b.customer_name),mobile=asText(b.mobile),reason=asText(b.reason);
  const department=asText(b.department)||"service_advisor";
  if(name.length<2||name.length>150||!(/^\+91[6-9]\d{9}$/).test(mobile))
   return failure("VERIFIED_CUSTOMER_PHONE_REQUIRED");
  if(reason.length<8||reason.length>1200||!["service_advisor","service_manager"].includes(department))
   return failure("INVALID_CALLBACK_DETAILS");
  // A requested date/time is optional; NEVER fabricate an exact appointment.
  const date=asText(b.callback_date),time=asText(b.callback_time);
  if(Boolean(date)!==Boolean(time))return failure("INCOMPLETE_CALLBACK_TIME");
  let preferredAt:string|null=null;
  if(date){
   if(!/^\d{4}-\d\d-\d\d$/.test(date)||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))
    return failure("INVALID_CALLBACK_TIME");
   const at=new Date(date+"T"+time+":00+05:30");
   if(!Number.isFinite(at.getTime())||at<=new Date()||
      ((parts)=>{const get=(k:string)=>parts.find(p=>p.type===k)?.value||"";return get("year")+"-"+get("month")+"-"+get("day")!==date||get("hour")+":"+get("minute")!==time;})(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(at)))
    return failure("INVALID_CALLBACK_TIME");
   preferredAt=at.toISOString();
  }
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const [d,a,c,s]=await Promise.all([
   db.from("dealerships").select("name,is_active").eq("id",dealer).maybeSingle(),
   db.from("memberships").select("user_id").eq("dealership_id",dealer).eq("user_id",actor).maybeSingle(),
   db.from("customers").select("id,do_not_call,consent_status").eq("dealership_id",dealer)
    .in("mobile",[mobile,mobile.slice(1),mobile.slice(3)]).limit(10),
   db.from("crm_contact_suppressions").select("id").eq("dealership_id",dealer)
    .in("mobile",[mobile,mobile.slice(1),mobile.slice(3)]).limit(1)
  ]);
  if(d.error||!d.data?.is_active||!/kia/i.test(d.data.name||"")||a.error||!a.data)return failure("KIA_TENANT_NOT_VERIFIED");
  if(c.error||s.error)return failure("CUSTOMER_VERIFICATION_UNAVAILABLE");
  if(s.data?.length||c.data?.some(x=>x.do_not_call||blockedConsent.has(String(x.consent_status).toLowerCase())))
   return failure("CUSTOMER_DO_NOT_CALL");
  // Campaign customer rows can be retired without cancelling a real KIA service
  // booking. A confirmed booking for this exact dealership, phone AND name
  // also establishes the CRM identity required for a service-team callback.
  if(!c.data?.length){
   const bookings=await db.from("crm_appointments")
    .select("id,customer_name,mobile,status")
    .eq("dealership_id",dealer)
    .in("mobile",[mobile,mobile.slice(1),mobile.slice(3)])
    .eq("status","confirmed")
    .gte("created_at",new Date(Date.now()-90*86400000).toISOString())
    .order("created_at",{ascending:false}).limit(20);
   if(bookings.error)return failure("CUSTOMER_VERIFICATION_UNAVAILABLE");
   const matchingBooking=(bookings.data||[]).some(x=>asText(x.customer_name).toLocaleLowerCase("en-IN")===name.toLocaleLowerCase("en-IN"));
   if(!matchingBooking)return failure("KIA_CUSTOMER_NOT_VERIFIED");
  }
  const prefix="KIA voice service advisor request ["+department+"]: ";
  const note=(prefix+(preferredAt?"Customer requested "+date+" "+time+" IST. ":"No exact callback date/time agreed. ")+reason).slice(0,2000);
  // Duplicate service-team handoff for the same number, department and context
  // within 24 hours returns existing task, rather than silently creating many.
  const existing=await db.from("crm_callbacks").select("id,notes,preferred_callback_at,status")
   .eq("dealership_id",dealer).eq("mobile",mobile).eq("callback_mode","human")
   .in("status",["pending","scheduled","in_progress"])
   .gte("created_at",new Date(Date.now()-24*3600000).toISOString()).order("created_at",{ascending:false}).limit(50);
  if(existing.error)return failure("CALLBACK_LOOKUP_FAILED");
  const prior=(existing.data||[]).find(x=>x.notes===note);
  if(prior){
   return output({ok:true,crm_success:true,callback_recorded:true,callback_id:prior.id,
    duplicate_request:true,preferred_callback_at:prior.preferred_callback_at||null,
    message_to_agent:"This KIA service-team task is already saved. Do not promise a call time that was not agreed."});
  }
  const inserted=await db.from("crm_callbacks").insert({
   dealership_id:dealer,created_by:actor,customer_name:name,mobile,
   status:"pending",priority:"high",requested_at:new Date().toISOString(),
   preferred_callback_at:preferredAt,notes:note,source:"manual",
   callback_mode:"human",ai_dispatch_status:"none"
  }).select("id").single();
  if(inserted.error||!inserted.data)return failure("CALLBACK_NOT_SAVED");
  return output({ok:true,crm_success:true,callback_recorded:true,callback_id:inserted.data.id,
   preferred_callback_at:preferredAt,message_to_agent:"KIA staff callback task saved in CRM. No appointment or specific callback time is guaranteed."});
 }catch{return failure("CALLBACK_UNAVAILABLE");}
}

import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {timingSafeEqual} from "node:crypto";
import {callbackCaseReference,matchingCallbackTask} from "@/lib/callback-integrity";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const out=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const departments=["service_advisor","service_manager","parts_manager","general_manager"];
function authorized(request:Request){
 const secret=process.env.VOICE_BOOKING_AGENT_KEY,key=request.headers.get("x-agent-booking-key");
 if(!secret||secret.length<32||!key)return false;
 const a=Buffer.from(secret),b=Buffer.from(key);
 return a.length===b.length&&timingSafeEqual(a,b);
}
function futureIst(day:string,time:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
 const d=new Date(day+"T"+time+":00+05:30");
 if(!Number.isFinite(d.getTime())||d<=new Date())return null;
 const f=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(d);
 const get=(x:string)=>f.find(p=>p.type===x)?.value;
 return get("year")+"-"+get("month")+"-"+get("day")===day&&get("hour")+":"+get("minute")===time?d.toISOString():null;
}
export async function POST(request:Request){
 if(!authorized(request))return out({ok:false,error:"UNAUTHORIZED"},401);
 try{
  const dealership=process.env.VOICE_BOOKING_DEALERSHIP_ID,actor=process.env.VOICE_BOOKING_ACTOR_ID;
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!dealership||!actor||!url||!key)return out({ok:false,error:"CRM_NOT_CONFIGURED"},503);
  const body=await request.json() as Record<string,unknown>;
  const name=str(body.customer_name),mobile=str(body.mobile),reason=str(body.reason);
  const date=str(body.callback_date),time=str(body.callback_time);
  const department=str(body.department)||"service_advisor";
  if(name.length<2||name.length>150||!/^\+?[1-9][0-9]{7,14}$/.test(mobile)
   ||reason.length<8||reason.length>1500||!departments.includes(department))
   return out({ok:false,error:"INVALID_CALLBACK_DETAILS"},422);
  if(Boolean(date)!==Boolean(time))return out({ok:false,error:"INCOMPLETE_CALLBACK_TIME"},422);
  const at=date?futureIst(date,time):null;
  if(date&&!at)return out({ok:false,error:"INVALID_CALLBACK_TIME"},422);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const prefix="Voice advisor request ["+department+"]: ";
  const reference=callbackCaseReference(reason);
  // Short public case references must resolve to the SAME canonical CRM case
  // before de-duplicating staff callbacks. Never match a different vehicle
  // or create an orphaned callback for an invented Cxxxxx identifier.
  let canonicalReference=reference;
  if(reference&&/^C[0-9]{5}$/.test(reference)){
   const {data:caseRow,error:caseError}=await db.from("crm_service_complaints")
    .select("reference").eq("dealership_id",dealership)
    .eq("mobile",mobile).eq("short_reference",reference).maybeSingle();
   if(caseError||!caseRow)return out({ok:false,error:"CALLBACK_CASE_NOT_VERIFIED"},422);
   canonicalReference=caseRow.reference;
  }
  const canonicalReason=reference&&canonicalReference
   ?reason.replace(new RegExp("\\b"+reference+"\\b","i"),canonicalReference)
   :reason;
  // Match an existing unresolved staff task by case reference AND caller. The
  // original generic complaint callback can be upgraded to manager follow-up;
  // a different complaint or department must not be silently absorbed.
  const {data:existing,error:readError}=await db.from("crm_callbacks")
   .select("id,requested_at,preferred_callback_at,notes,status")
   .eq("dealership_id",dealership).eq("mobile",mobile).eq("callback_mode","human")
   .in("status",["pending","scheduled","in_progress"])
   .gte("created_at",new Date(Date.now()-24*3600000).toISOString())
   .order("created_at",{ascending:false}).limit(40);
  if(readError)return out({ok:false,error:"CALLBACK_LOOKUP_FAILED"},503);
  const prior=(existing||[]).find(x=>matchingCallbackTask(x.notes,prefix,canonicalReason,canonicalReference));
  if(prior){
   if(at&&prior.preferred_callback_at&&prior.preferred_callback_at!==at)
    return out({ok:false,callback_recorded:true,callback_id:prior.id,
     error:"EXISTING_CALLBACK_TIME_CHANGE_REQUIRES_REVIEW",
     message:"An existing callback has a different preferred time; staff must review it. No second callback was created."},409);
   if(at&&!prior.preferred_callback_at){
    if(prior.status==="in_progress")
     return out({ok:false,error:"CALLBACK_ALREADY_IN_PROGRESS",message:"Human callback already in progress; time cannot be changed."},409);
    const notes=(prefix+"Customer preferred callback date/time requested. "+canonicalReason).slice(0,2000);
    const {data:updated,error:updateError}=await db.from("crm_callbacks")
     .update({requested_at:at,preferred_callback_at:at,notes,
       priority:department==="general_manager"||department==="service_manager"?"high":"medium"})
     .eq("id",prior.id).eq("dealership_id",dealership).eq("mobile",mobile)
     .eq("callback_mode","human").in("status",["pending","scheduled"])
     .is("preferred_callback_at",null).select("id").maybeSingle();
    if(updateError)return out({ok:false,error:"CALLBACK_TIME_NOT_SAVED"},503);
    if(!updated)return out({ok:false,error:"CALLBACK_TIME_CONFLICT"},409);
    return out({ok:true,callback_recorded:true,callback_id:prior.id,duplicate_request:true,
     preferred_time_set:true,preferred_callback_at:at,requested_at:at,callback_mode:"human",
     delivery_guaranteed:false,
     message:"Existing human callback was updated with the customer's preferred time. This is NOT a guaranteed completed call."});
   }
   return out({ok:true,callback_recorded:true,callback_id:prior.id,duplicate_request:true,
    preferred_time_set:!!prior.preferred_callback_at,preferred_callback_at:prior.preferred_callback_at??null,requested_at:prior.preferred_callback_at??null,
    callback_mode:"human",delivery_guaranteed:false,
    message:"Existing unresolved human callback retained. If no preferred time is present, the timing is NOT arranged."});
  }
  const notes=(prefix+(at?"Customer preferred callback date/time requested. ":"No specific callback time agreed; ask staff to arrange. ")+canonicalReason).slice(0,2000);
  const {data:record,error}=await db.from("crm_callbacks").insert({
   dealership_id:dealership,customer_name:name,mobile,requested_at:at??new Date().toISOString(),
   preferred_callback_at:at,
   status:"pending",priority:department==="general_manager"||department==="service_manager"?"high":"medium",
   notes,source:"manual",created_by:actor,callback_mode:"human"
  }).select("id").single();
  if(error||!record)return out({ok:false,error:"CALLBACK_NOT_SAVED"},503);
  return out({ok:true,callback_recorded:true,callback_id:record.id,preferred_callback_at:at,
   preferred_time_set:!!at,requested_at:at,callback_mode:"human",delivery_guaranteed:false,
   message:at?"Human callback request saved with preferred time; actual staff call is NOT guaranteed.":"Human callback request saved; time must still be arranged with staff."});
 }catch{return out({ok:false,error:"CALLBACK_UNAVAILABLE"},503);}
}

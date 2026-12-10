import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {timingSafeEqual} from "node:crypto";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const out=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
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
 if(!authorized(request))return out({ok:false,error:"Unauthorized"},401);
 try{
  const dealership=process.env.VOICE_BOOKING_DEALERSHIP_ID,actor=process.env.VOICE_BOOKING_ACTOR_ID;
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!dealership||!actor||!url||!key)return out({ok:false,error:"CRM_NOT_CONFIGURED"},503);
  const body=await request.json() as Record<string,unknown>;
  const name=str(body.customer_name),mobile=str(body.mobile),reason=str(body.reason);
  const date=str(body.callback_date),time=str(body.callback_time);
  const department=str(body.department)||"service_advisor";
  if(name.length<2||name.length>150||!/^\+?[1-9][0-9]{7,14}$/.test(mobile)
   ||reason.length<8||reason.length>1500||!["service_advisor","service_manager","parts_manager","general_manager"].includes(department))
   return out({ok:false,error:"INVALID_CALLBACK_DETAILS"},422);
  if(Boolean(date)!==Boolean(time))return out({ok:false,error:"INCOMPLETE_CALLBACK_TIME"},422);
  const at=date?futureIst(date,time):null;
  if(date&&!at)return out({ok:false,error:"INVALID_CALLBACK_TIME"},422);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const prefix="Voice advisor request ["+department+"]: ";
  // Pending duplicate requests for the same caller/department/reason within a day
  // are reused, avoiding repeated call handling generating multiple callbacks.
  const {data:existing,error:readError}=await db.from("crm_callbacks")
   .select("id,requested_at").eq("dealership_id",dealership).eq("mobile",mobile)
   .in("status",["pending","scheduled","in_progress"])
   .gte("created_at",new Date(Date.now()-24*3600000).toISOString())
   .order("created_at",{ascending:false}).limit(40);
  if(readError)return out({ok:false,error:"CALLBACK_LOOKUP_FAILED"},503);
  const prior=(existing||[]).find(x=>!at||x.requested_at===at);
  // Do NOT re-use merely by phone: the caller might request multiple distinct
  // departmental follow-ups. The DB dedupe check must include notes below.
  if(prior){
   const {data:details}=await db.from("crm_callbacks").select("notes")
     .eq("id",prior.id).eq("dealership_id",dealership).maybeSingle();
   if(details?.notes?.startsWith(prefix)&&details.notes.includes(reason.slice(0,100)))
     return out({ok:true,callback_recorded:true,callback_id:prior.id,duplicate_request:true,requested_at:prior.requested_at,
      message:"Existing human callback request retained; time is a preference, not guaranteed dispatch."});
  }
  const notes=(prefix+(at?"Customer preferred callback date/time requested. ":"No specific callback time agreed; ask staff to arrange. ")+reason).slice(0,2000);
  const {data:record,error}=await db.from("crm_callbacks").insert({
   dealership_id:dealership,customer_name:name,mobile,requested_at:at??new Date().toISOString(),
   status:"pending",priority:department==="general_manager"||department==="service_manager"?"high":"medium",
   notes,source:"manual",created_by:actor,callback_mode:"human"
  }).select("id,requested_at").single();
  if(error||!record)return out({ok:false,error:"CALLBACK_NOT_SAVED"},503);
  return out({ok:true,callback_recorded:true,callback_id:record.id,requested_at:at,preferred_time_set:!!at,
   message:at?"Human advisor callback request registered at preferred time. Timing is not a guaranteed completed call.":"Human advisor callback request registered with time to be arranged. No fixed callback time promised."});
 }catch{return out({ok:false,error:"CALLBACK_UNAVAILABLE"},503);}
}

import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {createHash,timingSafeEqual} from "node:crypto";
import {hindiDate,hindiTime} from "@/lib/kajal-hindi-speech";
import {withinBusinessHours,weekdayIST} from "@/lib/voice-booking-hours";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const response=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const str=(x:unknown)=>typeof x==="string"?x.trim():"";
const yes=(v:unknown)=>v===true||(typeof v==="string"&&v.trim().toLowerCase()==="true");
function authorized(req:Request){
 const key=process.env.VOICE_BOOKING_AGENT_KEY,supplied=req.headers.get("x-agent-booking-key");
 if(!key||key.length<32||!supplied)return false;
 const a=Buffer.from(key),b=Buffer.from(supplied);
 return a.length===b.length&&timingSafeEqual(a,b);
}
function timestamp(day:string,time:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
 const d=new Date(day+"T"+time+":00+05:30");
 if(!Number.isFinite(d.getTime())||d.getTime()<=Date.now())return null;
 const fmt=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(d);
 const part=(key:string)=>fmt.find(p=>p.type===key)?.value;
 return part("year")+"-"+part("month")+"-"+part("day")===day&&part("hour")+":"+part("minute")===time?d.toISOString():null;
}
function completeAddress(p:string,l:string,c:string){
 if(p.length<1||p.length>150||l.length<4||l.length>180||c.length<3||c.length>90)return null;
 if(/^(?:sector|locality|area|city|noida)\b/i.test(p))return null;
 return [p,l,c].join(", ");
}
export async function POST(req:Request){
 if(!authorized(req))return response({ok:false,error:"Unauthorized"},401);
 try{
  const dealer=process.env.VOICE_BOOKING_DEALERSHIP_ID,actor=process.env.VOICE_BOOKING_ACTOR_ID;
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!dealer||!actor||!url||!key)return response({ok:false,error:"Configuration unavailable"},503);
  const data=await req.json() as Record<string,unknown>;
  const ref=str(data.booking_reference),mobile=str(data.mobile);
  const vehicle=str(data.vehicle_registration_number).toUpperCase().replace(/[^A-Z0-9]/g,"");
  const at=timestamp(str(data.appointment_date),str(data.appointment_time));
  const approval=str(data.customer_approval_statement);
  if(!/^\d{4,30}$/.test(ref)||!/^\+?[1-9][0-9]{7,14}$/.test(mobile)
   ||!vehicle.match(/^[A-Z0-9]{5,20}$/)||!at)
   return response({ok:false,error:"INVALID_RESCHEDULE_INPUT"},422);
  if(!yes(data.customer_approved)||!/(?:\b(?:yes|confirm|go ahead|reschedule|change it|haan|hanji)\b|हाँ|हां|जी हाँ|कन्फर्म|बदल|कर दीजिए|कर दो)/i.test(approval))
   return response({ok:false,error:"RESCHEDULE_APPROVAL_REQUIRED",message:"Ask for explicit consent to change the existing booking reference, date and time."},422);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:old,error:readError}=await db.from("crm_appointments")
   .select("booking_reference,mobile,pickup_address,drop_address,vehicle_registration_number,status")
   .eq("dealership_id",dealer).eq("booking_reference",ref).maybeSingle();
  if(readError||!old||old.status!=="confirmed"||old.mobile!==mobile||
    str(old.vehicle_registration_number).toUpperCase().replace(/[^A-Z0-9]/g,"")!==vehicle)
   return response({ok:false,error:"BOOKING_NOT_FOUND",message:"Unable to locate this confirmed appointment for rescheduling."},409);
  const kind=old.pickup_address?"pickup":"service";
  const time=str(data.appointment_time),date=str(data.appointment_date);
  if(!withinBusinessHours(kind,time))
   return response({ok:false,error:"OUTSIDE_OPERATING_HOURS",message:kind==="pickup"?
    "Vehicle pickup is from 8 AM through 6 PM IST. Please choose a time in this window.":
    "Workshop service arrivals are from 9 AM through 6 PM IST. Please choose a time in this window."},422);
  const requestedWeekday=str(data.customer_requested_weekday).toLowerCase();
  if(requestedWeekday&&requestedWeekday!==weekdayIST(date).toLowerCase())
   return response({ok:false,error:"WEEKDAY_DATE_MISMATCH",correct_weekday:weekdayIST(date),
    message:"The spoken weekday does not match the proposed date; confirm the calendar date before rescheduling."},422);
  let pickup:string|null=null,drop:string|null=null;
  if(old.pickup_address){
   pickup=completeAddress(str(data.pickup_premise),str(data.pickup_locality),str(data.pickup_city));
   if(!pickup)return response({ok:false,error:"COMPLETE_PICKUP_ADDRESS_REQUIRED"},422);
   drop=yes(data.drop_same_as_pickup_confirmed)?pickup:completeAddress(str(data.drop_premise),str(data.drop_locality),str(data.drop_city));
   if(!drop)return response({ok:false,error:"COMPLETE_DROP_ADDRESS_REQUIRED"},422);
  }
  const requestKey=createHash("sha256").update([dealer,mobile,vehicle,at,ref,"reschedule"].join("|")).digest("hex");
  const {data:result,error}=await db.rpc("frontvox_reschedule_vehicle_appointment",{
   p_dealership_id:dealer,p_created_by:actor,p_booking_reference:ref,p_mobile:mobile,
   p_vehicle_registration:vehicle,p_slot_at:at,p_pickup_address:pickup,
   p_drop_address:drop,p_notes:str(data.notes).slice(0,900),p_request_key:requestKey
  });
  if(error){
   const reason=error.message.match(/VEHICLE_ACTIVE_BOOKING_EXISTS|RESCHEDULE_BOOKING_NOT_FOUND_OR_MISMATCH|BOOKING_REQUEST_CONFLICT/)?.[0]??"RESCHEDULE_FAILED";
   return response({ok:false,error:reason,message:"The existing appointment could not be rescheduled. Do not claim the date changed."},409);
  }
  const saved=Array.isArray(result)?result[0]:null;
  if(!saved||saved.appointment_status!=="confirmed"||saved.booking_reference!==ref)
   return response({ok:false,error:"RESCHEDULE_NOT_CONFIRMED"},503);
  return response({ok:true,rescheduled:true,booking_reference:ref,appointment_at:at,
   unchanged:saved.unchanged===true,appointment_spoken_hindi:hindiDate(str(data.appointment_date))+" "+hindiTime(str(data.appointment_time)),message:"Existing CRM appointment rescheduled. Original reference retained."});
 }catch{return response({ok:false,error:"RESCHEDULE_UNAVAILABLE"},503);}
}

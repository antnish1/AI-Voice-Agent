import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {createHash,timingSafeEqual} from "node:crypto";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
const text=(v:unknown)=>typeof v==="string"?v.trim():"";
const phone=/^[+]?[1-9][0-9]{7,14}$/;
const datePattern=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const timePattern=/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
function authorized(request:Request){
 const expected=process.env.VOICE_BOOKING_AGENT_KEY;
 const supplied=request.headers.get("x-agent-booking-key");
 if(!expected||expected.length<32||!supplied)return false;
 const a=Buffer.from(expected),b=Buffer.from(supplied);
 return a.length===b.length&&timingSafeEqual(a,b);
}
function db(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw new Error("BOOKING_DATABASE_NOT_CONFIGURED");
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
function configured(){
 const dealership=process.env.VOICE_BOOKING_DEALERSHIP_ID;
 const actor=process.env.VOICE_BOOKING_ACTOR_ID;
 if(!dealership||!actor||!/^[0-9a-f-]{36}$/i.test(dealership)||!/^[0-9a-f-]{36}$/i.test(actor))throw new Error("BOOKING_ACTOR_NOT_CONFIGURED");
 return {dealership,actor};
}
function istTimestamp(date:string,time:string){
 if(!datePattern.test(date)||!timePattern.test(time))return null;
 const value=new Date(date+"T"+time+":00+05:30");
 if(!Number.isFinite(value.getTime()))return null;
 const rendered=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(value);
 const field=(k:string)=>rendered.find(p=>p.type===k)?.value;
 if(field("year")+"-"+field("month")+"-"+field("day")!==date||field("hour")+":"+field("minute")!==time)return null;
 const delta=value.getTime()-Date.now();
 if(delta<120000||delta>90*86400000)return null;
 return value.toISOString();
}
export async function GET(request:Request){
 if(!authorized(request))return reply({ok:false,error:"Unauthorized"},401);
 try{
  const {dealership}=configured(),admin=db();
  const url=new URL(request.url),kind=text(url.searchParams.get("kind"))||"service";
  if(!["service","pickup"].includes(kind))return reply({ok:false,error:"Invalid booking type"},400);
  const refreshed=await admin.rpc("frontier_generate_booking_slots",{p_dealership_id:dealership,p_force:false});
  if(refreshed.error)throw refreshed.error;
  const target=text(url.searchParams.get("date"));
  let from=new Date(),end=new Date(from.getTime()+14*86400000);
  if(target){
   if(!datePattern.test(target))return reply({ok:false,error:"INVALID_DATE"},400);
   const at=new Date(target+"T00:00:00+05:30");
   const dateFormat=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"});
   const istToday=dateFormat.format(new Date());
   const diff=(Date.parse(target+"T00:00:00Z")-Date.parse(istToday+"T00:00:00Z"))/86400000;
   if(!Number.isFinite(at.getTime())||dateFormat.format(at)!==target||diff<0||diff>=30)
    return reply({ok:false,error:"DATE_OUT_OF_WINDOW"},400);
   from=at;end=new Date(at.getTime()+86400000);
  }
  const {data:slots,error}=await admin.from("crm_booking_slots").select("id,slot_at,kind,capacity")
   .eq("dealership_id",dealership).eq("kind",kind).eq("enabled",true)
   .gte("slot_at",from.toISOString()).lt("slot_at",end.toISOString()).order("slot_at").limit(1000);
  if(error)throw error;
  const ids=(slots??[]).map(s=>s.id);
  const used=ids.length?await admin.from("crm_appointments").select("booking_slot_id").in("booking_slot_id",ids).eq("status","confirmed"):null;
  if(used?.error)throw used.error;
  const {data:closed,error:closedError}=await admin.from("crm_booking_blackouts").select("day,kind")
   .eq("dealership_id",dealership).gte("day",from.toISOString().slice(0,10))
   .lte("day",end.toISOString().slice(0,10));
  if(closedError)throw closedError;
  const closedDays=new Set((closed??[]).filter(b=>b.kind==="all"||b.kind===kind).map(b=>b.day));
  const dayInIndia=(stamp:string)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(stamp));
  const counts=new Map<string,number>();for(const r of used?.data??[])counts.set(r.booking_slot_id,(counts.get(r.booking_slot_id)??0)+1);
  const open=(slots??[]).filter(s=>!closedDays.has(dayInIndia(s.slot_at))&&(counts.get(s.id)??0)<s.capacity)
   .map(s=>({slot_at:s.slot_at,kind:s.kind,places_left:s.capacity-(counts.get(s.id)??0)}));
  return reply({ok:true,timezone:"Asia/Kolkata",slots:open});
 }catch{return reply({ok:false,error:"Slot lookup unavailable"},503);}
}
export async function POST(request:Request){
 if(!authorized(request))return reply({ok:false,booked:false,error:"Unauthorized"},401);
 try{
  const {dealership,actor}=configured(),admin=db();
  const input=await request.json() as Record<string,unknown>;
  const name=text(input.customer_name),mobile=text(input.mobile);
  const date=text(input.appointment_date),time=text(input.appointment_time);
  const kind=text(input.kind)||"service",notes=text(input.notes).slice(0,1800);
  const pickupAddress=text(input.pickup_address),dropAddress=text(input.drop_address);
  const timestamp=istTimestamp(date,time);
  if(input.customer_approved!==true||name.length<2||name.length>150||!phone.test(mobile)||!timestamp||!["service","pickup"].includes(kind)||
   (kind==="pickup"&&(pickupAddress.length<5||dropAddress.length<5||pickupAddress.length>500||dropAddress.length>500)))
   return reply({ok:false,booked:false,error:"CUSTOMER_DETAILS_OR_APPROVAL_REQUIRED",message:"An exact future date, time, customer approval and complete pickup/drop address (if requested) are required."},400);
  const refreshed=await admin.rpc("frontier_generate_booking_slots",{p_dealership_id:dealership,p_force:false});
  if(refreshed.error)throw refreshed.error;
  const requestKey=createHash("sha256").update([dealership,mobile,timestamp,kind].join("|")).digest("hex");
  const {data,error}=await admin.rpc("frontier_reserve_appointment",{
   p_dealership_id:dealership,p_created_by:actor,p_customer_name:name,p_mobile:mobile,
   p_slot_at:timestamp,p_kind:kind,p_pickup_address:pickupAddress||null,p_drop_address:dropAddress||null,
   p_notes:notes,p_request_key:requestKey,p_source:"voice_agent"
  });
  if(error){
   const reason=(error.message||"").match(/SLOT_UNAVAILABLE|SLOT_FULL|DAY_CLOSED|CUSTOMER_ALREADY_BOOKED|BOOKING_REQUEST_CONFLICT|PICKUP_ADDRESS_REQUIRED|INVALID_BOOKING_INPUT/)?.[0]??"BOOKING_UNAVAILABLE";
   return reply({ok:false,booked:false,error:reason,message:"The appointment was not booked. Please offer an available alternative or arrange a team follow-up."},409);
  }
  const record=Array.isArray(data)?data[0]:null;
  if(!record?.booking_reference||record.appointment_status!=="confirmed")return reply({ok:false,booked:false,error:"NO_BOOKING_CONFIRMATION"},503);
  return reply({ok:true,booked:true,booking_reference:record.booking_reference,appointment_id:record.appointment_id,appointment_at:timestamp,kind,duplicate_request:record.duplicate_request===true,message:"Confirmed appointment saved in Frontier CRM."});
 }catch{return reply({ok:false,booked:false,error:"BOOKING_UNAVAILABLE",message:"The appointment was not booked; please arrange a team follow-up."},503);}
}

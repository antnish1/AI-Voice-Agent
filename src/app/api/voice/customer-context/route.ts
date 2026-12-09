import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {timingSafeEqual} from "node:crypto";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const noCache={"Cache-Control":"private, no-store"};
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:noCache});
const str=(s:unknown)=>typeof s==="string"?s.trim():"";
const norm=(s:string)=>s.toUpperCase().replace(/[^A-Z0-9]/g,"");
const normalizePhone=(s:string)=>s.replace(/[^0-9]/g,"").slice(-10);
function allowed(r:Request){
 const key=process.env.VOICE_BOOKING_AGENT_KEY, supplied=r.headers.get("x-agent-booking-key");
 if(!key||key.length<32||!supplied)return false;
 const a=Buffer.from(key),b=Buffer.from(supplied);
 return a.length===b.length&&timingSafeEqual(a,b);
}
function admin(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw new Error("Database unavailable");
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
export async function GET(request:Request){
 if(!allowed(request))return reply({ok:false,error:"Unauthorized"},401);
 const u=new URL(request.url);
 const phone=str(u.searchParams.get("mobile")),name=str(u.searchParams.get("customer_name")).toLowerCase(),registration=norm(str(u.searchParams.get("vehicle_registration")));
 const dealer=process.env.VOICE_BOOKING_DEALERSHIP_ID;
 if(!dealer)return reply({ok:false,error:"Dealership not configured"},503);
 if(!/^\+?[1-9][0-9]{7,14}$/.test(phone)||registration.length<5||registration.length>20||name.length<2||name.length>150)
  return reply({ok:false,error:"Customer mobile, name and vehicle registration are required"},422);
 try{
  const db=admin(),digits=normalizePhone(phone);
  // Lookup by caller's authorised dealership and phone; exact vehicle identity
  // always takes priority over fuzzy household/mobile evidence.
  const [{data:appointments,error:bookingError},{data:calls,error:callError},{data:prospects,error:prospectError}]=await Promise.all([
   db.from("crm_appointments").select("id,booking_reference,customer_name,mobile,vehicle_registration_number,appointment_at,purpose,status,pickup_address,drop_address,notes")
    .eq("dealership_id",dealer).eq("mobile",phone).in("status",["confirmed","pending"]).order("appointment_at",{ascending:true}).limit(150),
   db.from("voice_call_records").select("started_at,attempted_at,status,output_variables,dialed_number,duration_seconds")
    .eq("dealership_id",dealer).eq("dialed_number",phone).order("last_synced_at",{ascending:false}).limit(100),
   db.from("campaign_prospects").select("customer_name,mobile,registration_number,call_summary,interest,follow_up_at,updated_at")
    .eq("dealership_id",dealer).eq("mobile",phone).order("updated_at",{ascending:false}).limit(100)
  ]);
  if(bookingError||callError||prospectError)return reply({ok:false,error:"CRM context temporarily unavailable"},503);
  const now=Date.now(),samePhone=(v:string)=>normalizePhone(v)===digits;
  const relevant=(appointments??[]).filter(a=>samePhone(a.mobile) && new Date(a.appointment_at).getTime()>now-12*3600000);
  const exact=relevant.filter(a=>norm(a.vehicle_registration_number??"")===registration);
  const possible=relevant.filter(a=>!a.vehicle_registration_number&&a.customer_name.trim().toLowerCase()===name);
  const shape=(a:(typeof relevant)[number])=>({
   booking_reference:a.booking_reference,appointment_at:a.appointment_at,kind:a.pickup_address?"pickup":"service",
   status:a.status,pickup_address:a.pickup_address,
   vehicle_verified:!!a.vehicle_registration_number
  });
  const history=(calls??[]).filter(c=>{
   if(!c.dialed_number||!samePhone(c.dialed_number))return false;
   const o=c.output_variables as Record<string,unknown>|null;
   const vehicle=norm(str(o?.vehicle_registration_number));
   if(vehicle)return vehicle===registration;
   return str(o?.customer_name).toLowerCase()===name;
  }).slice(0,5).map(c=>{
   const o=c.output_variables as Record<string,unknown>|null;
   return {at:c.started_at??c.attempted_at,status:c.status,duration_seconds:c.duration_seconds,
    summary:str(o?.call_summary).slice(0,550),next_action:str(o?.next_action).slice(0,120),
    history_source:"crm_synced_call"};
  });
  const prospectHistory=(prospects??[]).filter(p=>samePhone(p.mobile)&&norm(p.registration_number??"")===registration)
   .slice(0,3).map(p=>({at:p.updated_at,status:p.interest??"unknown",
     summary:str(p.call_summary).slice(0,550),next_action:p.follow_up_at??null,
     history_source:"campaign_prospect"}));
  return reply({ok:true,vehicle_registration:registration,
   active_bookings:exact.slice(0,12).map(shape),
   possible_legacy_bookings:possible.slice(0,12).map(shape),
   recent_calls:[...history,...prospectHistory].sort((a,b)=>Date.parse(b.at??"")-Date.parse(a.at??"")).slice(0,6),
   action_guidance:exact.length
    ?"Existing confirmed booking for this vehicle: tell customer the date and reference; offer keep/reschedule. Do not create a new booking without explicit separate-service confirmation."
    :possible.length
    ?"Legacy booking under the same customer and phone lacks a verified vehicle link: mention possible booking and ask which vehicle it belongs to before proceeding."
    :"No confirmed vehicle-linked booking found. Confirm exact pickup details and consent before creating.",
   verification_note:"CRM booking table is authoritative. Call summaries may be incomplete or not yet synchronized. Legacy phone/name matches are not proof of vehicle identity."});
 }catch{return reply({ok:false,error:"CRM context unavailable"},503);}
}

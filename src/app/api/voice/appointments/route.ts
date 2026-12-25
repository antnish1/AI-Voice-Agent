import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {createHash,timingSafeEqual} from "node:crypto";
import {BOOKING_HOURS_DESCRIPTION,openTime,withinBusinessHours,weekdayIST} from "@/lib/voice-booking-hours";
import {hindiDate,hindiTime} from "@/lib/kajal-hindi-speech";
import {assemblePickupAddress} from "@/lib/voice-pickup-address";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
const text=(v:unknown)=>typeof v==="string"?v.trim():"";
const phone=/^[+]?[1-9][0-9]{7,14}$/;
const datePattern=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const timePattern=/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
const registration=(s:string)=>s.toUpperCase().replace(/[^A-Z0-9]/g,"");

const bool=(v:unknown)=>v===true||(typeof v==="string"&&v.toLowerCase().trim()==="true");
const hasExplicitApproval=(s:string)=>/(?:\b(?:yes|confirm|book it|go ahead|please book|please confirm|haan|hanji)\b|हाँ|हां|जी हाँ|जी हां|कन्फर्म|बुक कर|कर दीजिए|कर दो)/i.test(s)&&s.length>=3;
function istSlot(iso:string){
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(iso));
 const v=(key:string)=>parts.find(p=>p.type===key)?.value||"";
 return {date:v("year")+"-"+v("month")+"-"+v("day"),time:v("hour")+":"+v("minute")};
}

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
function configured(tenant:"mg"|"kia"="mg"){
 const dealership=tenant==="kia"?process.env.VOICE_KIA_FOLLOWUP_DEALERSHIP_ID:process.env.VOICE_BOOKING_DEALERSHIP_ID;
 const actor=tenant==="kia"?process.env.VOICE_KIA_FOLLOWUP_ACTOR_ID:process.env.VOICE_BOOKING_ACTOR_ID;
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
 if(delta<=0)return null; // Any valid FUTURE time, without fixed horizon or business-hours limit.
 return value.toISOString();
}
export async function getAvailabilityForTenant(request:Request,tenant:"mg"|"kia"){
 if(!authorized(request))return reply({ok:false,error:"Unauthorized"},401);
 try{
  configured(tenant); // Keep dealership binding validation; no finite slot inventory is assumed.
  const url=new URL(request.url),kind=text(url.searchParams.get("kind"))||"service";
  if(!["service","pickup"].includes(kind))return reply({ok:false,error:"Invalid booking type"},400);
  // Trusted India-local weekday resolution for voice agents: no LLM calendar guessing.
  const requestedWeekday=text(url.searchParams.get("weekday"));
  if(requestedWeekday){
   const names=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
   const index=names.findIndex(n=>n.toLowerCase()===requestedWeekday.toLowerCase());
   if(index<0)return reply({ok:false,error:"INVALID_WEEKDAY"},400);
   const now=new Date();
   const local=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
   const today=new Date(local+"T00:00:00+05:30");
   const current=names.findIndex(n=>n===new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Kolkata",weekday:"long"}).format(now));
   let delta=(index-current+7)%7;
   // A weekday mentioned without "today" is the upcoming occurrence.
   if(delta===0)delta=7;
   const next=new Date(today.getTime()+delta*86400000);
   const resolved=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(next);
   return reply({ok:true,timezone:"Asia/Kolkata",requested_weekday:names[index],resolved_date:resolved,verified_weekday:weekdayIST(resolved),resolution_source:"server_india_calendar",message:"The next occurrence of the requested weekday was calculated by the server's Asia/Kolkata clock. Read back the resolved date and time once and obtain explicit booking consent."});
  }
  const target=text(url.searchParams.get("date"));
  if(target){
   if(!datePattern.test(target))return reply({ok:false,error:"INVALID_DATE"},400);
   const at=new Date(target+"T00:00:00+05:30");
   if(!Number.isFinite(at.getTime())||
      new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(at)!==target)
    return reply({ok:false,error:"INVALID_DATE"},400);
   const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
   if(target<today)return reply({ok:false,error:"PAST_DATE"},400);
  }
  // Unlimited capacity only WITHIN the configured pickup/workshop operating hours.
  // A booking confirms a CRM entry; it does NOT guarantee a driver assignment.
  const availability_text=tenant==="kia"?"Frontier KIA appointment REQUEST intake does not consult slot availability. The customer may request any future preferred time; staff must confirm workshop and pickup arrangements. A successfully saved request is NOT a confirmed slot or assigned driver. "+(target?"Requested date "+hindiDate(target)+". ":"")+"Never say slots are full merely because no inventory is returned.":BOOKING_HOURS_DESCRIPTION+" "+(target?"Requested date "+hindiDate(target)+". ":"")+"Accept future "+kind+" appointments from "+openTime(kind)+" through 18:00 IST, subject to existing vehicle booking checks and customer consent. Never assume a previously booked vehicle is free.";
  return reply({ok:true,timezone:"Asia/Kolkata",kind,request_date:target||null,
   capacity_unlimited:tenant==="mg",flexible_booking:tenant==="mg",request_intake_available:tenant==="kia",capacity_check_required:false,slots:[],availability_text,request_date_hindi:target?hindiDate(target):null,spoken_pickup_hours:"सुबह आठ बजे से शाम छह बजे तक",spoken_workshop_hours:"सुबह नौ बजे से शाम छह बजे तक",operating_hours:{pickup:{open:"08:00",close:"18:00"},workshop:{open:"09:00",close:"18:00"}},weekday:target?weekdayIST(target):null});
 }catch{return reply({ok:false,error:"Availability policy unavailable"},503);}
}
export async function bookAppointmentForTenant(request:Request,tenant:"mg"|"kia"){
 if(!authorized(request))return reply({ok:false,booked:false,error:"Unauthorized"},401);
 try{
  const {dealership,actor}=configured(tenant),admin=db();
  let input:Record<string,unknown>;
  try{input=await request.json() as Record<string,unknown>;}
  catch{return reply({ok:false,booked:false,error:"INVALID_JSON"},400);}
  const name=text(input.customer_name),mobile=text(input.mobile);
  const date=text(input.appointment_date),time=text(input.appointment_time);
  const kind=text(input.kind)||"service",notes=text(input.notes);
  const vehicle=registration(text(input.vehicle_registration_number));
  const separate=bool(input.separate_service_approved);
  const separateWords=text(input.separate_service_approval_statement);
  if(!/^[A-Z0-9]{5,20}$/.test(vehicle))
   return reply({ok:false,booked:false,error:"VEHICLE_REGISTRATION_REQUIRED",
    message:"Ask for the vehicle registration before booking so the CRM can check previous appointments."},422);
  if(separate&&(!/(separate|different service|additional service|अलग|दूसरी|अतिरिक्त)/i.test(separateWords)
      ||!hasExplicitApproval(separateWords)))
   return reply({ok:false,booked:false,error:"SEPARATE_SERVICE_APPROVAL_REQUIRED",
    message:"A separate confirmed service booking requires the customer's explicit statement that this is an additional service, not a reschedule."},422);
  const timestamp=istTimestamp(date,time);
  if(name.length<2||name.length>150)return reply({ok:false,booked:false,error:"CUSTOMER_NAME_REQUIRED"},422);
  if(!phone.test(mobile))return reply({ok:false,booked:false,error:"AUTHORIZED_MOBILE_REQUIRED"},422);
  if(!timestamp||!["service","pickup"].includes(kind))return reply({ok:false,booked:false,error:"INVALID_SLOT_DATE_TIME"},422);
  if(!withinBusinessHours(kind,time))return reply({ok:false,booked:false,error:"OUTSIDE_OPERATING_HOURS",
    operating_hours:kind==="pickup"?"08:00–18:00 IST":"09:00–18:00 IST",
    message:kind==="pickup"?"Pickup is available from 8 AM through 6 PM IST. Please choose a time within these hours.":"Workshop service arrivals are accepted from 9 AM through 6 PM IST. Please choose a time within these hours."},422);
  const expectedWeekday=weekdayIST(date);
  const spokenWeekday=text(input.customer_requested_weekday).toLowerCase();
  if(spokenWeekday&&spokenWeekday!==expectedWeekday.toLowerCase())
    return reply({ok:false,booked:false,error:"WEEKDAY_DATE_MISMATCH",
      correct_weekday:expectedWeekday,correct_date:date,
      message:"The stated weekday and requested date do not match. Confirm the intended calendar date with the customer before booking."},422);
  // Sarvam's Boolean field may reach a JSON endpoint as either true or "true".
  if(!bool(input.customer_approved))return reply({ok:false,booked:false,error:"CUSTOMER_APPROVAL_REQUIRED"},422);
  const actualApproval=text(input.customer_approval_statement);
  // An affirmative answer to a connectivity/silence prompt is NOT booking consent.
  // This check is independent of the model-supplied customer_approved boolean.
  if(/(?:आवाज|आवाज़|सुनाई|सुन पा|लाइन पर|hear(?:ing)?|audible|listening|line par|awaaz|awaz|aawaz|आ\s+रही\s+है|आ\s+रहा\s+है|aa\s+rahi\s+hai|aa\s+raha\s+hai)/i.test(actualApproval))
   return reply({ok:false,booked:false,error:"CONNECTIVITY_REPLY_NOT_BOOKING_CONSENT",message:"The customer answered an audio/line check, not the booking question. Repeat the exact appointment details and ask for explicit booking authorization."},422);
  if(!hasExplicitApproval(actualApproval))return reply({ok:false,booked:false,error:"EXPLICIT_APPROVAL_REQUIRED",message:"Please ask the customer to say a clear yes to booking this precise date and time."},422);
  if(notes.length>1800)return reply({ok:false,booked:false,error:"NOTES_TOO_LONG"},422);
  let pickupAddress:string|null=null,dropAddress:string|null=null;
  if(kind==="pickup"){
   pickupAddress=assemblePickupAddress(text(input.pickup_premise),text(input.pickup_locality),text(input.pickup_city));
   if(!pickupAddress)return reply({ok:false,booked:false,error:"COMPLETE_PICKUP_ADDRESS_REQUIRED",message:"Collect the exact house/flat/building identifier, street/sector/locality and city. PIN code is NOT required. A sector and city alone are not sufficient."},422);
   if(bool(input.drop_same_as_pickup_confirmed))dropAddress=pickupAddress;
   else dropAddress=assemblePickupAddress(text(input.drop_premise),text(input.drop_locality),text(input.drop_city));
   if(!dropAddress)return reply({ok:false,booked:false,error:"COMPLETE_DROP_ADDRESS_REQUIRED",message:"Ask whether the vehicle return address is the same. If different, collect house/flat/building, locality/sector and city. PIN is not required."},422);
  }
  // No capacity-based slot generation or inventory lookup for free-form future appointments.
  // A number shared by a household may refer to more than one vehicle.
  // Strong vehicle identity must be part of every voice booking key.
  const requestKey=createHash("sha256").update([dealership,mobile,vehicle,timestamp,kind].join("|")).digest("hex");
  const {data:legacy,error:legacyError}=await admin.from("crm_appointments")
    .select("booking_reference,vehicle_registration_number,appointment_at,pickup_address,drop_address")
    .eq("dealership_id",dealership).eq("mobile",mobile).eq("status","confirmed")
    .is("vehicle_registration_number",null).gte("appointment_at",new Date(Date.now()-12*3600000).toISOString()).limit(150);
  if(legacyError)return reply({ok:false,booked:false,error:"CONTEXT_UNAVAILABLE",message:"Cannot verify existing CRM bookings. Ask for staff assistance."},503);
  // Names are deliberately NOT identity keys: a tester can change the default
  // name and household members can share a phone number. Same phone plus same
  // exact pickup/drop location, or identical appointment time, is a strong
  // possible legacy conflict but NOT proof of a vehicle match.
  const location=(v:string|null)=>registration(v??"");
  const possible=(legacy??[]).filter(a=>
    new Date(a.appointment_at).getTime()===new Date(timestamp).getTime() ||
    (kind==="pickup"&&pickupAddress&&a.pickup_address&&
     location(a.pickup_address)===location(pickupAddress))
  );
  if(possible.length&&!separate)
   return reply({ok:false,booked:false,error:"POSSIBLE_LEGACY_BOOKING",
    existing_bookings:possible.map(a=>({booking_reference:a.booking_reference,appointment_at:a.appointment_at,vehicle_verified:false})),
    message:"An earlier confirmed booking exists for this phone with the same pickup address or appointment time, but its vehicle registration is missing. Tell the customer its reference and date, ask if it belongs to this vehicle and offer to keep/reschedule. NEVER announce a new booking. Name spelling is not used for matching."},409);
  const {data,error}=await admin.rpc("frontvox_reserve_vehicle_appointment",{
   p_dealership_id:dealership,p_created_by:actor,p_customer_name:name,p_mobile:mobile,
   p_slot_at:timestamp,p_kind:kind,p_pickup_address:pickupAddress,p_drop_address:dropAddress,
   p_notes:notes,p_request_key:requestKey,p_vehicle_registration:vehicle,p_allow_separate:separate
  });
  if(error){
   const reason=(error.message||"").match(/POSSIBLE_LEGACY_BOOKING|VEHICLE_ACTIVE_BOOKING_EXISTS|BOOKING_REQUEST_CONFLICT|PICKUP_ADDRESS_REQUIRED|INVALID_BOOKING_INPUT|VEHICLE_REGISTRATION_REQUIRED/)?.[0]??"BOOKING_UNAVAILABLE";
   return reply({ok:false,booked:false,error:reason,message:reason==="VEHICLE_ACTIVE_BOOKING_EXISTS"
    ?"This vehicle already has a confirmed appointment. Retrieve the CRM history and offer to retain or reschedule it. Never claim a new booking."
    :"Appointment not saved. Verify details and ask the service team if needed."},409);
  }
  const record=Array.isArray(data)?data[0]:null;
  if(!record?.booking_reference||record.appointment_status!=="confirmed")return reply({ok:false,booked:false,error:"NO_BOOKING_CONFIRMATION"},503);
  return reply({ok:true,booked:true,booking_reference:record.booking_reference,appointment_id:record.appointment_id,appointment_at:timestamp,appointment_spoken_hindi:hindiDate(date)+" "+hindiTime(time),kind,vehicle_registration_number:vehicle,duplicate_request:record.duplicate_request===true,message:"Confirmed appointment saved in Frontier CRM."});
 }catch{
  return reply({ok:false,booked:false,error:"BOOKING_UNAVAILABLE",message:"Appointment not saved. Offer another available slot or human follow-up."},503);
 }
}

// The legacy MG endpoint is unchanged. KIA calls must use a server-bound KIA route.
export async function POST(request:Request){return bookAppointmentForTenant(request,"mg");}

// Preserve the existing MG availability endpoint.
export async function GET(request:Request){return getAvailabilityForTenant(request,"mg");}

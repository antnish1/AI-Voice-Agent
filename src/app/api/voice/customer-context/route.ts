import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {timingSafeEqual} from "node:crypto";
import {hindiIstTimestamp} from "@/lib/kajal-hindi-speech";
import {classifyCrmCall,openingPolicy} from "@/lib/voice-crm-routing";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const noCache={"Cache-Control":"private, no-store"};
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:noCache});
const str=(s:unknown)=>typeof s==="string"?s.trim():"";
const norm=(s:string)=>s.toUpperCase().replace(/[^A-Z0-9]/g,"");
const normalizePhone=(s:string)=>s.replace(/[^0-9]/g,"").slice(-10);
const inIst=(value:string)=>{
 const p=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",
  day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(value));
 const get=(key:string)=>p.find(x=>x.type===key)?.value??"";
 return get("day")+" "+get("month")+" "+get("year")+" "+get("hour")+":"+get("minute")+" IST";
};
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
export async function getCustomerContextForTenant(request:Request,tenant:"mg"|"kia"){
 if(!allowed(request))return reply({ok:false,error:"Unauthorized"},401);
 const u=new URL(request.url);
 const phone=str(u.searchParams.get("mobile")),registration=norm(str(u.searchParams.get("vehicle_registration")));
 const dealer=tenant==="kia"?process.env.VOICE_KIA_FOLLOWUP_DEALERSHIP_ID:process.env.VOICE_BOOKING_DEALERSHIP_ID;
 if(!dealer)return reply({ok:false,error:"Dealership not configured"},503);
 if(!/^\+?[1-9][0-9]{7,14}$/.test(phone)||registration.length<5||registration.length>20)
  return reply({ok:false,error:"Customer mobile and vehicle registration are required"},422);
 try{
  const db=admin(),digits=normalizePhone(phone);
  // Lookup by caller's authorised dealership and phone; exact vehicle identity
  // always takes priority over fuzzy household/mobile evidence.
  const [{data:appointments,error:bookingError},{data:calls,error:callError},{data:prospects,error:prospectError},{data:complaints,error:complaintError},{data:callbacks,error:callbackError}]=await Promise.all([
   db.from("crm_appointments").select("id,booking_reference,customer_name,mobile,vehicle_registration_number,appointment_at,purpose,status,updated_at,pickup_address,drop_address,notes")
    .eq("dealership_id",dealer).eq("mobile",phone).in("status",["confirmed","pending","cancelled"]).order("appointment_at",{ascending:true}).limit(150),
   db.from("voice_call_records").select("started_at,attempted_at,status,output_variables,dialed_number,duration_seconds")
    .eq("dealership_id",dealer).eq("dialed_number",phone).order("last_synced_at",{ascending:false}).limit(100),
   db.from("campaign_prospects").select("customer_name,mobile,registration_number,call_summary,interest,follow_up_at,updated_at")
    .eq("dealership_id",dealer).eq("mobile",phone).order("updated_at",{ascending:false}).limit(100),
   db.from("crm_service_complaints").select("reference,short_reference,status,category,vehicle_registration_number,created_at")
    .eq("dealership_id",dealer).eq("mobile",phone).in("status",["open","in_review"])
    .order("created_at",{ascending:false}).limit(12),
   db.from("crm_callbacks").select("id,status,requested_at,notes,priority")
    .eq("dealership_id",dealer).eq("mobile",phone).in("status",["pending","scheduled","in_progress"])
    .order("created_at",{ascending:false}).limit(12)
  ]);
  if(bookingError||callError||prospectError||complaintError||callbackError)return reply({ok:false,error:"CRM context temporarily unavailable"},503);
  const now=Date.now(),samePhone=(v:string)=>normalizePhone(v)===digits;
  const relevant=(appointments??[]).filter(a=>samePhone(a.mobile) && a.status!=="cancelled" && new Date(a.appointment_at).getTime()>now-12*3600000);
  const cancelledExact=(appointments??[]).filter(a=>samePhone(a.mobile)&&a.status==="cancelled"&&norm(a.vehicle_registration_number??"")===registration&&
    new Date(a.updated_at).getTime()>now-30*86400000).sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at)).slice(0,3);
  const exact=relevant.filter(a=>norm(a.vehicle_registration_number??"")===registration);
  const possible=relevant.filter(a=>!a.vehicle_registration_number);
  const shape=(a:(typeof relevant)[number])=>({
   booking_reference:a.booking_reference,appointment_at:a.appointment_at,appointment_ist:inIst(a.appointment_at),appointment_hindi:hindiIstTimestamp(a.appointment_at),kind:a.pickup_address?"pickup":"service",
   status:a.status,pickup_address:a.pickup_address,
   vehicle_verified:!!a.vehicle_registration_number
  });
  const history=(calls??[]).filter(c=>{
   if(!c.dialed_number||!samePhone(c.dialed_number))return false;
   const o=c.output_variables as Record<string,unknown>|null;
   const vehicle=norm(str(o?.vehicle_registration_number));
   if(vehicle)return vehicle===registration;
   return false; // Do not attribute phone-only calls to a vehicle without registration.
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
  const relatedComplaints=(complaints??[]).filter(c=>norm(c.vehicle_registration_number??"")===registration);
  if(relatedComplaints.some(c=>!/^C[0-9]{5}$/.test(str(c.short_reference))))
   return reply({ok:false,error:"SHORT_CASE_REFERENCE_NOT_CONFIRMED"},503);
  // Callback notes are not vehicle-linked. Only the complaint reference in
  // notes, verified against a complaint for THIS registration, proves scope.
  const verifiedComplaintRefs=new Set(relatedComplaints.map(c=>c.reference));
  const linkedCallbacks=(callbacks??[]).filter(c=>
    Array.from(verifiedComplaintRefs).some(ref=>c.notes?.startsWith("Complaint "+ref+":")||
      (c.notes?.startsWith("Voice advisor request [")&&c.notes.includes(ref)))
  );
  const verifiedPrevious=[...history,...prospectHistory]
   .filter(c=>!!str(c.summary)).sort((a,b)=>Date.parse(b.at??"")-Date.parse(a.at??"")).slice(0,3);
  const route=classifyCrmCall({
   confirmedVehicleBookings:exact.filter(a=>a.status==="confirmed").length,
   verifiedVehicleComplaints:relatedComplaints.length,
   verifiedVehicleCallbacks:linkedCallbacks.length,
   verifiedVehiclePreviousCalls:verifiedPrevious.length,
   verifiedVehicleCancellations:cancelledExact.length,
   unverifiedPhoneBookings:possible.length
  });
  const confirmedBooking=exact.find(a=>a.status==="confirmed");
  const routeGuidance=openingPolicy(route)+(route==="OPEN_COMPLAINT"&&confirmedBooking
   ?" ALSO VERIFIED ACTIVE BOOKING "+confirmedBooking.booking_reference+" on "+hindiIstTimestamp(confirmedBooking.appointment_at)+". The complaint does not cancel this booking. If asked about service date, state this existing appointment and do not suggest booking a fresh slot.": "");
  const briefLines=[
   ...relatedComplaints.slice(0,3).map(c=>"OPEN SERVICE COMPLAINT "+c.short_reference+" ("+c.category+", "+c.status+") for this vehicle. Acknowledge this pending issue first; do not pressure the customer to make a new booking."),
   ...linkedCallbacks.slice(0,2).map(c=>"PENDING HUMAN FOLLOWUP for a verified vehicle complaint. Status "+c.status+"; do not claim the callback happened or promise a fixed call time."),
   ...verifiedPrevious.slice(0,2).map(c=>"VERIFIED PRIOR VEHICLE CONVERSATION ("+c.history_source+"): "+str(c.summary).slice(0,220)),

   ...cancelledExact.slice(0,2).map(a=>"VERIFIED CANCELLED VEHICLE BOOKING "+a.booking_reference+" for "+hindiIstTimestamp(a.appointment_at)+". Status CANCELLED, NOT active. Do not claim a fresh cancellation was performed."),
   ...exact.slice(0,6).map(a=>"CONFIRMED VEHICLE BOOKING "+a.booking_reference+" at "+hindiIstTimestamp(a.appointment_at)+" for "+a.purpose),
   ...possible.slice(0,5).map(a=>"POSSIBLE PRIOR BOOKING (vehicle UNVERIFIED) "+a.booking_reference+" at "+hindiIstTimestamp(a.appointment_at)+"; ask if this is the same vehicle")
  ];
  // NEW_CUSTOMER is deliberately inert: it must not compete with the proven
  // original first-time prompt or manufacture a previous interaction.
  const pre_call_brief=route==="NEW_CUSTOMER"
   ?"NEW_CUSTOMER: No verified prior vehicle history or active CRM case. KEEP ORIGINAL FIRST-TIME CUSTOMER CALL FLOW UNCHANGED."
   :briefLines.length?briefLines.join("; "):"No verified active case. Follow the selected CRM route.";
  return reply({ok:true,vehicle_registration:registration,pre_call_brief,
   crm_call_route:route,crm_route_guidance:routeGuidance,
   first_time_flow_unchanged:route==="NEW_CUSTOMER",
   reminder_should_suppress:route==="EXISTING_BOOKING"||route==="OPEN_COMPLAINT"||route==="RECENT_CANCELLATION",
   reminder_suppression_reason:route==="EXISTING_BOOKING"?"confirmed_vehicle_booking":route==="OPEN_COMPLAINT"?"open_vehicle_complaint":route==="RECENT_CANCELLATION"?"recent_cancelled_booking":null,
   active_bookings:exact.slice(0,12).map(shape),
   recently_cancelled_bookings:cancelledExact.map(a=>({booking_reference:a.booking_reference,status:"cancelled",appointment_hindi:hindiIstTimestamp(a.appointment_at),cancelled_updated_at:a.updated_at})),
   possible_legacy_bookings:possible.slice(0,12).map(shape),
   open_service_complaints:relatedComplaints.slice(0,6).map(c=>({reference:c.short_reference,category:c.category,status:c.status,created_at:c.created_at})),
   pending_human_callbacks:linkedCallbacks.slice(0,6).map(c=>({status:c.status,requested_at:c.requested_at,priority:c.priority,vehicle_verified:true})),
   unverified_phone_callback_count:(callbacks??[]).length-linkedCallbacks.length,
   recent_calls:verifiedPrevious,
   action_guidance:exact.length
    ?"Existing confirmed booking for this vehicle: tell customer the date and reference; offer keep/reschedule. Do not create a new booking without explicit separate-service confirmation."
    :cancelledExact.length
    ?"This exact vehicle has a recently cancelled booking. Acknowledge the verified cancellation when relevant. Never describe it as active or pitch a new booking without a customer request."
    :possible.length
    ?"Earlier booking on this phone has no verified vehicle link. Mention its actual date and reference, clarify whether it belongs to this vehicle, and never silently book again."
    :"No confirmed vehicle-linked booking found. Confirm exact pickup details and consent before creating.",
   verification_note:"Complaint records are customer allegations, not verified findings. Callback requests are NOT guaranteed to have been completed. CRM booking table is authoritative. Call summaries may be incomplete or not yet synchronized. Legacy phone matches are not proof of vehicle identity. Customer name can be changed in test setup and must not be a matching key."});
 }catch{return reply({ok:false,error:"CRM context unavailable"},503);}
}

// Preserve original MG customer context behavior; KIA has its own server-bound route.
export async function GET(request:Request){return getCustomerContextForTenant(request,"mg");}

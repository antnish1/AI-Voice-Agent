"use server";
import {createHash} from "node:crypto";
import {revalidatePath} from "next/cache";
import {createClient as createAdminClient} from "@supabase/supabase-js";
import {requireMembership} from "@/lib/auth";

type Result={ok?:boolean;error?:string;reference?:string};
const authorizedRole=(role:string)=>role==="super_admin"||role==="dealership_manager";
const str=(form:FormData,key:string)=>String(form.get(key)??"").trim();
const phone=/^[+]?[1-9][0-9]{7,14}$/;
async function context(dealer:string){
 const {supabase,user,membership}=await requireMembership(dealer);
 if(!membership||membership.dealership_id!==dealer||!authorizedRole(membership.role))throw new Error("You do not have booking-management permission.");
 return {supabase,user,membership};
}
function instant(day:string,time:string){
 if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(day)||!/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(time))throw new Error("Enter a valid date and exact time.");
 const d=new Date(day+"T"+time+":00+05:30");
 if(!Number.isFinite(d.getTime())||d.getTime()<=Date.now())throw new Error("Choose a valid future date and time.");
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(d);
 const get=(k:string)=>parts.find(p=>p.type===k)?.value;
 if(get("year")+"-"+get("month")+"-"+get("day")!==day||get("hour")+":"+get("minute")!==time)throw new Error("Invalid calendar date or time.");
 return d.toISOString();
}
export async function createBookingSlot(form:FormData):Promise<Result>{
 try{
  const dealer=str(form,"dealership_id"),date=str(form,"date"),time=str(form,"time"),kind=str(form,"kind");
  const capacity=Number(str(form,"capacity"));
  if(!["service","pickup"].includes(kind)||!Number.isInteger(capacity)||capacity<1||capacity>20)return {error:"Select a valid type and capacity (1–20)."};
  const {supabase}=await context(dealer);
  const slot=instant(date,time);
  const {error}=await supabase.from("crm_booking_slots").upsert({dealership_id:dealer,slot_at:slot,kind,capacity,enabled:true,slot_source:"manual"},{onConflict:"dealership_id,slot_at,kind"});
  if(error)return {error:"Could not save the slot; check permission or conflicting reservation capacity."};
  revalidatePath("/appointments");return {ok:true};
 }catch(e){return {error:e instanceof Error?e.message:"Unable to create slot."};}
}
export async function bookStaffAppointment(form:FormData):Promise<Result>{
 try{
  const dealer=str(form,"dealership_id"),name=str(form,"customer_name"),mobile=str(form,"mobile");
  const date=str(form,"date"),time=str(form,"time"),kind=str(form,"kind"),notes=str(form,"notes");
  const pickup=str(form,"pickup_address"),drop=str(form,"drop_address");
  if(name.length<2||name.length>150||!phone.test(mobile)||!["service","pickup"].includes(kind)||notes.length>1800||
   (kind==="pickup"&&(pickup.length<5||drop.length<5)))return {error:"Enter the customer's name, phone, and complete pickup/drop addresses."};
  if(form.get("customer_approved")!=="on")return {error:"Customer approval is required before confirmation."};
  const {user}=await context(dealer);
  const at=instant(date,time);
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)return {error:"Server booking integration is not configured."};
  const admin=createAdminClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const reqKey=createHash("sha256").update([dealer,mobile,at,kind].join("|")).digest("hex");
  const {data,error}=await admin.rpc("frontier_reserve_appointment",{
   p_dealership_id:dealer,p_created_by:user.id,p_customer_name:name,p_mobile:mobile,
   p_slot_at:at,p_kind:kind,p_pickup_address:pickup||null,p_drop_address:drop||null,
   p_notes:notes,p_request_key:reqKey,p_source:"staff_console"
  });
  if(error)return {error:"Unable to confirm: "+error.message.replace(/[^a-zA-Z0-9_ ]/g,"").slice(0,80)};
  const record=Array.isArray(data)?data[0]:null;
  if(!record?.booking_reference||record.appointment_status!=="confirmed")return {error:"Booking could not be confirmed."};
  revalidatePath("/appointments");revalidatePath("/pickup-drop");revalidatePath("/dashboard");
  return {ok:true,reference:record.booking_reference};
 }catch(e){return {error:e instanceof Error?e.message:"Unable to save appointment."};}
}


const hhmm=/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
const ymd=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
async function regenerate(dealershipId:string){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw new Error("Automatic booking refresh is not configured.");
 const admin=createAdminClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {error}=await admin.rpc("frontier_generate_booking_slots",{p_dealership_id:dealershipId,p_force:true});
 if(error)throw new Error("Settings saved, but slots could not be refreshed. Please retry.");
}
function minutes(time:string){const [h,m]=time.split(":").map(Number);return h*60+m;}

/** One rule per booking type. Admin-controlled, no arbitrary client-created slots. */
export async function saveBookingSchedule(form:FormData):Promise<Result>{
 try{
  const dealer=str(form,"dealership_id"),kind=str(form,"kind"),start=str(form,"start_time"),end=str(form,"end_time");
  const duration=Number(str(form,"slot_minutes")),capacity=Number(str(form,"capacity"));
  const enabled=form.get("enabled")==="on";
  const weekdays=[...new Set(form.getAll("weekday").map(v=>Number(v)))].sort((a,b)=>a-b);
  if(!["service","pickup"].includes(kind)||!hhmm.test(start)||!hhmm.test(end)||
   ![15,30,45,60,90,120].includes(duration)||!Number.isInteger(capacity)||capacity<1||capacity>20||
   weekdays.length<1||weekdays.length>7||weekdays.some(d=>!Number.isInteger(d)||d<0||d>6)||
   minutes(end)-minutes(start)<duration)
    return {error:"Check working days, hours, duration and capacity."};
  const {supabase}=await context(dealer);
  const {error}=await supabase.from("crm_booking_schedule_rules").upsert({
   dealership_id:dealer,kind,weekdays,start_time:start,end_time:end,slot_minutes:duration,capacity,enabled,
   updated_at:new Date().toISOString()
  },{onConflict:"dealership_id,kind"});
  if(error)return {error:"Could not save schedule. Check your permissions."};
  await regenerate(dealer);
  revalidatePath("/appointments");
  return {ok:true};
 }catch(e){return {error:e instanceof Error?e.message:"Unable to save schedule."};}
}
export async function blockBookingDay(form:FormData):Promise<Result>{
 try{
  const dealer=str(form,"dealership_id"),day=str(form,"day"),kind=str(form,"kind"),reason=str(form,"reason").slice(0,150);
  if(!ymd.test(day)||Number.isNaN(Date.parse(day+"T12:00:00+05:30"))||!["all","service","pickup"].includes(kind))
   return {error:"Choose a valid date and booking type."};
  const {supabase}=await context(dealer);
  const {error}=await supabase.from("crm_booking_blackouts").upsert({dealership_id:dealer,day,kind,reason},{onConflict:"dealership_id,day,kind"});
  if(error)return {error:"Unable to block this date."};
  await regenerate(dealer);
  revalidatePath("/appointments");
  return {ok:true};
 }catch(e){return {error:e instanceof Error?e.message:"Unable to block date."};}
}
export async function unblockBookingDay(form:FormData):Promise<Result>{
 try{
  const dealer=str(form,"dealership_id"),id=str(form,"id");
  if(!/^[0-9a-f-]{36}$/i.test(id))return {error:"Invalid date block."};
  const {supabase}=await context(dealer);
  const {error,count}=await supabase.from("crm_booking_blackouts").delete({count:"exact"}).eq("dealership_id",dealer).eq("id",id);
  if(error||count!==1)return {error:"Unable to remove this date block."};
  await regenerate(dealer);
  revalidatePath("/appointments");
  return {ok:true};
 }catch(e){return {error:e instanceof Error?e.message:"Unable to reopen date."};}
}


/** Explicitly link an existing dealership vehicle to one appointment.
 * The appointment/customer identity must be verified by staff; never
 * infer a vehicle solely from a repeated telephone number.
 */
export async function linkAppointmentVehicle(form:FormData):Promise<Result>{
 try{
  const dealer=str(form,"dealership_id");
  const appointmentId=str(form,"appointment_id");
  const vehicle=str(form,"vehicle_registration_number").toUpperCase().replace(/[^A-Z0-9]/g,"");
  if(!/^[0-9a-f-]{36}$/i.test(appointmentId)||vehicle.length<5||vehicle.length>24){
   return {error:"Select a valid appointment and registration number."};
  }
  if(form.get("vehicle_verified")!=="on")return {error:"Verify the customer and registration before linking."};
  const {supabase}=await context(dealer);
  const {data:appointments,error:appointmentError}=await supabase.from("crm_appointments")
   .select("id").eq("id",appointmentId).eq("dealership_id",dealer).limit(1);
  if(appointmentError||!appointments?.length)return {error:"Appointment not found for this dealership."};
  const {data:prospects,error:prospectError}=await supabase.from("campaign_prospects")
   .select("registration_number").eq("dealership_id",dealer).limit(2000);
  if(prospectError)return {error:"Unable to verify dealership vehicle records."};
  const matches=(prospects??[]).filter(p=>String(p.registration_number??"").toUpperCase().replace(/[^A-Z0-9]/g,"")===vehicle);
  if(matches.length!==1)return {error:"Select a unique vehicle registered in this dealership."};
  const {data:updated,error:updateError}=await supabase.from("crm_appointments")
   .update({vehicle_registration_number:matches[0].registration_number})
   .eq("id",appointmentId).eq("dealership_id",dealer).select("id");
  if(updateError||updated?.length!==1)return {error:"Unable to link vehicle. Check booking edit permissions."};
  revalidatePath("/appointments");revalidatePath("/driver-assignments");
  return {ok:true};
 }catch(e){return {error:e instanceof Error?e.message:"Unable to link vehicle."};}
}

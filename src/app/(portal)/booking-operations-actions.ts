"use server";
import {revalidatePath} from "next/cache";
import {requireMembership} from "@/lib/auth";

type Result={ok:boolean;message:string};
const get=(f:FormData,k:string)=>String(f.get(k)??"").trim();
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const phone=/^\+?[0-9]{10,15}$/;
async function admin(dealer:string,kind:"reminder"|"driver"){
 const ctx=await requireMembership(dealer);
 const allowed=kind==="reminder"?["super_admin","dealership_manager","crm_executive","service_team"]:["super_admin","dealership_manager","service_team"];
 if(!ctx.membership||ctx.membership.dealership_id!==dealer||!allowed.includes(ctx.membership.role))throw new Error("You need dealership operations permissions.");
 return ctx.supabase;
}
function istDatetime(day:string,time:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw new Error("Enter a valid date and time.");
 const t=new Date(day+"T"+time+":00+05:30");
 if(!Number.isFinite(t.getTime())||t.getTime()<Date.now()-60_000)throw new Error("Departure must be in the future.");
 const f=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(t);
 const p=(key:string)=>f.find(x=>x.type===key)?.value;
 if(p("year")+"-"+p("month")+"-"+p("day")!==day||p("hour")+":"+p("minute")!==time)throw new Error("Invalid calendar date or time.");
 return t.toISOString();
}
export async function assignDriver(form:FormData):Promise<Result>{
 try{
  const dealer=get(form,"dealership_id"),appointment=get(form,"appointment_id"),name=get(form,"driver_name"),mobile=get(form,"driver_mobile");
  const notes=get(form,"notes").slice(0,900);
  if(!uuid.test(appointment)||name.length<2||name.length>150||!phone.test(mobile))return {ok:false,message:"Select a pickup booking and enter a valid driver and phone number."};
  const departure=istDatetime(get(form,"date"),get(form,"time"));
  if(new Date(departure).getTime()-Date.now()<65*60_000)return {ok:false,message:"Departure must allow at least one hour of advance notice plus a five-minute buffer."};
  const db=await admin(dealer,"driver");
  const {data:booking,error:bookingError}=await db.from("crm_appointments").select("id,appointment_at,pickup_address,status").eq("id",appointment).eq("dealership_id",dealer).maybeSingle();
  if(bookingError||!booking||booking.status!=="confirmed"||!booking.pickup_address)return {ok:false,message:"Choose an active confirmed pickup appointment."};
  if(new Date(departure).getTime()>new Date(booking.appointment_at).getTime())return {ok:false,message:"Driver departure cannot be after the customer pickup appointment."};
  const {error}=await db.from("crm_driver_assignments").upsert({dealership_id:dealer,appointment_id:appointment,driver_name:name,driver_mobile:mobile,departure_at:departure,notice_due_at:new Date(new Date(departure).getTime()-60*60_000).toISOString(),notes,notice_status:"pending",assignment_status:"assigned",notice_called_at:null,updated_at:new Date().toISOString()},{onConflict:"appointment_id"});
  if(error)return {ok:false,message:"Could not save driver assignment. Check your permissions."};
  revalidatePath("/driver-assignments");revalidatePath("/booking-reminders");
  return {ok:true,message:"Driver assigned. The one-hour advance call is now tracked."};
 }catch(e){return {ok:false,message:e instanceof Error?e.message:"Could not assign driver."};}
}
export async function recordOperationalAction(form:FormData):Promise<Result>{
 try{
  const dealer=get(form,"dealership_id"),id=get(form,"id"),kind=get(form,"kind"),action=get(form,"action");
  if(!uuid.test(id)||!["reminder","driver"].includes(kind))return {ok:false,message:"Invalid request."};
  const db=await admin(dealer,kind==='driver'?'driver':'reminder');
  if(kind==="reminder"){
   if(!["called","cancelled"].includes(action))return {ok:false,message:"Invalid reminder action."};
   const status=action==="called"?"completed":"cancelled";
   const {data,error}=await db.from("crm_booking_reminders").update({status,actual_contact_at:action==="called"?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq("id",id).eq("dealership_id",dealer).in("status",["scheduled","due","missed"]).select("id").maybeSingle();
   if(error||!data)return {ok:false,message:"Reminder was already completed or changed. Refresh."};
   revalidatePath("/booking-reminders");return {ok:true,message:status==="completed"?"Customer reminder marked completed.":"Reminder cancelled."};
  }
  if(!["called","cancelled"].includes(action))return {ok:false,message:"Invalid driver notice action."};
  const {data,error}=await db.from("crm_driver_assignments").update({notice_status:action==="called"?"called":"cancelled",notice_called_at:action==="called"?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq("id",id).eq("dealership_id",dealer).in("notice_status",["pending","due","missed"]).select("id").maybeSingle();
  if(error||!data)return {ok:false,message:"Advance-call task was already completed or changed. Refresh."};
  revalidatePath("/driver-assignments");return {ok:true,message:action==="called"?"Driver's customer call recorded.":"Advance-call task cancelled."};
 }catch(e){return {ok:false,message:e instanceof Error?e.message:"Update failed."};}
}

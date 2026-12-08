import {NextResponse} from "next/server";
import {timingSafeEqual} from "node:crypto";
import {createClient} from "@supabase/supabase-js";
import {dispatchBookingReminders} from "@/lib/sarvam/booking-reminder-dispatch";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
/** Moves operational tasks to due/missed. This endpoint NEVER places a call:
 * outbound dialing needs a context-aware, explicitly activated reminder agent. */
export async function GET(request:Request){
 const secret=process.env.CRON_SECRET;
 if(!secret)return NextResponse.json({error:"Cron not configured"},{status:503});
 const a=Buffer.from(request.headers.get("authorization")??""),b=Buffer.from("Bearer "+secret);
 if(a.length!==b.length||!timingSafeEqual(a,b))return NextResponse.json({error:"Not authorized"},{status:401});
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return NextResponse.json({error:"Database not configured"},{status:503});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const now=new Date().toISOString();
 const {data:reminders,error:re}=await db.from("crm_booking_reminders").select("id,appointment_id,crm_appointments!inner(status,appointment_at)")
   .eq("status","scheduled").lte("due_at",now).limit(250);
 if(re)return NextResponse.json({error:"Reminder queue unavailable"},{status:503});
 let reminderDue=0,reminderMissed=0,driverDue=0,driverMissed=0,errors=0;
 for(const r of reminders??[]){
  const ap=r.crm_appointments as unknown as {status:string;appointment_at:string}|null;
  const nextStatus=ap?.status!=="confirmed"?"cancelled":new Date(ap.appointment_at).getTime()<Date.now()?"missed":"due";
  const x=await db.from("crm_booking_reminders").update({status:nextStatus,updated_at:now}).eq("id",r.id).eq("status","scheduled");
  if(x.error)errors++;else if(nextStatus==="due")reminderDue++;else if(nextStatus==="missed")reminderMissed++;
 }
 const {data:due,error:de}=await db.from("crm_driver_assignments").select("id,departure_at,assignment_status,crm_appointments!inner(status)")
  .eq("notice_status","pending").lte("notice_due_at",now).limit(250);
 if(de)return NextResponse.json({error:"Driver queue unavailable"},{status:503});
 for(const r of due??[]){
  const ap=r.crm_appointments as unknown as {status:string}|null;
  const nextStatus=r.assignment_status==="cancelled"||ap?.status!=="confirmed"?"cancelled":new Date(r.departure_at).getTime()<Date.now()?"missed":"due";
  const x=await db.from("crm_driver_assignments").update({notice_status:nextStatus,updated_at:now}).eq("id",r.id).eq("notice_status","pending");
  if(x.error)errors++;else if(nextStatus==="due")driverDue++;else if(nextStatus==="missed")driverMissed++;
 }
 const dispatch=await dispatchBookingReminders(db).catch(()=>({enabled:false,reason:"Reminder dispatch unavailable",claimed:0,submitted:0,unknown:0,blocked:0}));
 return NextResponse.json({ok:errors===0,reminderDue,reminderMissed,driverDue,driverMissed,errors,reminderDispatch:dispatch},{headers:{"Cache-Control":"no-store"}});
}

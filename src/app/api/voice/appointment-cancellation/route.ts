import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {timingSafeEqual} from "node:crypto";
import {hindiIstTimestamp} from "@/lib/kajal-hindi-speech";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const respond=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const normaliseVehicle=(v:string)=>v.toUpperCase().replace(/[^A-Z0-9]/g,"");
const approved=(v:unknown)=>v===true||(typeof v==="string"&&v.trim().toLowerCase()==="true");
const refOk=(v:string)=>/^\d{4,30}$/.test(v);
const phoneOk=(v:string)=>/^\+?[1-9][0-9]{7,14}$/.test(v);
const vehicleOk=(v:string)=>/^[A-Z0-9]{5,20}$/.test(v);
function authorized(request:Request){
 const secret=process.env.VOICE_BOOKING_AGENT_KEY;
 const provided=request.headers.get("x-agent-booking-key");
 if(!secret||secret.length<32||!provided)return false;
 const a=Buffer.from(secret),b=Buffer.from(provided);
 return a.length===b.length&&timingSafeEqual(a,b);
}
function crm(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw Error("CRM_CONFIG_UNAVAILABLE");
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
function dealer(){
 const id=process.env.VOICE_BOOKING_DEALERSHIP_ID;
 if(!id||!/^[0-9a-f-]{36}$/i.test(id))throw Error("DEALERSHIP_NOT_CONFIGURED");
 return id;
}
type Scope={mobile:string;vehicle:string;reference:string};
function scope(data:Record<string,unknown>):Scope|null{
 const mobile=str(data.mobile);
 const vehicle=normaliseVehicle(str(data.vehicle_registration_number));
 const reference=str(data.booking_reference);
 return phoneOk(mobile)&&vehicleOk(vehicle)&&refOk(reference)?{mobile,vehicle,reference}:null;
}
function explicitCancellation(s:string){
 if(s.length<5||s.length>300)return false;
 // A statement about a previous cancellation is a request for status, NOT
 // permission for a new cancellation. Negated cancellation also fails.
 if(/(?:मत|नहीं\s*(?:करना|करिए|करो)|don't|do not|not\s+cancel|already|पहले\s*ही|अभी\s*तो\s*कैंस)/i.test(s))return false;
 return /(?:\bcancel(?:\s+it|\s+this|\s+my|\s+the|\s+kar|\s+karo|\s+kr|\b)|कैंस[ििेै]?ल|कैंसल|कैंसिल|रद्द\s*(?:कर|करो|कीजिए)|बुकिंग\s+रद्द)/i.test(s);
}
const select="id,status,booking_reference,appointment_at,vehicle_registration_number,mobile,pickup_address,drop_address";
async function getMatchingBooking(s:Scope){
 const {data,error}=await crm().from("crm_appointments").select(select)
  .eq("dealership_id",dealer())
  .eq("booking_reference",s.reference)
  .eq("mobile",s.mobile)
  .eq("vehicle_registration_number",s.vehicle)
  .maybeSingle();
 if(error)throw error;
 return data;
}
/** Read-only fresh status, including cancelled bookings, scoped by exact dealer + phone + vehicle + reference. */
export async function GET(req:Request){
 if(!authorized(req))return respond({ok:false,error:"UNAUTHORIZED"},401);
 const p=new URL(req.url).searchParams;
 const s=scope({mobile:p.get("mobile"),vehicle_registration_number:p.get("vehicle_registration_number"),booking_reference:p.get("booking_reference")});
 if(!s)return respond({ok:false,error:"INVALID_BOOKING_LOOKUP"},422);
 try{
  const row=await getMatchingBooking(s);
  if(!row)return respond({ok:true,booking_found:false,booking_reference:null,booking_status:null,active:false,
   message:"No matching appointment for this exact phone, vehicle and reference. Do not claim cancelled."});
  return respond({ok:true,booking_found:true,booking_reference:row.booking_reference,booking_status:row.status,
   active:row.status==="confirmed"||row.status==="pending",
   appointment_spoken_hindi:hindiIstTimestamp(row.appointment_at),
   message:row.status==="cancelled"?"CRM confirms this booking is already cancelled.":
    "CRM confirms the current booking status is "+row.status+". No change was made."});
 }catch{return respond({ok:false,error:"BOOKING_STATUS_UNAVAILABLE"},503);}
}
/** The only write path: explicit caller consent and matching verified appointment. */
export async function POST(req:Request){
 if(!authorized(req))return respond({ok:false,cancelled:false,error:"UNAUTHORIZED"},401);
 let body:Record<string,unknown>;
 try{body=await req.json() as Record<string,unknown>;}catch{return respond({ok:false,cancelled:false,error:"INVALID_JSON"},400);}
 const s=scope(body),words=str(body.customer_cancellation_statement);
 if(!s)return respond({ok:false,cancelled:false,error:"INVALID_CANCELLATION_SCOPE"},422);
 if(!approved(body.customer_approved)||!explicitCancellation(words))
  return respond({ok:false,cancelled:false,error:"EXPLICIT_CANCELLATION_CONSENT_REQUIRED",
   message:"Do not cancel until the customer explicitly asks to cancel this verified booking. A claim it was already cancelled is a lookup request, not new consent."},422);
 try{
  const db=crm(),dealership=dealer();
  const {data:existing,error:readError}=await db.from("crm_appointments").select(select)
   .eq("dealership_id",dealership).eq("booking_reference",s.reference).eq("mobile",s.mobile)
   .eq("vehicle_registration_number",s.vehicle).maybeSingle();
  if(readError)return respond({ok:false,cancelled:false,error:"CRM_READ_FAILED"},503);
  if(!existing)return respond({ok:false,cancelled:false,error:"BOOKING_NOT_FOUND"},404);
  if(existing.status==="cancelled")return respond({ok:true,cancelled:false,already_cancelled:true,
   booking_status:"cancelled",booking_reference:s.reference,message:"Booking was already cancelled. No second cancellation was made."});
  if(!["confirmed","pending"].includes(existing.status))
   return respond({ok:false,cancelled:false,error:"CANCELLATION_NOT_ALLOWED",booking_status:existing.status},409);
  if(new Date(existing.appointment_at).getTime()<=Date.now())
   return respond({ok:false,cancelled:false,error:"PAST_APPOINTMENT_REQUIRES_STAFF"},409);
  // Atomic compare-and-set update ensures a stale confirmed state cannot be cancelled twice.
  // Existing AFTER UPDATE trigger cancels linked reminders and uncompleted driver assignments.
  const {data:saved,error:writeError}=await db.from("crm_appointments").update({status:"cancelled"})
   .eq("id",existing.id).eq("dealership_id",dealership).eq("mobile",s.mobile)
   .eq("vehicle_registration_number",s.vehicle).eq("booking_reference",s.reference)
   .eq("status",existing.status)
   .select("booking_reference,status,appointment_at").maybeSingle();
  if(writeError)return respond({ok:false,cancelled:false,error:"CANCELLATION_NOT_SAVED"},503);
  if(!saved||saved.status!=="cancelled"||saved.booking_reference!==s.reference)
   return respond({ok:false,cancelled:false,error:"CANCELLATION_NOT_CONFIRMED"},409);
  return respond({ok:true,cancelled:true,already_cancelled:false,booking_status:"cancelled",
   booking_reference:s.reference,appointment_spoken_hindi:hindiIstTimestamp(saved.appointment_at),
   message:"Verified: this exact vehicle's appointment was cancelled in CRM. Related reminder and unfinished driver assignment cleanup is managed by the existing database trigger."});
 }catch{return respond({ok:false,cancelled:false,error:"CANCELLATION_UNAVAILABLE"},503);}
}

import {createClient} from "@supabase/supabase-js";
import {createHash,timingSafeEqual} from "node:crypto";
import {normalizePhone} from "@/lib/sarvam/recipient-validation";
import {assemblePickupAddress} from "@/lib/voice-pickup-address";

export const runtime="nodejs";
export const dynamic="force-dynamic";

const trim=(v:unknown)=>typeof v==="string"?v.trim():"";
const truthy=(v:unknown)=>v===true||(typeof v==="string"&&v.toLowerCase().trim()==="true");
const normalRegistration=(v:string)=>v.toUpperCase().replace(/[^A-Z0-9]/g,"");
const denied=new Set(["declined","denied","revoked","withdrawn","opted_out","no","false","rejected"]);
const consentWords=/(?:\b(?:yes|confirm|book it|go ahead|please book|please confirm|haan|hanji)\b|हाँ|हां|जी हाँ|जी हां|कन्फर्म|बुक कर|कर दीजिए|कर दो|डाल दो|फाइनल कर दो)/i;
const audioCheck=/(?:आवाज|आवाज़|सुनाई|सुन पा|लाइन पर|hear(?:ing)?|audible|listening|line par|awaaz|awaz|aawaz)/i;
const noCache={"Cache-Control":"private, no-store"};
function reply(body:Record<string,unknown>,status=200){return Response.json(body,{status,headers:noCache});}
function reject(error_code:string,message_to_agent:string,status=200){
 return reply({ok:false,crm_success:false,request_recorded:false,booked:false,booking_confirmed:false,
  error_code,message_to_agent},status);
}
function authorized(req:Request){
 const secret=process.env.VOICE_BOOKING_AGENT_KEY,received=req.headers.get("x-agent-booking-key");
 if(!secret||secret.length<32||!received)return false;
 const a=Buffer.from(secret),b=Buffer.from(received);
 return a.length===b.length&&timingSafeEqual(a,b);
}
function requestedAt(date:string,time:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
 const value=new Date(date+"T"+time+":00+05:30");
 if(!Number.isFinite(value.getTime())||value.getTime()<=Date.now())return null;
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(value);
 const get=(key:string)=>parts.find(p=>p.type===key)?.value||"";
 if(get("year")+"-"+get("month")+"-"+get("day")!==date||get("hour")+":"+get("minute")!==time)return null;
 return value.toISOString();
}
function confirmationResult(row:{appointment_id:string,booking_reference:string,appointment_status:string,appointment_at:string,duplicate_request:boolean},kind:string){
 const confirmed=row.appointment_status==="confirmed"&&/^\d{4,30}$/.test(row.booking_reference||"");
 if(!confirmed)return reject("BOOKING_NOT_CONFIRMED","No confirmed KIA booking reference was saved. Do not claim success.");
 return reply({
  ok:true,crm_success:true,action_confirmed:true,booked:true,booking_confirmed:true,
  request_recorded:true,appointment_status:"confirmed",
  appointment_id:row.appointment_id,booking_reference:row.booking_reference,
  appointment_at:row.appointment_at,kind,duplicate_request:row.duplicate_request,
  driver_assigned:false,
  message_to_agent:row.duplicate_request
   ?"KIA service booking is already CONFIRMED in CRM with this reference and ORIGINAL appointment time. Read the original time, not the newly requested time. Pickup driver allocation remains with the service team."
   :"KIA SERVICE BOOKING CONFIRMED in CRM. Tell the customer 'आपकी सर्विस बुकिंग कन्फर्म हो गई है। बुकिंग नंबर '+row.booking_reference+' है। ' +(kind==="pickup"?"पिकअप के लिए ड्राइवर निकलने से एक घंटा पहले आपको कॉल करेगा।":"") +'' Driver allocation is still handled by the service team; do not claim a specific driver is already assigned."
 });
}

/** Accept confirmed KIA service appointments without a capacity or slot check.
 * Only real consent, valid identity, DNC protection and duplicate handling
 * remain mandatory; workshop/driver scheduling is handled separately.
 */
export async function POST(request:Request){
 if(!authorized(request))return reject("UNAUTHORIZED","No CRM request was recorded.",401);
 let b:Record<string,unknown>;
 try{b=await request.json() as Record<string,unknown>;}catch{return reject("INVALID_JSON","Request details are invalid.");}
 const name=trim(b.customer_name),mobile=normalizePhone(trim(b.mobile));
 const kind=trim(b.kind)||"service",date=trim(b.appointment_date),time=trim(b.appointment_time);
 const vehicle=normalRegistration(trim(b.vehicle_registration_number));
 const statement=trim(b.customer_approval_statement);
 if(name.length<2||name.length>150||!mobile||!(/^\+91[6-9]\d{9}$/).test(mobile))
  return reject("VERIFIED_CUSTOMER_REQUIRED","Ask for the customer's valid KIA CRM name and mobile. Do not invent either.");
 if(!/^[A-Z0-9]{5,20}$/.test(vehicle))
  return reject("VEHICLE_REGISTRATION_REQUIRED","Ask for the actual vehicle registration before recording this request.");
 if(!["pickup","service"].includes(kind))return reject("INVALID_SERVICE_TYPE","Clarify pickup or workshop visit.");
 const when=requestedAt(date,time);
 if(!when)return reject("INVALID_REQUEST_DATE_TIME","Ask for a real future date and time before booking.");
 // The time is a preferred time: no capacity/day/slot constraint is applied.
 if(!truthy(b.customer_approved)||!statement||!consentWords.test(statement)||audioCheck.test(statement))
  return reject("EXPLICIT_CUSTOMER_CONSENT_REQUIRED","Ask for the customer’s explicit agreement to book the stated date and time.");
 let pickup:string|null=null,drop:string|null=null;
 if(kind==="pickup"){
  pickup=assemblePickupAddress(trim(b.pickup_premise),trim(b.pickup_locality),trim(b.pickup_city));
  drop=truthy(b.drop_same_as_pickup_confirmed)?pickup:assemblePickupAddress(trim(b.drop_premise),trim(b.drop_locality),trim(b.drop_city));
  if(!pickup||!drop)return reject("PICKUP_ADDRESS_REQUIRED","Collect the full pickup address and confirm whether drop-off is at the same address.");
 }
 const dealer=process.env.VOICE_KIA_FOLLOWUP_DEALERSHIP_ID,actor=process.env.VOICE_KIA_FOLLOWUP_ACTOR_ID;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!dealer||!actor||!url||!key)return reject("KIA_REQUEST_NOT_CONFIGURED","KIA service request configuration is unavailable.");
 try{
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const [d,a,c,s]=await Promise.all([
   db.from("dealerships").select("name,is_active").eq("id",dealer).maybeSingle(),
   db.from("memberships").select("user_id,role").eq("dealership_id",dealer).eq("user_id",actor).maybeSingle(),
   db.from("customers").select("id,name,do_not_call,consent_status").eq("dealership_id",dealer).in("mobile",[mobile,mobile.slice(1),mobile.slice(3)]).limit(10),
   db.from("crm_contact_suppressions").select("id").eq("dealership_id",dealer).in("mobile",[mobile,mobile.slice(1),mobile.slice(3)]).limit(1)
  ]);
  if(d.error||!d.data?.is_active||d.data.name!=="Frontier Kia"||a.error||!a.data||a.data.role!=="management")
   return reject("KIA_ACTOR_NOT_VERIFIED","No request saved: KIA service-account authorization failed.");
  if(c.error||s.error)return reject("CUSTOMER_VERIFICATION_UNAVAILABLE","KIA CRM verification is unavailable.");
  if(s.data?.length||c.data?.some(x=>x.do_not_call||denied.has(String(x.consent_status).toLowerCase())))
   return reject("CUSTOMER_DO_NOT_CALL","Customer has declined CRM contact; no booking was made.");
  // A new KIA customer may book without existing CRM master data. The booking
  // stores their supplied name and mobile; do not fabricate a master record.
  const keyHash=createHash("sha256").update([dealer,mobile,vehicle,when,kind].join("|")).digest("hex");
  const note=["KIA SERVICE BOOKING ACCEPTED — no capacity slot required",
   "Customer chosen "+date+" "+time+" IST; "+(kind==="pickup"?"pickup and drop":"service visit"),
   "Vehicle "+vehicle,"Consent: "+statement.slice(0,150),
   "Driver assignment pending",trim(b.notes).slice(0,600)].filter(Boolean).join(" | ").slice(0,1800);
  const {data,error}=await db.rpc("frontvox_confirm_kia_service_booking",{
   p_dealership_id:dealer,p_created_by:actor,p_customer_name:name,p_mobile:mobile,
   p_vehicle_registration:vehicle,p_slot_at:when,p_kind:kind,
   p_pickup_address:pickup,p_drop_address:drop,p_notes:note,p_request_key:keyHash
  });
  if(error){
   const reason=(error.message||"").match(/CUSTOMER_DO_NOT_CALL|KIA_BOOKING_ACTOR_NOT_VERIFIED|PICKUP_ADDRESS_REQUIRED|INVALID_KIA_BOOKING_INPUT|VEHICLE_ACTIVE_BOOKING_EXISTS/)?.[0]||"CRM_BOOKING_FAILED";
   return reject(reason,"The KIA service booking was not saved. Do not claim confirmation.");
  }
  const record=(Array.isArray(data)?data[0]:data) as {
   appointment_id:string,booking_reference:string,appointment_status:string,
   appointment_at:string,duplicate_request:boolean
  }|null;
  if(!record)return reject("NO_BOOKING_CONFIRMATION","No confirmed KIA reference was returned.");
  return confirmationResult(record,kind);
 }catch{return reject("REQUEST_UNAVAILABLE","CRM is unavailable. Do not promise booking confirmation.");}
}

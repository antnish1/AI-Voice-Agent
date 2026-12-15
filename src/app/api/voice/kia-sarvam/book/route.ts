import {createClient} from "@supabase/supabase-js";
import {createHash,timingSafeEqual} from "node:crypto";
import {normalizePhone} from "@/lib/sarvam/recipient-validation";
import {checkCustomerBookingDate} from "@/lib/voice-booking-intent";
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
function requestResult(row:{id:string,status:string,booking_reference?:string|null},kind:string,when:string,duplicate_request:boolean){
 const confirmed=row.status==="confirmed"&&!!row.booking_reference;
 return reply({
  ok:true,crm_success:true,request_recorded:true,action_confirmed:true,
  booked:confirmed,booking_confirmed:confirmed,appointment_status:row.status,
  appointment_id:row.id,
  // A request ID is not an official confirmed booking reference.
  request_reference:"KIA-RQ-"+row.id.slice(0,8).toUpperCase(),
  booking_reference:confirmed?row.booking_reference:null,
  requested_at:when,kind,duplicate_request,
  message_to_agent:confirmed
   ?"An existing confirmed KIA appointment was found. Read its actual booking reference; do not invent driver assignment."
   :"The KIA appointment REQUEST has been recorded in CRM. Say 'आपकी सर्विस रिक्वेस्ट दर्ज हो गई है; समय और पिकअप सर्विस टीम कन्फर्म करेगी।' Do NOT say the appointment, workshop capacity, or driver is confirmed."
 });
}

/** KIA-only appointment request intake, never a capacity or driver booking.
 * Authentication, customer authorization and deduplication stay mandatory.
 * No finite slot calendar or workshop capacity service is consulted.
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
 const dateCheck=checkCustomerBookingDate(date,trim(b.customer_date_phrase));
 if(!dateCheck.valid)return reject(dateCheck.code||"DATE_CLARIFICATION_REQUIRED","Clarify the customer's actual requested date.");
 const when=requestedAt(date,time);
 if(!when)return reject("INVALID_REQUEST_DATE_TIME","Ask for a valid future date and preferred time. This is a preference, not a guaranteed available slot.");
 // The time is a preferred time: no capacity/day/slot constraint is applied.
 if(!truthy(b.customer_approved)||!statement||!consentWords.test(statement)||audioCheck.test(statement))
  return reject("EXPLICIT_CUSTOMER_CONSENT_REQUIRED","Ask for an explicit yes to RECORD the exact appointment request, not a generic audio-check response.");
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
  if(!c.data?.length)return reject("KIA_CUSTOMER_NOT_VERIFIED","No matching KIA CRM customer found.");
  if(s.data?.length||c.data.some(x=>x.do_not_call||denied.has(String(x.consent_status).toLowerCase())))
   return reject("CUSTOMER_DO_NOT_CALL","Customer has declined CRM contact; no service request recorded.");
  const match=c.data.find(x=>trim(x.name).toLowerCase()===name.toLowerCase());
  if(!match)return reject("CUSTOMER_NAME_MISMATCH","Customer name does not match this KIA mobile in CRM; verify identity.");
  const keyHash=createHash("sha256").update([dealer,mobile,vehicle,when,kind].join("|")).digest("hex");
  const existing=await db.from("crm_appointments").select("id,status,booking_reference").eq("dealership_id",dealer).eq("booking_request_key",keyHash).limit(1);
  if(existing.error)return reject("APPOINTMENT_LOOKUP_FAILED","Cannot safely check existing request; staff must review.");
  if(existing.data?.length)return requestResult(existing.data[0],kind,when,true);
  const prior=await db.from("crm_appointments").select("id,status,booking_reference,appointment_at").eq("dealership_id",dealer).eq("vehicle_registration_number",vehicle)
   .in("status",["requested","pending","confirmed"]).gte("appointment_at",new Date(Date.now()-12*3600000).toISOString()).limit(30);
  if(prior.error)return reject("APPOINTMENT_CONTEXT_UNAVAILABLE","Cannot check existing requests; staff must review.");
  if(prior.data?.some(x=>x.status==="confirmed")){
   return reject("EXISTING_CONFIRMED_BOOKING","This vehicle has an existing confirmed booking. Staff must review before scheduling another.");
  }
  const previousPending=prior.data?.find(x=>["requested","pending"].includes(x.status));
  if(previousPending){
   return requestResult(previousPending,kind,previousPending.appointment_at,true);
  }
  const note=["KIA CUSTOMER REQUEST (not workshop/driver-confirmed)",
   "Preferred "+date+" "+time+" IST; "+(kind==="pickup"?"pickup and drop":"service visit"),
   "Vehicle "+vehicle,"Consent: "+statement.slice(0,150),
   trim(b.notes).slice(0,600)].filter(Boolean).join(" | ").slice(0,1800);
  const created=await db.from("crm_appointments").insert({
   dealership_id:dealer,created_by:actor,customer_id:match.id,
   customer_name:match.name,mobile,appointment_at:when,
   purpose:kind==="pickup"?"Service with pickup and drop":"Service visit",
   status:"requested",workshop_confirmed:false,booking_slot_id:null,booking_source:"voice_agent",
   booking_request_key:keyHash,vehicle_registration_number:vehicle,
   pickup_address:pickup,drop_address:drop,notes:note
  }).select("id,status,booking_reference").single();
  if(created.error||!created.data)return reject("REQUEST_NOT_SAVED","CRM could not record the request. Do not claim a booking.");
  return requestResult(created.data,kind,when,false);
 }catch{return reject("REQUEST_UNAVAILABLE","CRM is unavailable. Do not promise booking or callback.");}
}

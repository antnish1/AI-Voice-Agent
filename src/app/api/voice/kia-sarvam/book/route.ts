import {createClient} from "@supabase/supabase-js";
import {createHash,timingSafeEqual} from "node:crypto";
import {normalizePhone} from "@/lib/sarvam/recipient-validation";


export const runtime="nodejs";
export const dynamic="force-dynamic";

const trim=(v:unknown)=>typeof v==="string"?v.trim():"";
const truthy=(v:unknown)=>v===true||(typeof v==="string"&&v.toLowerCase().trim()==="true");
const normalRegistration=(v:string)=>v.toUpperCase().replace(/[^A-Z0-9]/g,"");
const denied=new Set(["declined","denied","revoked","withdrawn","opted_out","no","false","rejected"]);
// Whole-utterance consent, not keyword matching: a positive word inside a
// refusal, question, connectivity check or changed request is NOT authorization.
// The authenticated agent must supply the customer's actual reply to the final
// readback (exact date, time and service mode), never an earlier acknowledgement.
const consentReplies=new Set([
 "yes","yeah","yea","yep","yup","okay","ok","okey","alright","all right","sure","certainly","absolutely",
 "of course","fine","no problem","no worries","sounds good","that works","works for me","that is fine","thats fine","that is okay","thats okay",
 "that is correct","thats correct","correct","agreed","i agree","i confirm","confirmed","go ahead","please do","do it",
 "book","book it","book that","book the appointment","book my appointment","confirm","confirm it","confirm the booking",
 "confirm my booking","confirm the appointment","schedule it","make the booking","make the appointment",
 "हाँ","हां","हा","जी","जी हाँ","जी हां","बिल्कुल","बेशक","ठीक","ठीक है","कोई दिक्कत नहीं","कोई परेशानी नहीं","कोई समस्या नहीं","अच्छा ठीक है","सही","सही है","चलो ठीक है",
 "चलेगा","चल जाएगा","मंजूर है","मंज़ूर है","सहमत हूँ","सहमत हूं","पक्का","पक्का है","कर दीजिए","कर दीजिये","कर दीजिएगा",
 "कर दो","कर दें","कर देना","करिए","करिये","कीजिए","कीजिये","कर लो","कर लीजिए","कर लीजिये","कर सकते हैं","कर सकते हो",
 "बुक कर","बुक कर दो","बुक कर दें","बुक कर दीजिए","बुक कर दीजिये","बुक कर लेना",
 "कन्फर्म कर","कन्फर्म कर दो","कन्फर्म कर दें","कन्फर्म कर दीजिए","कन्फर्म कर दीजिये","कंफर्म कर दो","कंफर्म कर दीजिए",
 "कन्फर्म","कंफर्म","कन्फर्म है","फिक्स कर दो","फाइनल कर दो","पक्का कर दो","पक्का कर दीजिए","डाल दो","डाल दीजिए",
 "लगा दो","लगा दीजिए","अपॉइंटमेंट कर दो","अपॉइंटमेंट बुक कर दो","बुकिंग कर दो","बुकिंग कर दीजिए","बुकिंग कर दीजिये",
 "ओके","ओके जी","ओके कर दो","यस","येस","श्योर","ऑल राइट","गो अहेड",
 "haan","han","ha","haa","hanji","haanji","ji","jee","bilkul","bilkul sahi","thik","theek","thik hai","theek hai","tik hai",
 "sahi hai","chalega","koi dikkat nahi","koi problem nahi","koi pareshani nahi","pakka","pakka hai","kar do","kar dena","kar dijiye","kar dijiyega","kar dijiye ga","kar deejiye",
 "kar de","kar dein","kar lo","kar lijiye","book karo","book kar do","book kar dijiye","confirm kar do",
 "confirm kar dijiye","confirm kar dein","fix kar do","final kar do","booking kar do","appointment book kar do",
 "dal do","daal do","laga do","manzoor hai","manjur hai","thik h","theek h"
]);
const consentFiller=/^(?:h+m+|m+h+m+|um+|uh+|ह+म्+|हम्म+|हूँ|हूं|उम्+|अच्छा|ji|jee|जी|हाँ|हां|haan|han|yes|yeah|okay|ok|ओके|ठीक है|theek hai|thik hai|sure|please|कृपया|आप|aap|sir|madam|सर|मैम)\s+/u;
const consentTail=/\s+(?:ji|jee|जी|sir|madam|सर|मैम|please|कृपया|धन्यवाद|thanks|thank you|हाँ|हां|haan|han|yes|okay|ok|ओके|ठीक है|theek hai|thik hai)$/u;
function classifyBookingConsent(statement:string):"approved"|"clarify"|"declined"{
 const normalized=statement.normalize("NFKC").toLowerCase().replace(/[\u200b-\u200d\uFEFF]/g,"").trim();
 if(!normalized||normalized.length>300)return "clarify";
 // Explicit negation takes precedence even when affirmative words follow.
 const words=normalized.replace(/['’]/g,"").replace(/[\p{P}\p{S}]/gu," ").replace(/\s+/gu," ").trim();
 // Exact conventional no-objection responses are affirmative in a final yes/no readback.
 if(!/[?？]/u.test(normalized)&&consentReplies.has(words))return "approved";
 if(/(?:\s)(?:ना|na)$/u.test(words)&&/^(?:कर दो|कर दीजिए|बुक कर दो|कन्फर्म कर दो|kar do|kar dijiye|book kar do|confirm kar do)\s+(?:ना|na)$/u.test(words)&&!/[?？]/u.test(normalized))return "approved";
 if(/(?:^|\s)(?:no|nope|not|never|dont|cannot|cant|cancel|stop|refuse|decline|नहीं|नही|मत|ना|न|रद्द|रुको|nahi|nahin|nai|mat|mana|na)(?:\s|$)/u.test(words))return "declined";
 if(/[?？]/u.test(normalized)||/(?:आवाज|आवाज़|आवाज़|सुनाई|सुन पा|लाइन पर|hear(?:ing)?|audible|listening|line par|awaaz|awaz|aawaz)/iu.test(normalized))return "clarify";
 // Strip only leading/trailing conversational fillers; never discard words
 // from the middle of a reply or infer approval from an unknown statement.
 let candidate=words;
 for(let i=0;i<8;i++){
  if(consentReplies.has(candidate))return "approved";
  const withoutPrefix=candidate.replace(consentFiller,"").trim();
  const withoutTail=candidate.replace(consentTail,"").trim();
  if(consentReplies.has(withoutPrefix)||consentReplies.has(withoutTail))return "approved";
  const next=withoutPrefix.replace(consentTail,"").trim();
  if(next===candidate)break;
  candidate=next;
 }
 return "clarify";
}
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
   :`KIA SERVICE BOOKING CONFIRMED in CRM. Tell the customer: आपकी सर्विस बुकिंग कन्फर्म हो गई है। बुकिंग नंबर ${row.booking_reference} है। ${kind==="pickup"?"पिकअप के लिए ड्राइवर निकलने से एक घंटा पहले आपको कॉल करेगा।":""} Driver allocation is handled by the service team; do not imply a specific driver has already been assigned.`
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
 const rawVehicle=normalRegistration(trim(b.vehicle_registration_number));
 const vehicle=/^[A-Z0-9]{5,20}$/.test(rawVehicle)?rawVehicle:null;
 const statement=trim(b.customer_approval_statement);
 if(name.length<2||name.length>150||!mobile||!(/^\+91[6-9]\d{9}$/).test(mobile))
  return reject("VERIFIED_CUSTOMER_REQUIRED","Ask for the customer's valid KIA CRM name and mobile. Do not invent either.");
 if(!["pickup","service"].includes(kind))return reject("INVALID_SERVICE_TYPE","Clarify pickup or workshop visit.");
 const when=requestedAt(date,time);
 if(!when)return reject("INVALID_REQUEST_DATE_TIME","Ask for a real future date and time before booking.");
 // The time is a preferred time: no capacity/day/slot constraint is applied.
 const consent=classifyBookingConsent(statement);
 if(consent==="declined")
  return reject("CUSTOMER_BOOKING_DECLINED","The customer's latest reply contains a refusal or negation. Do not book or pressure them. Respect their latest intent; if it is a correction rather than refusal, clarify the changed details before obtaining fresh agreement.");
 if(!truthy(b.customer_approved)||consent!=="approved")
  return reject("EXPLICIT_CUSTOMER_CONSENT_REQUIRED","Consent needs clarification; this is NOT a technical booking failure. Keep the selected date, time and service mode. Ask one short confirmation question in the customer's language, then immediately retry frontier_book_appointment with the customer's actual new affirmative reply and customer_approved=true. Do not say the system failed, offer a callback or end the booking flow just because this response was ambiguous. Never book without clear agreement.");
 let pickup:string|null=null,drop:string|null=null;
 if(kind==="pickup"){
  const address=(parts:string[])=>[...new Set(parts.map(x=>x.trim()).filter(Boolean))].join(", ").slice(0,500)||null;
  pickup=address([trim(b.pickup_premise),trim(b.pickup_locality),trim(b.pickup_city)]);
  drop=truthy(b.drop_same_as_pickup_confirmed)?pickup:address([trim(b.drop_premise),trim(b.drop_locality),trim(b.drop_city)]);
  // A partial or missing address does not prevent service booking; staff verifies pickup details.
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
  const keyHash=createHash("sha256").update([dealer,mobile,when,kind,pickup||"",drop||""].join("|")).digest("hex");
  const note=["KIA SERVICE BOOKING ACCEPTED — no capacity slot required",
   "Customer chosen "+date+" "+time+" IST; "+(kind==="pickup"?"pickup and drop":"service visit"),
   vehicle?"Vehicle "+vehicle:"Vehicle registration not provided","Consent: "+statement.slice(0,150),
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

import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {createHash,randomUUID,timingSafeEqual} from "node:crypto";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const respond=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
function authorized(req:Request){
 const secret=process.env.VOICE_BOOKING_AGENT_KEY,provided=req.headers.get("x-agent-booking-key");
 if(!secret||secret.length<32||!provided)return false;
 const a=Buffer.from(secret),b=Buffer.from(provided);
 return a.length===b.length&&timingSafeEqual(a,b);
}
function db(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw new Error("CONFIG_UNAVAILABLE");
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
function ist(day:string,time:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
 const at=new Date(day+"T"+time+":00+05:30");
 if(!Number.isFinite(at.valueOf())||at<=new Date())return null;
 const fmt=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(at);
 const x=(k:string)=>fmt.find(t=>t.type===k)?.value;
 return x("year")+"-"+x("month")+"-"+x("day")===day&&x("hour")+":"+x("minute")===time?at.toISOString():null;
}
export async function POST(req:Request){
 if(!authorized(req))return respond({ok:false,error:"Unauthorized"},401);
 try{
  const dealer=process.env.VOICE_BOOKING_DEALERSHIP_ID,actor=process.env.VOICE_BOOKING_ACTOR_ID;
  if(!dealer||!actor)return respond({ok:false,error:"CRM not configured"},503);
  let data:Record<string,unknown>;
  try{data=await req.json() as Record<string,unknown>;}catch{return respond({ok:false,error:"INVALID_JSON"},400);}
  const name=str(data.customer_name),mobile=str(data.mobile),vehicle=str(data.vehicle_registration_number).toUpperCase().replace(/[^A-Z0-9]/g,"");
  const rawCategory=str(data.category),details=str(data.customer_allegation),priority=str(data.priority)||"medium";
  const repeatedCallConcern=/(बार.?बार|दोबारा|repeated|again|multiple|reminder)/i.test(details)
   &&/(बुकिंग|booking|service|सर्विस|phone|फ़ोन|फोन|कॉल|call)/i.test(details);
  const category=(rawCategory==="other"||rawCategory==="service_quality")&&repeatedCallConcern
   ?"repeated_service_reminders":rawCategory;
  const casePriority=category==="repeated_service_reminders"?"medium":priority;
  const interactionId=str(data.source_interaction_id);
  const advisor=data.advisor_followup_requested!==false&&data.advisor_followup_requested!=="false";
  const day=str(data.callback_date),time=str(data.callback_time);
  if(!/^\+?[1-9][0-9]{7,14}$/.test(mobile)||name.length<2||name.length>150
   ||vehicle.length<5||vehicle.length>20||interactionId.length>150||!["service_quality","parts_not_replaced","staff_conduct","vehicle_damage","repeated_service_reminders","other"].includes(category)
   ||details.length<12||details.length>2000||!["low","medium","high"].includes(priority))
   return respond({ok:false,error:"INVALID_COMPLAINT_DETAILS"},422);
  if((day&&!time)||(!day&&time))return respond({ok:false,error:"INCOMPLETE_CALLBACK_TIME"},422);
  const at=day?ist(day,time):null;
  if(day&&!at)return respond({ok:false,error:"INVALID_CALLBACK_TIME"},422);
  // The database serializes the verified vehicle+topic, independent of LLM wording.
  // A new record gets a unique request key, while unresolved duplicates reuse the
  // existing case and append distinct attributed customer statements.
  const requestKey="v96-"+randomUUID();
  const {data:result,error}=await db().rpc("frontvox_upsert_service_complaint_v96",{
   p_dealership_id:dealer,p_created_by:actor,p_customer_name:name,p_mobile:mobile,
   p_vehicle_registration:vehicle,p_category:category,p_customer_statement:details,
   p_priority:casePriority,p_request_key:requestKey,p_source_interaction_id:interactionId||null,
   p_requested_at:at,p_need_advisor:advisor
  });
  if(error)return respond({ok:false,error:"COMPLAINT_NOT_SAVED",
   message:"CRM did not confirm the complaint. Do not say the complaint was recorded or invent a case number."},503);
  const row=Array.isArray(result)?result[0]:null;
  if(!row?.complaint_reference||!row?.complaint_id)return respond({ok:false,error:"COMPLAINT_NOT_CONFIRMED"},503);
  // Never leak a long historical CRM reference to Kajal: the public short ID
  // is a durable DB alias, not a truncated/random label invented by the model.
  const {data:caseAlias,error:aliasError}=await db().from("crm_service_complaints")
   .select("short_reference").eq("id",row.complaint_id)
   .eq("dealership_id",dealer).eq("mobile",mobile)
   .eq("vehicle_registration_number",vehicle).maybeSingle();
  if(aliasError||!caseAlias||!/^C[0-9]{5}$/.test(str(caseAlias.short_reference)))
   return respond({ok:false,error:"SHORT_CASE_REFERENCE_NOT_CONFIRMED"},503);
  const spokenReference=str(caseAlias.short_reference);
  return respond({
   ok:true,complaint_registered:true,complaint_reference:spokenReference,
   complaint_category:category,reused_case:row.reused_case===true,
   duplicate_request:row.reused_case===true,statement_added:row.statement_added===true,
   callback_recorded:row.callback_recorded===true,advisor_followup_requested:advisor,
   callback_requested_at:row.callback_recorded?at:null,
   message:"VERIFIED CRM CASE "+spokenReference+
    (row.reused_case?" already existed; reused.":" created.")+
    " State this exact case reference to caller NOW. "+
    (row.callback_recorded?"Human follow-up is queued, not guaranteed at a fixed time.":"No callback recorded.")
  });
 }catch{return respond({ok:false,error:"COMPLAINT_UNAVAILABLE"},503);}
}

/** Trusted case lookup for mid-call memory recovery; never restart greeting. */
export async function GET(req:Request){
 if(!authorized(req))return respond({ok:false,error:"Unauthorized"},401);
 const dealer=process.env.VOICE_BOOKING_DEALERSHIP_ID;
 if(!dealer)return respond({ok:false,error:"CRM_NOT_CONFIGURED"},503);
 const params=new URL(req.url).searchParams;
 const mobile=str(params.get("mobile")),vehicle=str(params.get("vehicle_registration_number")).toUpperCase().replace(/[^A-Z0-9]/g,"");
 const reference=str(params.get("complaint_reference")).toUpperCase();
 if(!/^\+?[1-9][0-9]{7,14}$/.test(mobile)||vehicle.length<5||vehicle.length>20||reference.length>40)
  return respond({ok:false,error:"INVALID_CASE_LOOKUP"},422);
 try{
  const client=db();
  let query=client.from("crm_service_complaints")
   .select("id,reference,short_reference,category,priority,status,created_at,updated_at")
   .eq("dealership_id",dealer).eq("mobile",mobile)
   .eq("vehicle_registration_number",vehicle)
   .in("status",["open","in_review"]).order("created_at",{ascending:false}).limit(8);
  if(reference)query=query.eq(/^C[0-9]{5}$/.test(reference)?"short_reference":"reference",reference);
  const {data:cases,error}=await query;
  if(error)return respond({ok:false,error:"CASE_LOOKUP_UNAVAILABLE"},503);
  const newest=(cases||[])[0];
  if(!newest)return respond({ok:true,case_found:false,complaint_reference:null,
   message:"No matching open case for this exact customer vehicle. Do not invent a reference."});
  if(!/^C[0-9]{5}$/.test(str(newest.short_reference)))return respond({ok:false,error:"SHORT_CASE_REFERENCE_NOT_CONFIRMED"},503);
  const [{data:statements,error:statementError},{data:callbacks,error:callbackError}]=await Promise.all([
   client.from("crm_service_complaint_statements").select("customer_statement,created_at")
    .eq("complaint_id",newest.id).order("created_at",{ascending:false}).limit(5),
   client.from("crm_callbacks").select("id,status,requested_at")
    .eq("dealership_id",dealer).eq("mobile",mobile)
    .like("notes","Complaint "+newest.reference+":%")
    .order("created_at",{ascending:false}).limit(5)
  ]);
  if(statementError||callbackError)return respond({ok:false,error:"CASE_LOOKUP_UNAVAILABLE"},503);
  return respond({ok:true,case_found:true,complaint_reference:newest.short_reference,
   case_status:newest.status,complaint_category:newest.category,priority:newest.priority,
   customer_statements:(statements||[]).map(v=>v.customer_statement),
   human_followup_pending:(callbacks||[]).some(v=>["pending","scheduled","in_progress"].includes(v.status)),
   message:"Existing verified case "+newest.short_reference+". Repeat this exact reference to the customer. Never create a duplicate case or claim a completed callback."});
 }catch{return respond({ok:false,error:"CASE_LOOKUP_UNAVAILABLE"},503);}
}

/** Append one customer clarification without making a second case or callback. */
export async function PATCH(req:Request){
 if(!authorized(req))return respond({ok:false,error:"UNAUTHORIZED"},401);
 const dealer=process.env.VOICE_BOOKING_DEALERSHIP_ID;
 if(!dealer)return respond({ok:false,error:"CRM_NOT_CONFIGURED"},503);
 let body:Record<string,unknown>;
 try{body=await req.json() as Record<string,unknown>;}catch{return respond({ok:false,error:"INVALID_JSON"},400);}
 const mobile=str(body.mobile),vehicle=str(body.vehicle_registration_number).toUpperCase().replace(/[^A-Z0-9]/g,"");
 const reference=str(body.complaint_reference).toUpperCase(),statement=str(body.customer_statement);
 const source=str(body.source_interaction_id);
 if(!/^\+?[1-9][0-9]{7,14}$/.test(mobile)||vehicle.length<5||vehicle.length>20||
    !/^(?:C[0-9]{5}|CMP-[A-Z0-9]{6,30})$/.test(reference)||statement.length<12||statement.length>2000||
    source.length>150||body.customer_approved!==true)
  return respond({ok:false,error:"INVALID_COMPLAINT_UPDATE"},422);
 try{
  const client=db();
  const {data:caseRow,error:readError}=await client.from("crm_service_complaints")
   .select("id,reference,short_reference,status").eq("dealership_id",dealer).eq("mobile",mobile)
   .eq("vehicle_registration_number",vehicle).eq(/^C[0-9]{5}$/.test(reference)?"short_reference":"reference",reference)
   .in("status",["open","in_review"]).maybeSingle();
  if(readError)return respond({ok:false,error:"COMPLAINT_LOOKUP_FAILED"},503);
  if(!caseRow)return respond({ok:false,error:"COMPLAINT_NOT_FOUND"},404);
  if(!/^C[0-9]{5}$/.test(str(caseRow.short_reference)))return respond({ok:false,error:"SHORT_CASE_REFERENCE_NOT_CONFIRMED"},503);
  const normalized=statement.trim().replace(/\s+/g," ").toLowerCase();
  const hash=createHash("sha256").update(normalized,"utf8").digest("hex");
  const {error}=await client.from("crm_service_complaint_statements").insert({
   complaint_id:caseRow.id,statement_hash:hash,customer_statement:statement,
   source_interaction_id:source||null
  });
  if(error&&error.code!=="23505")return respond({ok:false,error:"COMPLAINT_UPDATE_NOT_SAVED"},503);
  return respond({ok:true,complaint_reference:caseRow.short_reference,reused_case:true,
   statement_added:!error,callback_created:false,
   message:error?"Customer clarification was already present on the existing case.":"Customer clarification appended to the same case. No callback created."});
 }catch{return respond({ok:false,error:"COMPLAINT_UPDATE_UNAVAILABLE"},503);}
}

import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {createHash,timingSafeEqual} from "node:crypto";
import {normalizePhone} from "@/lib/sarvam/recipient-validation";

export const runtime="nodejs";
export const dynamic="force-dynamic";

const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const str=(value:unknown)=>typeof value==="string"?value.trim():"";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const confirmed=/\b(?:yes|okay|ok|sure|please call|call me)\b|हाँ|हां|जी हाँ|जी हां|ठीक है|बिलकुल|बिल्कुल|कर लेना|कर लीजिए|फोन कर/i;
const declined=/नहीं|मत करो|मत करना|don't|do not|never|no calls|ना करना/i;

function authorized(request:Request){
 const secret=process.env.VOICE_BOOKING_AGENT_KEY;
 const supplied=request.headers.get("x-agent-booking-key");
 if(!secret||secret.length<32||!supplied)return false;
 const actual=Buffer.from(supplied),expected=Buffer.from(secret);
 return actual.length===expected.length&&timingSafeEqual(actual,expected);
}
function validDate(value:string):boolean {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const day=new Date(value+"T00:00:00.000Z");
 return Number.isFinite(day.getTime())&&day.toISOString().slice(0,10)===value;
}
function validFutureIstDate(date:string):boolean{
 if(!validDate(date))return false;
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
 const part=(key:string)=>parts.find(p=>p.type===key)?.value??"";
 const local=part("year")+"-"+part("month")+"-"+part("day");
 const days=Math.round((Date.parse(date+"T00:00:00.000Z")-Date.parse(local+"T00:00:00.000Z"))/86400000);
 return days>=0&&days<=90;
}
function callbackTime(date:string,time:string):string|null{
 if(!/^(?:0[9]|1[0-7]):[0-5]\d$|^18:00$/.test(time))return null;
 const at=new Date(date+"T"+time+":00+05:30");
 if(!Number.isFinite(at.getTime())||at<=new Date())return null;
 const fmt=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(at);
 const get=(part:string)=>fmt.find(x=>x.type===part)?.value||"";
 return get("year")+"-"+get("month")+"-"+get("day")===date&&get("hour")+":"+get("minute")===time?at.toISOString():null;
}
function nameKey(value:string){
 return value.toLowerCase().replace(/^(?:mrs?|ms|dr)\.?\s*/,"").replace(/[^a-z]/g,"");
}
function consented(value:unknown){
 return ["granted","consented","confirmed","approved","opted_in","opted-in","yes","true"].includes(str(value).toLowerCase());
}
export async function POST(request:Request){
 if(!authorized(request))return reply({ok:false,error:"UNAUTHORIZED"},401);
 try{
  // KIA tenant and actor MUST be configured separately from the MG appointment
  // and complaint keys. Never accept a dealership ID from the model's body.
  const dealer=process.env.VOICE_KIA_FOLLOWUP_DEALERSHIP_ID||"";
  const actor=process.env.VOICE_KIA_FOLLOWUP_ACTOR_ID||"";
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL||"";
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY||"";
  if(!uuid.test(dealer)||!uuid.test(actor)||!url||!key)
   return reply({ok:false,error:"KIA_FOLLOWUP_NOT_CONFIGURED"},503);
  const input=await request.json() as Record<string,unknown>;
  const mobile=normalizePhone(str(input.mobile));
  const name=str(input.customer_name);
  const date=str(input.followup_date);
  const time=str(input.followup_time);
  const quote=str(input.customer_approval_statement);
  const reason=str(input.reason);
  if(!mobile||!mobile.match(/^\+91[6-9]\d{9}$/)||name.length<2||name.length>150||
   !validFutureIstDate(date)||reason.length<8||reason.length>450||quote.length<2||quote.length>400)
   return reply({ok:false,error:"INVALID_FOLLOWUP_INPUT"},422);
  if(input.customer_approved!==true||!confirmed.test(quote)||declined.test(quote))
   return reply({ok:false,error:"CUSTOMER_FOLLOWUP_CONSENT_REQUIRED"},422);
  const at=time?callbackTime(date,time):null;
  if(time&&!at)return reply({ok:false,error:"INVALID_CUSTOMER_FOLLOWUP_TIME"},422);

  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const [dealerLookup,actorLookup,customerLookup,suppressionLookup]=await Promise.all([
   db.from("dealerships").select("name,is_active,mobile").eq("id",dealer).maybeSingle(),
   db.from("memberships").select("user_id").eq("dealership_id",dealer)
    .eq("user_id",actor).maybeSingle(),
   db.from("customers").select("id,name,consent_status,do_not_call").eq("dealership_id",dealer)
    .in("mobile",[mobile,mobile.slice(3),mobile.slice(1)]).limit(3),
   db.from("crm_contact_suppressions").select("id").eq("dealership_id",dealer)
    .in("mobile",[mobile,mobile.slice(3),mobile.slice(1)]).limit(1)
  ]);
  if(dealerLookup.error||!dealerLookup.data?.is_active||
   !/kia/i.test(dealerLookup.data.name||"")||
   normalizePhone(dealerLookup.data.mobile||"")!=="+919654264367")
   return reply({ok:false,error:"KIA_TENANT_NOT_VERIFIED"},503);
  if(actorLookup.error||!actorLookup.data)
   return reply({ok:false,error:"KIA_FOLLOWUP_ACTOR_NOT_VERIFIED"},503);
  if(customerLookup.error||suppressionLookup.error)
   return reply({ok:false,error:"CUSTOMER_AUTHORIZATION_LOOKUP_FAILED"},503);
  if(suppressionLookup.data?.length)return reply({ok:false,error:"CUSTOMER_DO_NOT_CALL"},409);
  const matching=(customerLookup.data||[]).filter(c=>nameKey(c.name||"")===nameKey(name));
  if(matching.length!==1||matching[0].do_not_call)
   return reply({ok:false,error:"KIA_CUSTOMER_CONSENT_NOT_VERIFIED"},403);
  // Imported dealership campaigns are certified and DNC-screened at upload;
  // the sync RPC deliberately stores newly imported master contacts as
  // consent_status='unverified'. Do not reject those campaign-certified
  // contacts solely because no second manual master-consent update happened.
  // Still reject declined/revoked consent and require an APPROVED + actually
  // launched signed/snapshotted KIA cohort for the exact CRM customer.
  if(!consented(matching[0].consent_status)){
   if(str(matching[0].consent_status).toLowerCase()!=="unverified")
    return reply({ok:false,error:"KIA_CUSTOMER_CONSENT_NOT_VERIFIED"},403);
   const rows=await db.from("customer_import_rows").select("batch_id,status,source_data")
    .eq("dealership_id",dealer).eq("customer_id",matching[0].id)
    .in("status",["IMPORTED","MATCHED"]).limit(100);
   if(rows.error)return reply({ok:false,error:"CUSTOMER_AUTHORIZATION_LOOKUP_FAILED"},503);
   const verifiedBatchIds=[...new Set((rows.data||[])
    .filter(row=>row.source_data?.entry_type==="Campaign").map(row=>row.batch_id as string))];
   if(!verifiedBatchIds.length)return reply({ok:false,error:"KIA_CUSTOMER_CONSENT_NOT_VERIFIED"},403);
   const batches=await db.from("customer_import_batches").select("id,filename")
    .eq("dealership_id",dealer).in("id",verifiedBatchIds).limit(100);
   if(batches.error)return reply({ok:false,error:"CUSTOMER_AUTHORIZATION_LOOKUP_FAILED"},503);
   const approvedIds=(batches.data||[]).map(b=>String(b.filename||"").match(/^campaign-([a-f0-9-]{36})\.csv$/i)?.[1])
    .filter((id):id is string=>!!id);
   if(!approvedIds.length)return reply({ok:false,error:"KIA_CUSTOMER_CONSENT_NOT_VERIFIED"},403);
   const approved=await db.from("campaigns").select("id").eq("dealership_id",dealer)
    .eq("status","APPROVED").in("id",approvedIds);
   if(approved.error)return reply({ok:false,error:"CUSTOMER_AUTHORIZATION_LOOKUP_FAILED"},503);
   const ids=(approved.data||[]).map(row=>row.id);
   if(!ids.length)return reply({ok:false,error:"KIA_CUSTOMER_CONSENT_NOT_VERIFIED"},403);
   const snapshots=await db.from("voice_campaign_input_snapshots").select("campaign_id")
    .eq("dealership_id",dealer).in("campaign_id",ids).limit(1);
   if(snapshots.error)return reply({ok:false,error:"CUSTOMER_AUTHORIZATION_LOOKUP_FAILED"},503);
   if(!snapshots.data?.length)return reply({ok:false,error:"KIA_CUSTOMER_CONSENT_NOT_VERIFIED"},403);
  }

  // This tool writes a HUMAN callback-workflow task only. The AI callback cron
  // remains separately disabled/allowlisted; do not promise an automatic call.
  const requestKey=createHash("sha256").update("kia-service-followup|"+dealer+"|"+mobile+"|"+date).digest("hex");
  const prior=await db.from("crm_callbacks")
   .select("id,status,customer_followup_date,preferred_callback_at")
   .eq("dealership_id",dealer).eq("customer_followup_request_key",requestKey).maybeSingle();
  if(prior.error)return reply({ok:false,error:"FOLLOWUP_LOOKUP_FAILED"},503);
  if(prior.data){
   if(!["pending","scheduled","in_progress"].includes(prior.data.status))
    return reply({ok:false,error:"PREVIOUS_FOLLOWUP_CLOSED_REVIEW_REQUIRED"},409);
   if(time&&prior.data.preferred_callback_at!==at)
    return reply({ok:false,error:"EXISTING_FOLLOWUP_TIME_CHANGE_REQUIRES_STAFF_REVIEW"},409);
   // Never echo a newly proposed time as confirmed when an earlier record
   // was actually saved without that time.
   return reply({ok:true,followup_recorded:true,followup_id:prior.data.id,duplicate_request:true,
    followup_date:date,followup_time:prior.data.preferred_callback_at?time||null:null,
    callback_mode:"human",automated_call_scheduled:false,
    message:"Existing KIA staff follow-up is on record; automatic AI calling is not scheduled."});
  }
  const other=await db.from("crm_callbacks").select("id,status,customer_followup_date")
   .eq("dealership_id",dealer).eq("mobile",mobile).eq("callback_mode","human")
   .in("status",["pending","scheduled","in_progress"])
   .not("customer_followup_date","is",null).limit(20);
  if(other.error)return reply({ok:false,error:"FOLLOWUP_CONFLICT_LOOKUP_FAILED"},503);
  if(other.data?.length)return reply({ok:false,error:"EXISTING_FOLLOWUP_DATE_REQUIRES_STAFF_REVIEW"},409);

  const notes=("KIA customer-approved service reminder follow-up. Customer agreed date: "+date+
   (time?" at "+time+" IST. ":"; exact time not agreed. ")+
   "Customer consent: "+quote+". Reason: "+reason+
   ". This is a human CRM follow-up task, NOT a confirmed automatic Kajal outbound call.").slice(0,2000);
  const inserted=await db.from("crm_callbacks").insert({
   dealership_id:dealer,customer_id:matching[0].id,customer_name:name,mobile,
   status:"pending",priority:"medium",requested_at:new Date().toISOString(),
   preferred_callback_at:at,customer_followup_date:date,
   customer_followup_request_key:requestKey,notes,source:"manual",created_by:actor,
   callback_mode:"human",ai_dispatch_status:"none"
  }).select("id,customer_followup_date,preferred_callback_at").single();
  if(inserted.error||!inserted.data){
   if(inserted.error?.code==="23505"){
    const found=await db.from("crm_callbacks").select("id").eq("dealership_id",dealer)
     .eq("customer_followup_request_key",requestKey).maybeSingle();
    if(found.data)return reply({ok:true,followup_recorded:true,followup_id:found.data.id,
     duplicate_request:true,followup_date:date,followup_time:time||null,
     callback_mode:"human",automated_call_scheduled:false});
   }
   return reply({ok:false,error:"KIA_FOLLOWUP_NOT_SAVED"},503);
  }
  return reply({ok:true,followup_recorded:true,followup_id:inserted.data.id,
   followup_date:inserted.data.customer_followup_date,
   followup_time:time||null,callback_mode:"human",automated_call_scheduled:false,
   message:"Verified KIA human follow-up task saved in CRM. An AI call is NOT scheduled or guaranteed."});
 }catch{
  return reply({ok:false,error:"KIA_FOLLOWUP_UNAVAILABLE"},503);
 }
}

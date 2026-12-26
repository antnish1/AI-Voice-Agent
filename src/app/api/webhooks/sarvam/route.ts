import {classifyHumanTranscript,processVerifiedCallActions} from "@/lib/sarvam/call-actions";
import {normalizeTranscript,preferTranscript} from "@/lib/sarvam/transcript";
import {normalizePhone} from "@/lib/sarvam/recipient-validation";
import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const fail=(status:number,reason:string)=>NextResponse.json({error:reason},{status,headers:{"Cache-Control":"no-store"}});
type SarvamPayload={
 app_id?:unknown;attempt_id?:unknown;campaign_id?:unknown;user_phone_number?:unknown;
 interaction_id?:unknown;connectivity_status?:unknown;completion_status?:unknown;
 output_agent_variables?:unknown; duration?:unknown;start_datetime?:unknown;end_datetime?:unknown;interaction_transcript?:unknown;
};
function textOf(value:unknown,max=200){return typeof value==="string"?value.slice(0,max):"";}
function iso(value:unknown){if(typeof value!=="string"||!value)return null;const d=new Date(value);return Number.isFinite(d.getTime())?d.toISOString():null;}
function safeTranscript(value:unknown){return normalizeTranscript(value).slice(0,150);}
export async function POST(req:NextRequest){
 const secret=process.env.SARVAM_WEBHOOK_SIGNING_SECRET;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const adminKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!secret||!url||!adminKey)return fail(503,"Sarvam webhook not configured");
 const signature=req.headers.get("sarvam-signature")??"";
 const timestamp=req.headers.get("sarvam-timestamp")??"";
 if(!/^sha256=[a-f0-9]{64}$/i.test(signature)||!/^\d{10}$/.test(timestamp))return fail(401,"Signature required");
 const seconds=Number(timestamp);
 if(!Number.isSafeInteger(seconds)||Math.abs(Date.now()-seconds*1000)>300000)return fail(401,"Webhook timestamp expired");
 const raw=await req.text();
 if(raw.length>256000)return fail(413,"Payload too large");
 const encoder=new TextEncoder();
 const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const mac=new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(timestamp+"."+raw)));
 const expected="sha256="+Array.from(mac).map(b=>b.toString(16).padStart(2,"0")).join("");
 // Compare the fixed-size hex values without early exit.
 let mismatch=0;const observed=signature.toLowerCase();for(let i=0;i<expected.length;i++)mismatch|=expected.charCodeAt(i)^observed.charCodeAt(i);
 if(mismatch!==0)return fail(401,"Invalid webhook signature");
 let payload:SarvamPayload;
 try{payload=JSON.parse(raw) as SarvamPayload;}catch{return fail(400,"Malformed payload");}
 const attempt=textOf(payload.attempt_id),campaign=textOf(payload.campaign_id),agent=textOf(payload.app_id);
 if(attempt.length<3||agent.length<3)return fail(400,"Required Sarvam identifiers missing");
 const phone=textOf(payload.user_phone_number,25);
 if(phone&&!/^\+?[1-9]\d{7,14}$/.test(phone))return fail(400,"Invalid phone number");
 const admin=createClient(url,adminKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const connectivity=textOf(payload.connectivity_status,30);
 const completion=textOf(payload.completion_status,30);
 const status=connectivity==="connected"?"answered":connectivity==="busy"?"busy":connectivity==="no_answer"?"no_answer":connectivity==="failed"||completion==="failed"?"failed":"other";
 const duration=typeof payload.duration==="number"&&Number.isFinite(payload.duration)?Math.max(0,Math.min(86400,Math.round(payload.duration))):null;
 const output=payload.output_agent_variables&&typeof payload.output_agent_variables==="object"&&!Array.isArray(payload.output_agent_variables)?payload.output_agent_variables:null;
 const common={status,duration_seconds:duration,started_at:iso(payload.start_datetime),ended_at:iso(payload.end_datetime),output_variables:output,last_synced_at:new Date().toISOString()};
 // Verified single-appointment reminder campaigns are deliberately separate
 // from sales campaigns and cannot create or update an appointment.
 if(campaign){
  const {data:reminder,error:reminderLookupError}=await admin.from("crm_booking_reminders")
    .select("id,dealership_id,appointment_id,dispatch_status,crm_appointments!inner(mobile)")
    .eq("sarvam_campaign_id",campaign).maybeSingle();
  if(reminderLookupError)return fail(503,"Reminder lookup unavailable");
  if(reminder){
   const booking=reminder.crm_appointments as unknown as {mobile:string}|null;
   if(agent!=="Kajal---App-02719169-df7b"||!phone||!booking||normalizePhone(phone)!==normalizePhone(booking.mobile))
    return fail(422,"Reminder agent or number mismatch");
   const human=classifyHumanTranscript(safeTranscript(payload.interaction_transcript));
   const reached=status==="answered"&&human==="human";
   const update={
    dispatch_status:reached?"answered":status==="answered"&&human==="unknown"?"unknown":"unreachable",
    status:reached?"completed":"missed",
    actual_contact_at:reached?new Date().toISOString():null,
    sarvam_interaction_id:textOf(payload.interaction_id,200)||null,
    provider_outcome:(human==="voicemail"?"voicemail":status).slice(0,90),
    updated_at:new Date().toISOString()
   };
   const {error:saved}=await admin.from("crm_booking_reminders").update(update)
     .eq("id",reminder.id).eq("dealership_id",reminder.dealership_id)
     .in("dispatch_status",["submitted","campaign_created","unknown"]);
   if(saved)return fail(503,"Could not reconcile reminder call result");
   if(reached&&output&&String((output as Record<string,unknown>).do_not_call??"").toLowerCase()==="true"){
    const {error:stopError}=await admin.from("crm_contact_suppressions").upsert({
     dealership_id:reminder.dealership_id,mobile:phone,reason:"explicit_opt_out"
    },{onConflict:"dealership_id,mobile"});
    if(stopError)return fail(503,"Do-not-call suppression unavailable");
   }
   return NextResponse.json({ok:true,reminder:true},{headers:{"Cache-Control":"no-store"}});
  }
 }
 if(!campaign){
  // A signed standalone outbound AI callback is identified only by its server-saved
  // Sarvam attempt ID. Webhook metadata cannot supply or override tenant identity.
  const {data:callback,error:callbackError}=await admin.from("crm_callbacks")
   .select("id,dealership_id,mobile,customer_id,customer_name,ai_attempt_id,ai_dispatch_status")
   .eq("ai_attempt_id",attempt).eq("callback_mode","ai").maybeSingle();
  if(callbackError)return fail(503,"Callback attempt lookup unavailable");
  if(callback){
   if(agent!=="Conversatio-95f7d6e8-61a2"||!phone||normalizePhone(phone)!==normalizePhone(callback.mobile))
    return fail(422,"Callback agent or destination mismatch");
   const human=classifyHumanTranscript(safeTranscript(payload.interaction_transcript));
   const connected=status==="answered"&&human==="human";
   const unverifiedAnswer=status==="answered"&&human==="unknown";
   const update={
    ai_dispatch_status:connected?"completed":unverifiedAnswer?"unknown":"failed",
    status:connected?"completed":unverifiedAnswer?"in_progress":"missed",
    ai_interaction_id:textOf(payload.interaction_id,200)||null,
    ai_last_outcome:connected?"answered":unverifiedAnswer?"connected_unverified":human==="voicemail"?"voicemail":status
   };
   // Persist the return call in the normal CRM call log as well as the callback row.
   // The signed attempt ID is unique per dealership, so retries of the webhook
   // can update the same record without creating duplicate calls.
   const followupTranscript=safeTranscript(payload.interaction_transcript);
   const callRecord={
    dealership_id:callback.dealership_id,sarvam_attempt_id:attempt,
    sarvam_campaign_id:null,sarvam_interaction_id:textOf(payload.interaction_id,200)||null,
    agent_id:agent,dialed_number:phone,customer_id:callback.customer_id,
    ...common,output_variables:{...(output??{}),customer_name:callback.customer_name,callback_source_id:callback.id},human_status:human,
    ...(followupTranscript.length?{transcript:followupTranscript}:{})
   };
   const savedCall=await admin.from("voice_call_records").upsert(callRecord,{onConflict:"dealership_id,sarvam_attempt_id"});
   if(savedCall.error)return fail(503,"Could not save signed AI callback call log");
   const saved=await admin.from("crm_callbacks").update(update)
    .eq("id",callback.id).eq("dealership_id",callback.dealership_id)
    .eq("ai_attempt_id",attempt).in("ai_dispatch_status",["submitted","unknown","claimed"]);
   if(saved.error)return fail(503,"Could not reconcile AI callback result");
   return NextResponse.json({ok:true},{headers:{"Cache-Control":"no-store"}});
  }
  const {data:test,error}=await admin.from("voice_test_call_requests").select("id,agent_id").eq("sarvam_attempt_id",attempt).maybeSingle();
  if(error)return fail(503,"Test attempt lookup unavailable");
  if(!test||test.agent_id!==agent)return fail(422,"Unlinked test attempt");
  const prior=await admin.from("voice_test_call_results").select("transcript,interaction_id").eq("request_id",test.id).maybeSingle();if(prior.error||prior.data?.interaction_id&&prior.data.interaction_id!==textOf(payload.interaction_id))return fail(503,"Test transcript reconciliation unavailable");
  const transcript=preferTranscript(prior.data?.transcript,safeTranscript(payload.interaction_transcript));
  const {error:save}=await admin.from("voice_test_call_results").upsert({request_id:test.id,interaction_id:textOf(payload.interaction_id)||null,...common,...(transcript.length?{transcript}:{})},{onConflict:"request_id"});
  if(save)return fail(503,"Unable to persist test result");
  return NextResponse.json({ok:true},{headers:{"Cache-Control":"no-store"}});
 }
 // Never take a tenant ID from a webhook payload or metadata. The verified Sarvam
 // campaign ID must already be explicitly linked to an internal CRM campaign.
 const {data:originalLink,error:lookupError}=await admin.from("voice_campaign_links").select("dealership_id,agent_id,campaign_id").eq("sarvam_campaign_id",campaign).maybeSingle();
 if(lookupError)return fail(503,"Campaign lookup unavailable");
 let link=originalLink;
 let retryVersion:number|null=null;
 if(!link){
  const {data:retry,error:retryError}=await admin.from("voice_campaign_manual_retry_requests")
   .select("campaign_id,dealership_id,recipient_phone,state,retry_agent_id,retry_agent_version").eq("provider_campaign_id",campaign).eq("recipient_phone",normalizePhone(phone??"")??"").maybeSingle();
  if(retryError)return fail(503,"Retry campaign lookup unavailable");
  if(retry&&["submitting","submitted","completed","needs_reconciliation"].includes(retry.state)){
   const {data:snapshot,error:snapshotError}=await admin.from("voice_campaign_input_snapshots")
    .select("agent_id").eq("campaign_id",retry.campaign_id).eq("dealership_id",retry.dealership_id).maybeSingle();
   if(snapshotError||!snapshot)return fail(503,"Retry agent verification unavailable");
   if(normalizePhone(phone??"")!==normalizePhone(retry.recipient_phone))return fail(422,"Retry recipient mismatch");
   if(retry.retry_agent_id&&retry.retry_agent_id!==snapshot.agent_id)return fail(422,"Retry agent mismatch");
   retryVersion=retry.retry_agent_version;
   link={campaign_id:retry.campaign_id,dealership_id:retry.dealership_id,agent_id:snapshot.agent_id};
  }
 }
 if(!link)return fail(422,"Unlinked Sarvam campaign");
 if(link.agent_id!==agent)return fail(422,"Agent/campaign mismatch");
 const record={
  dealership_id:link.dealership_id,sarvam_attempt_id:attempt,sarvam_campaign_id:campaign,agent_id:agent,
  sarvam_interaction_id:textOf(payload.interaction_id,200)||null,dialed_number:phone||null,
  ...common,...(retryVersion?{output_variables:{...(output??{}),agent_version:retryVersion}}:{})
 };
 const existing=record.sarvam_interaction_id?await admin.from("voice_call_records").select("id,transcript").eq("dealership_id",link.dealership_id).eq("sarvam_interaction_id",record.sarvam_interaction_id).maybeSingle():{data:null,error:null};
 if(existing.error)return fail(503,"Interaction reconciliation unavailable");
 const prior=await admin.from("voice_call_records").select("id,transcript,sarvam_interaction_id").eq("dealership_id",link.dealership_id).eq("sarvam_attempt_id",attempt).maybeSingle();if(prior.error||existing.data&&prior.data&&existing.data.id!==prior.data.id||prior.data?.sarvam_interaction_id&&record.sarvam_interaction_id&&prior.data.sarvam_interaction_id!==record.sarvam_interaction_id)return fail(503,"Attempt reconciliation unavailable");
 const transcript=preferTranscript(existing.data?.transcript??prior.data?.transcript,safeTranscript(payload.interaction_transcript));const savedRecord={...record,...(transcript.length?{transcript}:{})};
 const {error:saveError}=existing.data?await admin.from("voice_call_records").update(savedRecord).eq("id",existing.data.id).eq("dealership_id",link.dealership_id):await admin.from("voice_call_records").upsert(savedRecord,{onConflict:"dealership_id,sarvam_attempt_id"});
 if(saveError)return fail(503,"Unable to persist verified call result");
 // Link every signed provider attempt to the originating manual retry audit.
 if(!originalLink){
  const {data:retryLink,error:retryLookupError}=await admin.from("voice_campaign_manual_retry_requests")
   .select("id").eq("provider_campaign_id",campaign).eq("dealership_id",link.dealership_id).eq("recipient_phone",normalizePhone(phone??"")??"").maybeSingle();
  if(retryLookupError||!retryLink)return fail(503,"Manual retry lookup unavailable");
  const {error:auditError}=await admin.from("voice_campaign_manual_retry_events").insert({
   retry_request_id:retryLink.id,event_type:"signed_call_outcome",
   detail:{provider_attempt_id:attempt,status,provider_campaign_id:campaign}
  });
  if(auditError)return fail(503,"Manual retry outcome audit unavailable");
 }
 // Convert verified post-call outcomes into private staff tasks only after the
 // signed provider record is safely persisted. Duplicate webhook deliveries are
 // idempotent via source_call_record_id/unique CRM action constraints.
 if(status==="answered"&&output){
  const {data:verifiedCall,error:readError}=await admin.from("voice_call_records")
   .select("id,dealership_id,sarvam_campaign_id,sarvam_interaction_id,dialed_number,transcript,output_variables,ended_at,started_at,attempted_at,status,human_status")
   .eq("dealership_id",link.dealership_id).eq("sarvam_attempt_id",attempt).maybeSingle();
  if(readError||!verifiedCall)return fail(503,"Verified call handoff unavailable");
  try{await processVerifiedCallActions(admin,verifiedCall);}catch(e){
   console.error("Verified voice follow-through unavailable",{campaignId:link.campaign_id,callId:verifiedCall.id});
   return fail(503,"Verified call handoff pending retry");
  }
 }
 // Receipt is secondary to the uniquely keyed, idempotent call record.
 const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(raw)));
 const hash=Array.from(digest).map(b=>b.toString(16).padStart(2,"0")).join("");
 await admin.from("voice_webhook_receipts").upsert({dealership_id:link.dealership_id,delivery_id:attempt,payload_hash:hash},{onConflict:"dealership_id,delivery_id"});
 return NextResponse.json({ok:true},{headers:{"Cache-Control":"no-store"}});
}
export async function GET(){return fail(405,"Method not allowed");}

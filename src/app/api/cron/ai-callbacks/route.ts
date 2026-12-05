import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {timingSafeEqual} from "node:crypto";
import {sarvamPost,sarvamPath,callingEnabled,SarvamRequestError,friendlySarvamFailure} from "@/lib/sarvam/outbound-provider";
import {normalizePhone} from "@/lib/sarvam/recipient-validation";
import {inCallbackCallingWindow} from "@/lib/sarvam/ai-callback-policy";


export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;

const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"no-store"}});
const safe=(v:unknown)=>typeof v==="string"?v:"";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const id="Conversatio-95f7d6e8-61a2";
export async function GET(request:Request){
 const secret=process.env.CRON_SECRET;
 if(!secret)return json({error:"Cron secret not configured"},503);
 const got=Buffer.from(request.headers.get("authorization")??""),want=Buffer.from("Bearer "+secret);
 if(got.length!==want.length||!timingSafeEqual(got,want))return json({error:"Unauthorized"},401);
 if(process.env.ENABLE_AI_CALLBACKS!=="true"||!callingEnabled("campaign"))return json({enabled:false,submitted:0});
 // An explicitly pinned callback-capable committed Sarvam version is required.
 // This is deliberately independent of the main campaign default (which can remain V65).
 const allowlist=(process.env.AI_CALLBACK_ALLOWED_NUMBERS??"").split(",")
  .map(x=>normalizePhone(x.trim())).filter((x):x is string=>Boolean(x));
 const uniqueAllowed=[...new Set(allowlist)];
 // No unrestricted calling in QA: empty/malformed allowlists fail CLOSED.
 if(!uniqueAllowed.length||uniqueAllowed.length>5)
  return json({enabled:false,reason:"Explicit small callback test allowlist required",submitted:0});
 const activation=process.env.AI_CALLBACK_ACTIVATED_AT;
 const activationDate=activation?new Date(activation):new Date(NaN);
 if(!activation||!Number.isFinite(activationDate.getTime())||activationDate.getTime()>Date.now())
  return json({enabled:false,reason:"Callback activation timestamp missing, invalid or in the future",submitted:0});
 const allowedDealership=process.env.AI_CALLBACK_ALLOWED_DEALERSHIP_ID??"";
 // Instant-outbound supports only the recipient number in user_config.
 // A dedicated callback-only agent with safe fixed dealership defaults is used
 // until a secured on-start CRM context lookup is available.
 if(!uuid.test(allowedDealership)||process.env.AI_CALLBACK_CONTEXT_MODE!=="generic_v77")
  return json({enabled:false,reason:"Callback-only agent context has not been explicitly provisioned",submitted:0});
 const callbackVersion=Number(process.env.AI_CALLBACK_AGENT_VERSION??"");
 if(!Number.isInteger(callbackVersion)||callbackVersion<77||callbackVersion>999)
  return json({enabled:false,reason:"A committed callback-capable Kajal version must be explicitly pinned",submitted:0});
 if(!process.env.SARVAM_STORED_WEBHOOK_ID)return json({error:"Signed Sarvam webhook is mandatory"},503);
 if(!process.env.SARVAM_API_KEY||!process.env.SARVAM_ORG_ID||!process.env.SARVAM_WORKSPACE_ID)return json({error:"Sarvam connection unavailable"},503);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return json({error:"Service database unavailable"},503);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:profile,error:profileError}=await db.from("global_voice_defaults")
  .select("agent_id,app_version,connection_id,caller_number,active").eq("singleton",true).maybeSingle();
 // Never claim any queued jobs until a callback-aware committed voice profile is selected.
 if(profileError||!profile?.active||profile.agent_id!==id||!profile.connection_id||!normalizePhone(profile.caller_number))
  return json({enabled:false,reason:"Verified Kajal caller connection not configured",submitted:0});
 const now=new Date();
 if(!inCallbackCallingWindow(now))return json({enabled:true,reason:"Outside authorized IST callback hours",submitted:0});
 const {data:due,error}=await db.from("crm_callbacks")
  .select("id,dealership_id,customer_id,mobile,created_at,requested_at,source_call_record_id,ai_retry_count")
  .eq("callback_mode","ai").eq("ai_dispatch_status","queued").eq("status","scheduled")
  .gte("created_at",activationDate.toISOString())
  .gte("requested_at",new Date(now.getTime()-30*60_000).toISOString())
  .lte("requested_at",now.toISOString())
  .order("requested_at").limit(5);
 if(error)return json({error:"Callback queue unavailable"},503);
 let submitted=0,blocked=0,unknown=0;
 for(const job of due??[]){
  const eligiblePhone=normalizePhone(job.mobile);
  // Do not even claim a queue row for an unauthorized test participant.
  if(!eligiblePhone||!uniqueAllowed.includes(eligiblePhone))continue;
  if(job.dealership_id!==allowedDealership)continue;
  if(new Date(job.created_at).getTime()<activationDate.getTime())continue;
  // Conditional UPDATE is the single-winner claim across concurrent cron executions.
  const claim=await db.from("crm_callbacks").update({ai_dispatch_status:"claimed",ai_claimed_at:new Date().toISOString()})
   .eq("id",job.id).eq("dealership_id",job.dealership_id).eq("callback_mode","ai")
   .eq("ai_dispatch_status","queued").eq("status","scheduled").select("id").maybeSingle();
  if(claim.error||!claim.data)continue;
  const fail=async(reason:string)=>{blocked++;await db.from("crm_callbacks").update({ai_dispatch_status:"failed",ai_last_error:reason,status:"missed"}).eq("id",job.id).eq("ai_dispatch_status","claimed")};
  try{
   // Never surprise the customer with a delayed next-day call after the requested window.
   if(Date.now()-new Date(job.requested_at).getTime()>30*60_000){await fail("Requested callback time passed; staff must reschedule with the customer");continue;}
   if(!job.source_call_record_id||!uuid.test(job.source_call_record_id)){await fail("Missing verified source call");continue;}
   const number=normalizePhone(job.mobile);
   if(!number){await fail("Invalid authorized number");continue;}
   // A second callback for the same person must not launch while the first
   // one is unresolved or already submitted to Sarvam.
   const active=await db.from("crm_callbacks").select("id").eq("mobile",number)
    .in("ai_dispatch_status",["claimed","submitted","unknown"]).neq("id",job.id).limit(1);
   if(active.error){await fail("Existing callback concurrency check unavailable");continue;}
   if(active.data?.length){await fail("Another callback attempt is already unresolved");continue;}
   if(!uniqueAllowed.includes(number)){await fail("Number is not on the controlled QA allowlist");continue;}
   const [source,contact,customer,global]=await Promise.all([
    db.from("voice_call_records").select("id,sarvam_campaign_id,agent_id,dialed_number,human_status,status").eq("id",job.source_call_record_id).eq("dealership_id",job.dealership_id).maybeSingle(),
    db.from("crm_contact_suppressions").select("id").eq("dealership_id",job.dealership_id).eq("mobile",number).limit(1),
    db.from("customers").select("do_not_call,consent_status").eq("dealership_id",job.dealership_id).eq("mobile",number).limit(2),
    db.from("global_voice_defaults").select("agent_id,app_version,connection_id,caller_number,active").eq("singleton",true).maybeSingle()
   ]);
   if(source.error||contact.error||customer.error||global.error){await fail("Consent verification unavailable");continue;}
   const sourceCall=source.data,voice=global.data;
   if(!sourceCall||sourceCall.status!=="answered"||sourceCall.human_status!=="human"||
      normalizePhone(sourceCall.dialed_number)!==number||sourceCall.agent_id!==id||
      contact.data?.length||customer.data?.some(x=>x.do_not_call||["declined","denied","revoked","withdrawn","opted_out","no","false","rejected"].includes(safe(x.consent_status).toLowerCase()))){
    await fail("Consent or source identity not verified");continue;
   }
   // Follow-up-aware committed V73 required, not the V73 draft or an older reminder-only agent.
   if(!voice?.active||voice.agent_id!==id||!voice.connection_id||!normalizePhone(voice.caller_number)){
    await fail("Committed callback-capable voice profile unavailable");continue;
   }
   const link=await db.from("voice_campaign_links").select("campaign_id").eq("dealership_id",job.dealership_id)
     .eq("sarvam_campaign_id",sourceCall.sarvam_campaign_id).maybeSingle();
   if(link.error||!link.data){await fail("Original campaign linkage unavailable");continue;}
   const snapshot=await db.from("voice_campaign_input_snapshots").select("payload")
      .eq("dealership_id",job.dealership_id).eq("campaign_id",link.data.campaign_id).maybeSingle();
   if(snapshot.error||!Array.isArray(snapshot.data?.payload)){await fail("Original verified customer context unavailable");continue;}
   const matching=snapshot.data.payload.filter((x:{user_phone_number?:string})=>normalizePhone(x.user_phone_number??"")===number);
   if(matching.length!==1){await fail("Ambiguous original recipient identity");continue;}
   const recipient=matching[0] as {app_variables?:Record<string,string>}|undefined;
   const variables=recipient?.app_variables;
   if(!variables||variables.authorized_contact_for_crm!=="TRUE"||normalizePhone(variables.customer_phone)!==number){await fail("Original callback consent not verifiable");continue;}
   const registration=safe(variables.vehicle_registration_number).replace(/[^a-zA-Z0-9]/g,"").toUpperCase();
   if(registration){
    const sold=await db.from("crm_vehicle_outreach_suppressions").select("id").eq("dealership_id",job.dealership_id).eq("mobile",number).eq("registration_number",registration).limit(1);
    if(sold.error||sold.data?.length){await fail("Vehicle suppression active or unavailable");continue;}
   }
   // Verify test allowlisting and lateness again immediately before placing
   // the external call; no historical jobs are revived on activation.
   if(!uniqueAllowed.includes(normalizePhone(job.mobile)??"")||
     new Date(job.created_at).getTime()<activationDate.getTime()||
     Date.now()-new Date(job.requested_at).getTime()>30*60_000){
    await fail("Callback is outside the approved rollout");continue;
   }
   const result=await sarvamPost(sarvamPath("outbounds"),{
    app_config:{app_id:id,app_version:callbackVersion,connection_config:{connection_id:voice.connection_id,agent_phone_number:voice.caller_number}},
    // Sarvam instant-outbound user_config is phone-only. Adding app_variables
    // here caused HTTP 422. The pinned V77 agent is callback-only and must
    // NOT pretend to know recipient-specific history without a secure hook.
    user_config:{user_phone_number:number},
    webhook_config:{webhook_id:process.env.SARVAM_STORED_WEBHOOK_ID}
   });
   if(typeof result.attempt_id!=="string"||!result.attempt_id)throw Error("Provider attempt acknowledgement missing");
   const saved=await db.from("crm_callbacks").update({ai_dispatch_status:"submitted",ai_attempt_id:result.attempt_id,ai_submitted_at:new Date().toISOString(),status:"in_progress",ai_last_error:""}).eq("id",job.id).eq("ai_dispatch_status","claimed");
   if(saved.error){unknown++;continue;}
   submitted++;
  }catch(e){
   if(e instanceof SarvamRequestError&&e.status>=400&&e.status<500){
    // Explicit 4xx rejection means Sarvam did NOT accept an outbound
    // attempt. This differs from a timeout or missing acknowledgement.
    blocked++;
    await db.from("crm_callbacks").update({
     ai_dispatch_status:"failed",ai_last_error:friendlySarvamFailure(e),
     ai_last_outcome:"provider_rejected_"+e.status,status:"missed"
    }).eq("id",job.id).eq("ai_dispatch_status","claimed");
   }else{
    // Network timeouts, missing acknowledgements and persistence failures
    // may have reached Sarvam. NEVER automatically retry.
    unknown++;
    await db.from("crm_callbacks").update({
     ai_dispatch_status:"unknown",
     ai_last_error:"Provider submission requires reconciliation; do not retry blindly",
     status:"in_progress"
    }).eq("id",job.id).eq("ai_dispatch_status","claimed");
   }
  }
 }
 return json({enabled:true,submitted,blocked,unknown});
}

import {classifyCall} from "@/lib/campaign-call-outcome";
import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {requireItSuperUser} from "@/lib/it-access";
import {normalizePhone} from "@/lib/sarvam/recipient-validation";
import {manualRetryEligibility,nextPermittedRetryStart,validateManualRetryPolicy,retryHasConversation,retryHasTranscript,retryHasValue} from "@/lib/sarvam/manual-retry";
import {retryAgentSchema,retryVersion} from "@/lib/sarvam/retry-agent-version";
import {randomUUID} from "node:crypto";
import {sarvamGet,sarvamPath} from "@/lib/sarvam/outbound-provider";
export const runtime="nodejs";
const DAYS:Record<string,string>={Mon:"Monday",Tue:"Tuesday",Wed:"Wednesday",Thu:"Thursday",Fri:"Friday",Sat:"Saturday",Sun:"Sunday"};
export async function POST(request:Request){
 try{
  const {user}=await requireItSuperUser();
  const body=await request.json();
  const campaignId=String(body.campaignId??"");
  if(!/^[0-9a-f-]{36}$/i.test(campaignId))return NextResponse.json({error:"Invalid campaign."},{status:400});
  const policy=validateManualRetryPolicy({attempts:Number(body.attempts),intervalMinutes:Number(body.intervalMinutes)});
  const phones=[...new Set((Array.isArray(body.phones)?body.phones:[]).map((v:unknown)=>normalizePhone(String(v??""))))].filter((v):v is string=>typeof v==="string");
  if(!phones.length||phones.length>250)return NextResponse.json({error:"Select 1 to 250 valid customer numbers."},{status:400});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)return NextResponse.json({error:"Secure retry database is unavailable."},{status:503});
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:campaign,error:campaignError}=await db.from("campaigns").select("id,dealership_id,historical_read_only").eq("id",campaignId).maybeSingle();
  if(campaignError||!campaign||campaign.historical_read_only)return NextResponse.json({error:"Campaign is unavailable for retry."},{status:403});
  const [{data:cfg,error:cfgError},{data:launch,error:launchError},{data:snapshot,error:snapshotError}]=await Promise.all([
   db.from("campaign_draft_configs").select("configuration").eq("campaign_id",campaignId).eq("dealership_id",campaign.dealership_id).maybeSingle(),
   db.from("voice_campaign_launches").select("sarvam_campaign_id,provider_status,state").eq("campaign_id",campaignId).eq("dealership_id",campaign.dealership_id).maybeSingle(),
   db.from("voice_campaign_input_snapshots").select("payload,agent_id,agent_version").eq("campaign_id",campaignId).eq("dealership_id",campaign.dealership_id).maybeSingle()
  ]);
  if(cfgError||launchError||snapshotError||!cfg||!launch?.sarvam_campaign_id||!snapshot)
   return NextResponse.json({error:"Verified original campaign inputs are unavailable."},{status:409});
  if(!["completed","ended","cancelled","canceled"].includes(String(launch.provider_status).toLowerCase()))
   return NextResponse.json({error:"Wait until the original Sarvam campaign has ended to avoid overlapping native retries."},{status:409});
  const config=cfg.configuration as {campaign_type?:string;agent_label?:string;agent_version_label?:string;schedule?:{from?:string;to?:string;days?:string[]}};
  const schedule=config.schedule;
  if(!schedule?.from||!schedule?.to||!schedule?.days)return NextResponse.json({error:"Approved calling hours are missing."},{status:409});
  const agent=snapshot.agent_id,original=Number(snapshot.agent_version);
  if(!agent||config.agent_label!==agent||Number(config.agent_version_label)!==original||!Number.isInteger(original)||original<1)
   return NextResponse.json({error:"Original approved agent snapshot mismatch."},{status:409});
  let version:number;
  try{
   version=retryVersion(body.agentVersion);
   await retryAgentSchema(agent,original,version,config.campaign_type??"SMR");
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Invalid retry version."},{status:409});}
  const earliest=Date.now()+5*60000;
  const requested=body.scheduledStart;
  if(requested!=null&&(typeof requested!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(requested)||!Number.isFinite(Date.parse(requested))||Date.parse(requested)<earliest||Date.parse(requested)>earliest+30*86400000))
   return NextResponse.json({error:"Choose a retry time at least five minutes ahead and within 30 days."},{status:400});
  const start=nextPermittedRetryStart(new Date(requested??earliest),{timezone:"Asia/Kolkata",from:schedule.from,to:schedule.to,days:schedule.days.map(d=>DAYS[d]??d)});
  const members=new Set(((snapshot.payload??[]) as {user_phone_number?:string}[]).map(u=>normalizePhone(u.user_phone_number??"")));
  const {data:linkedRetries,error:linkedError}=await db.from("voice_campaign_manual_retry_requests")
   .select("provider_campaign_id").eq("campaign_id",campaignId).eq("dealership_id",campaign.dealership_id).not("provider_campaign_id","is",null);
  if(linkedError)return NextResponse.json({error:"Unable to verify linked retry outcomes."},{status:503});
  const providerIds=[...new Set([launch.sarvam_campaign_id,...(linkedRetries??[]).map(r=>r.provider_campaign_id).filter((v):v is string=>typeof v==="string"&&v.length>0)])];
  let batchId=randomUUID();
  const rejected:{phone:string;reason:string}[]=[],accepted:{phone:string;id:string}[]=[];
  for(const phone of phones){
   if(accepted.length>0&&accepted.length%50===0)batchId=randomUUID();
   if(!members.has(phone)){rejected.push({phone,reason:"Not in verified original cohort."});continue;}
   const [{data:records,error:callError},{data:suppressions,error:suppressError},{data:customer,error:customerError},{data:activeBookings,error:bookingError},{data:activeCallbacks,error:callbackError}]=await Promise.all([
    db.from("voice_call_records").select("id,status,human_status,output_variables,transcript,duration_seconds,started_at,attempted_at").eq("dealership_id",campaign.dealership_id).in("sarvam_campaign_id",providerIds).eq("dialed_number",phone).order("attempted_at",{ascending:false}).limit(100),
    db.from("crm_contact_suppressions").select("id").eq("dealership_id",campaign.dealership_id).eq("mobile",phone).limit(1),
    db.from("customers").select("do_not_call,consent_status").eq("dealership_id",campaign.dealership_id).eq("mobile",phone).limit(1),
    db.from("crm_appointments").select("id").eq("dealership_id",campaign.dealership_id).eq("mobile",phone).in("status",["confirmed","scheduled"]).limit(1),
    db.from("crm_callbacks").select("id").eq("dealership_id",campaign.dealership_id).eq("mobile",phone).in("status",["pending","scheduled","in_progress"]).limit(1)
   ]);
   if(callError||suppressError||customerError||bookingError||callbackError||records?.length===100){rejected.push({phone,reason:"Could not verify current safety checks."});continue;}
   if(activeBookings?.length||activeCallbacks?.length){rejected.push({phone,reason:"Active CRM booking or callback requires staff follow-up."});continue;}
   const history=records??[];
   const hasConversation=history.some(retryHasConversation);
   if(hasConversation){rejected.push({phone,reason:"A previous attempt requires staff follow-up or reconciliation."});continue;}
   const call=records?.[0],c=customer?.[0],out=(call?.output_variables??{}) as Record<string,unknown>;
   const interpreted=call?classifyCall({id:call.id,status:String(call.status),humanStatus:String(call.human_status),transcript:call.transcript,output:out,summary:String(out.call_summary??""),duration:call.duration_seconds}):null;
   const optedOut=!!suppressions?.length||!!c?.do_not_call||["declined","denied","revoked","withdrawn","opted_out"].includes(String(c?.consent_status??"").toLowerCase());
   const eligible=manualRetryEligibility({phone,status:String(call?.status??""),humanStatus:interpreted?.human?"human":interpreted?.reason==="Voicemail"?"voicemail":"unknown",optedOut,appointment:[out.booking_reference,out.appointment_id,out.booking_confirmed].some(retryHasValue),completedFeedback:retryHasValue(out.feedback_completed),callbackPending:retryHasValue(out.callback_requested)||retryHasValue(out.callback_required),noConversationEvidence:interpreted?.retryable===true});
   if(!call||!eligible.eligible){rejected.push({phone,reason:eligible.reason||"No verified final call."});continue;}
   const {data:reservation,error:reserveError}=await db.from("voice_campaign_manual_retry_requests").insert({campaign_id:campaignId,dealership_id:campaign.dealership_id,recipient_phone:phone,source_call_id:call.id,requested_by:user.id,attempts:policy.attempts,interval_minutes:policy.intervalMinutes,scheduled_start:start.toISOString(),retry_agent_id:agent,retry_agent_version:version,retry_batch_id:batchId,retry_ready_for_dispatch:false}).select("id").single();
   if(reserveError||!reservation){rejected.push({phone,reason:"An open retry already exists or reservation failed."});continue;}
   const {error:auditError}=await db.from("voice_campaign_manual_retry_events").insert({retry_request_id:reservation.id,event_type:"queued",actor_id:user.id,detail:{attempts:policy.attempts,interval_minutes:policy.intervalMinutes,scheduled_start:start.toISOString(),source_call_id:call.id,agent_id:agent,agent_version:version,retry_batch_id:batchId}});
   if(auditError){
    await db.from("voice_campaign_manual_retry_requests").update({state:"failed"}).eq("id",reservation.id);
    rejected.push({phone,reason:"Retry audit could not be recorded."});continue;
   }
   accepted.push({phone,id:reservation.id});
  }
  // Publish the fully audited selection atomically only after all row-level
  // checks complete, so a cron tick cannot dispatch a partially saved batch.
  if(accepted.length){
   const {error:publishError}=await db.from("voice_campaign_manual_retry_requests").update({retry_ready_for_dispatch:true}).in("id",accepted.map(r=>r.id)).eq("state","queued");
   if(publishError)return NextResponse.json({error:"Retry queue could not be published. Check retry history before retrying."},{status:503});
  }
  return NextResponse.json({ok:true,queued:accepted.length,rejected,scheduledStart:start.toISOString(),agentVersion:version,message:"Requests reserved for dispatch. No Sarvam calls have been initiated."});
 }catch{return NextResponse.json({error:"Unable to authorize or validate manual retries."},{status:403});}
}

export async function GET(request:Request){
 try{
  await requireItSuperUser();
  const campaignId=new URL(request.url).searchParams.get("campaignId")??"";
  if(!/^[0-9a-f-]{36}$/i.test(campaignId))return NextResponse.json({error:"Invalid campaign"},{status:400});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)return NextResponse.json({error:"Secure retry database unavailable"},{status:503});
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const requests:Record<string,unknown>[]=[];
  for(let offset=0;;offset+=250){
   const {data,error}=await db.from("voice_campaign_manual_retry_requests")
    .select("id,recipient_phone,state,provider_status,scheduled_start,attempts,interval_minutes,created_at,provider_campaign_id,retry_agent_id,retry_agent_version")
    .eq("campaign_id",campaignId).order("created_at",{ascending:false}).order("id").range(offset,offset+249);
   if(error)return NextResponse.json({error:"Retry history unavailable"},{status:503});
   requests.push(...(data??[]));if((data??[]).length<250)break;
  }
  // Reconcile provider campaign status when the page requests retry history.
  // The cron remains the background safety net; this prevents stale "In progress"
  // badges when the browser was open before the provider campaign ended.
  const activeIds=[...new Set(requests.filter(r=>r.state==="submitted"&&typeof r.provider_campaign_id==="string").map(r=>String(r.provider_campaign_id)))];
  for(const providerId of activeIds.slice(0,10)){
   try{
    const remote=await sarvamGet(sarvamPath("campaigns","/"+encodeURIComponent(providerId)));
    const providerStatus=String(remote.status??"").toLowerCase();
    if(!["scheduled","active","in_progress","paused","completed","ended","cancelled","canceled","failed"].includes(providerStatus))continue;
    const terminal=["completed","ended","cancelled","canceled","failed"].includes(providerStatus);
    const linked=requests.filter(r=>r.provider_campaign_id===providerId&&r.state==="submitted");
    const phones=linked.map(r=>String(r.recipient_phone));
    const {data:callRows,error:callError}=terminal?await db.from("voice_call_records").select("dialed_number").eq("sarvam_campaign_id",providerId).in("dialed_number",phones):{data:[],error:null};
    if(callError)continue;
    const called=new Set((callRows??[]).map(r=>String(r.dialed_number)));
    for(const row of linked){
     const state=terminal?(providerStatus==="failed"?"failed":called.has(String(row.recipient_phone))?"completed":"needs_reconciliation"):"submitted";
     const {error}=await db.from("voice_campaign_manual_retry_requests").update({state,provider_status:providerStatus,last_checked_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",row.id).eq("state","submitted");
     if(error)continue;
     row.state=state;row.provider_status=providerStatus;
    }
   }catch{/* Provider unreachable: preserve the last verified state. */}
  }
  const {data:snapshot,error:snapshotError}=await db.from("voice_campaign_input_snapshots").select("agent_id,agent_version").eq("campaign_id",campaignId).maybeSingle();
  if(snapshotError)return NextResponse.json({error:"Original agent snapshot unavailable"},{status:503});
  return NextResponse.json({requests,originalAgent:snapshot?.agent_id??null,originalVersion:snapshot?.agent_version??null},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Unauthorized"},{status:403});}
}

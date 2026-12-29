import {classifyCall} from "@/lib/campaign-call-outcome";
import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {callingEnabled,sarvamPost,sarvamGet,sarvamPath,friendlySarvamFailure} from "@/lib/sarvam/outbound-provider";
import {normalizePhone} from "@/lib/sarvam/recipient-validation";
import {manualRetryEligibility,nextPermittedRetryStart,retryHasConversation,retryHasTranscript,retryHasValue} from "@/lib/sarvam/manual-retry";
import {retryAgentSchema,retryVersion} from "@/lib/sarvam/retry-agent-version";
import {followUpDate} from "@/lib/sarvam/service-recipients";
import {validateKajalInputs} from "@/lib/sarvam/cohort-integrity";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const DAYS:Record<string,string>={Mon:"Monday",Tue:"Tuesday",Wed:"Wednesday",Thu:"Thursday",Fri:"Friday",Sat:"Saturday",Sun:"Sunday"};
const terminal=new Set(["completed","ended","cancelled","canceled"]);
const finished=new Set(["completed","ended","cancelled","canceled","failed"]);
type RetryRow={id:string;campaign_id:string;dealership_id:string;recipient_phone:string;source_call_id:string;attempts:number;interval_minutes:number;scheduled_start:string;state:string;provider_campaign_id:string|null;provider_cohort_id:string|null;provider_status?:string|null;retry_agent_id:string|null;retry_agent_version:number|null;retry_batch_id:string|null};
function dbClient(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw Error("Secure retry database unavailable");
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
type DB=ReturnType<typeof dbClient>;
async function event(db:DB,row:RetryRow,type:string,detail:Record<string,unknown>={}){
 const {error}=await db.from("voice_campaign_manual_retry_events").insert({retry_request_id:row.id,event_type:type,detail});
 if(error)throw Error("Could not write retry audit event");
}
async function update(db:DB,row:RetryRow,values:Record<string,unknown>){
 const {error}=await db.from("voice_campaign_manual_retry_requests").update({...values,updated_at:new Date().toISOString()}).eq("id",row.id);
 if(error)throw Error("Could not save retry state");
}
async function dispatch(db:DB,rows:RetryRow[]){
 const row=rows[0];
 if(!row)return;
 const ready:RetryRow[]=[];
 const mark=async(items:RetryRow[],values:Record<string,unknown>)=>{
  if(!items.length)return;
  const {error}=await db.from("voice_campaign_manual_retry_requests").update({...values,updated_at:new Date().toISOString()}).in("id",items.map(r=>r.id));
  if(error)throw Error("Could not save retry batch state");
 };
 const audit=async(items:RetryRow[],type:string,detail:Record<string,unknown>={})=>{
  if(!items.length)return;
  const {error}=await db.from("voice_campaign_manual_retry_events").insert(items.map(r=>({retry_request_id:r.id,event_type:type,detail})));
  if(error)throw Error("Could not write retry batch audit");
 };
 // Shared configuration is verified against the immutable original snapshot.
 const [{data:config,error:configError},{data:original,error:originalError},{data:snapshot,error:snapshotError},{data:linked,error:linkedError}]=await Promise.all([
  db.from("campaign_draft_configs").select("configuration").eq("campaign_id",row.campaign_id).eq("dealership_id",row.dealership_id).maybeSingle(),
  db.from("voice_campaign_launches").select("sarvam_campaign_id,provider_status").eq("campaign_id",row.campaign_id).eq("dealership_id",row.dealership_id).maybeSingle(),
  db.from("voice_campaign_input_snapshots").select("payload,agent_id,agent_version").eq("campaign_id",row.campaign_id).eq("dealership_id",row.dealership_id).maybeSingle(),
  db.from("voice_campaign_manual_retry_requests").select("provider_campaign_id").eq("campaign_id",row.campaign_id).eq("dealership_id",row.dealership_id).not("provider_campaign_id","is",null)
 ]);
 if(configError||originalError||snapshotError||linkedError||!config||!original||!snapshot)throw Error("Unable to verify source campaign and safety checks");
 const remote=await sarvamGet(sarvamPath("campaigns","/"+encodeURIComponent(original.sarvam_campaign_id)));
 if(!terminal.has(String(remote.status??"").toLowerCase()))throw Error("Original provider campaign is not terminal");
 const setup=config.configuration as {campaign_type?:string;agent_label?:string;agent_version_label?:string;telephony_label?:string;outgoing_number_label?:string;schedule?:{from?:string;to?:string;days?:string[]}};
 const agent=setup.agent_label,originalVersion=Number(setup.agent_version_label),connection=setup.telephony_label,caller=normalizePhone(setup.outgoing_number_label??"");
 if(!agent||!Number.isInteger(originalVersion)||originalVersion<1||!connection||!caller||!setup.schedule?.from||!setup.schedule.to||!setup.schedule.days?.length)
  throw Error("Original committed voice configuration is incomplete");
 if(snapshot.agent_id!==agent||snapshot.agent_version!==originalVersion)throw Error("Original approved agent snapshot mismatch");
 // Legacy requests were backfilled from the original immutable snapshot.
 // Never silently substitute the original or a global version for a new selection.
 if(row.retry_agent_id!==agent)throw Error("Pinned retry agent mismatch");
 const version=retryVersion(row.retry_agent_version);
 const schema=await retryAgentSchema(agent,originalVersion,version,setup.campaign_type??"SMR");
 const providerIds=[...new Set([original.sarvam_campaign_id,...(linked??[]).map(r=>r.provider_campaign_id).filter((v):v is string=>typeof v==="string"&&v.length>0)])];
 const users=(snapshot.payload??[]) as {user_phone_number:string;app_variables:Record<string,string>;user_identifier?:string}[];
 const schedule={timezone:"Asia/Kolkata" as const,from:setup.schedule.from,to:setup.schedule.to,days:setup.schedule.days.map(d=>DAYS[d]??d)};
 let start=nextPermittedRetryStart(new Date(Math.max(Date.now()+5*60000,Date.parse(row.scheduled_start))),schedule);
 const istDate=new Date(start.getTime()+330*60000).toISOString().slice(0,10);
 const first=followUpDate(istDate,3),second=followUpDate(istDate,7);
 const eligibleUsers:typeof users=[];
 // Recheck all linked outcomes and consent, not just the stale source attempt.
 // Bound parallel DB requests so a bulk batch does not overload the database.
 for(let offset=0;offset<rows.length;offset+=8){
  await Promise.all(rows.slice(offset,offset+8).map(async item=>{
   try{
    if(item.retry_agent_id!==agent||item.retry_agent_version!==version||item.campaign_id!==row.campaign_id||item.dealership_id!==row.dealership_id||item.attempts!==row.attempts||item.interval_minutes!==row.interval_minutes||item.scheduled_start!==row.scheduled_start)throw Error("Incompatible retry batch");
    const [{data:history,error:historyError},{data:suppression,error:suppressionError},{data:customer,error:customerError},{data:activeBookings,error:bookingError},{data:activeCallbacks,error:callbackError}]=await Promise.all([
     db.from("voice_call_records").select("id,status,human_status,output_variables,transcript,duration_seconds").eq("dealership_id",item.dealership_id).in("sarvam_campaign_id",providerIds).eq("dialed_number",item.recipient_phone).order("attempted_at",{ascending:false}).limit(100),
     db.from("crm_contact_suppressions").select("id").eq("dealership_id",item.dealership_id).eq("mobile",item.recipient_phone).limit(1),
     db.from("customers").select("do_not_call,consent_status").eq("dealership_id",item.dealership_id).eq("mobile",item.recipient_phone).limit(1),
     db.from("crm_appointments").select("id").eq("dealership_id",item.dealership_id).eq("mobile",item.recipient_phone).in("status",["confirmed","scheduled"]).limit(1),
     db.from("crm_callbacks").select("id").eq("dealership_id",item.dealership_id).eq("mobile",item.recipient_phone).in("status",["pending","scheduled","in_progress"]).limit(1)
    ]);
    if(historyError||suppressionError||customerError||bookingError||callbackError||history?.length===100||activeBookings?.length||activeCallbacks?.length||!history?.length||!history.some(c=>c.id===item.source_call_id))throw Error("Current recipient safety checks unavailable");
    if(history.some(retryHasConversation))throw Error("A conversation, booking, feedback or callback is already recorded");
    const source=history[0],c=customer?.[0],out=(source.output_variables??{}) as Record<string,unknown>;
    const interpreted=classifyCall({id:source.id,status:String(source.status),humanStatus:String(source.human_status),transcript:source.transcript,output:out,summary:String(out.call_summary??""),duration:source.duration_seconds});
    const optedOut=!!suppression?.length||!!c?.do_not_call||["declined","denied","revoked","withdrawn","opted_out"].includes(String(c?.consent_status??"").toLowerCase());
    const eligibility=manualRetryEligibility({phone:item.recipient_phone,status:String(source.status??""),humanStatus:interpreted.human?"human":interpreted.reason==="Voicemail"?"voicemail":"unknown",optedOut,appointment:[out.booking_reference,out.appointment_id,out.booking_confirmed].some(retryHasValue),completedFeedback:retryHasValue(out.feedback_completed),callbackPending:retryHasValue(out.callback_requested)||retryHasValue(out.callback_required),noConversationEvidence:interpreted.retryable});
    if(!eligibility.eligible)throw Error("Recipient is no longer eligible: "+eligibility.reason);
    const matches=users.filter(u=>normalizePhone(u.user_phone_number)===item.recipient_phone);
    if(matches.length!==1)throw Error("Recipient is missing or duplicated in verified original cohort");
    const variables={...matches[0].app_variables};
    if(schema&&Object.entries(variables).some(([key,value])=>value&&!schema.includes(key)))throw Error("Locked cohort contains incompatible populated variables");
    if(agent==="Conversatio-95f7d6e8-61a2"&&version>=61){
     variables.call_plus_3_date=first;variables.call_plus_7_date=second;
    }
    const user={...matches[0],app_variables:variables};
    if(validateKajalInputs([user],agent,version,first,second).length)throw Error("Locked service inputs failed retry validation");
    ready.push(item);eligibleUsers.push(user);
   }catch(e){await update(db,item,{state:"failed"});await event(db,item,"dispatch_blocked",{reason:e instanceof Error?e.message:"Verification failed"});}
  }));
 }
 if(!ready.length)return;
 start=nextPermittedRetryStart(new Date(Math.max(Date.now()+5*60000,Date.parse(row.scheduled_start))),schedule);
 const end=new Date(start.getTime()+Math.max(60,row.attempts*row.interval_minutes+60)*60000);
 const finalDate=new Date(start.getTime()+330*60000).toISOString().slice(0,10);
 if(agent==="Conversatio-95f7d6e8-61a2"&&version>=61&&finalDate!==istDate){
  for(const user of eligibleUsers){user.app_variables.call_plus_3_date=followUpDate(finalDate,3);user.app_variables.call_plus_7_date=followUpDate(finalDate,7);}
 }
 const matches=eligibleUsers;
 const name="Retry-"+(row.retry_batch_id??row.id).slice(0,12);
 const payload={name,description:"Manual retry linked to original CRM campaign "+row.campaign_id,
  app_config:{app_id:agent,app_version:version,app_type:"agent",attempts_per_second:1,
   connection_configs:[{connection_id:connection,phone_numbers:[caller],weight:1}],
   retry_config:{max_retries:row.attempts,retry_interval_minutes:Array.from({length:row.attempts},()=>row.interval_minutes),
    retry_on:{busy:{enabled:true},no_answer:{enabled:true},failed:{enabled:false},provider_error:{enabled:false,max_retries:1,retry_interval_minutes:5},internal_error:{enabled:false,max_retries:1,retry_interval_minutes:5}}},
   webhook_config:{webhook_id:process.env.SARVAM_STORED_WEBHOOK_ID}},
  start_timestamp:start.toISOString(),end_timestamp:end.toISOString(),
  allowed_schedule:{timezone:"Asia/Kolkata",allowed_start_time:schedule.from,allowed_end_time:schedule.to,allowed_days:schedule.days}};
 if(!process.env.SARVAM_STORED_WEBHOOK_ID)throw Error("Signed provider webhook configuration is missing");
 // Persist all recipient mappings before uploading a shared cohort. Any
 // uncertain provider operation is held instead of creating a second campaign.
 await audit(ready,"provider_create_started",{name,start:start.toISOString(),agent_id:agent,agent_version:version});
 let created:Record<string,unknown>;
 try{created=await sarvamPost(sarvamPath("campaigns"),payload);}
 catch(e){await mark(ready,{state:"needs_reconciliation"});await audit(ready,"provider_create_uncertain",{reason:friendlySarvamFailure(e)});return;}
 const providerId=String(created.campaign_id??"");
 if(!/^[A-Za-z0-9_-]{5,200}$/.test(providerId)){
  await mark(ready,{state:"needs_reconciliation"});await audit(ready,"provider_id_missing");return;
 }
 await mark(ready,{provider_campaign_id:providerId});
 await audit(ready,"provider_created",{provider_campaign_id:providerId,agent_version:version});
 await audit(ready,"provider_linked",{provider_campaign_id:providerId});
 try{
  await audit(ready,"cohort_upload_started");
  const result=await sarvamPost(sarvamPath("campaigns","/"+encodeURIComponent(providerId)+"/cohorts/stream"),{name,users:matches});
  const cohortId=String(result.cohort_id??result.id??"");
  if(!/^[A-Za-z0-9_-]{1,200}$/.test(cohortId))throw Error("Cohort ID missing");
  await mark(ready,{state:"submitted",provider_cohort_id:cohortId,provider_status:"scheduled"});
  await audit(ready,"cohort_submitted",{provider_campaign_id:providerId,provider_cohort_id:cohortId,recipient_count:matches.length,agent_version:version});
 }catch(e){await mark(ready,{state:"needs_reconciliation"});await audit(ready,"cohort_submission_uncertain",{reason:friendlySarvamFailure(e)});}
}
async function reconcile(db:DB,row:RetryRow){
 if(!row.provider_campaign_id)return;
 try{
  const remote=await sarvamGet(sarvamPath("campaigns","/"+encodeURIComponent(row.provider_campaign_id)));
  const status=String(remote.status??"").toLowerCase();
  if(!["scheduled","active","in_progress","paused","completed","ended","cancelled","canceled","failed"].includes(status))throw Error("Unrecognized provider status");
  let next=finished.has(status)?status==="failed"?"failed":"completed":"submitted";
  if(finished.has(status)){
   const {data:calls,error:callError}=await db.from("voice_call_records").select("id")
    .eq("dealership_id",row.dealership_id).eq("sarvam_campaign_id",row.provider_campaign_id).eq("dialed_number",row.recipient_phone).limit(1);
   if(callError||!calls?.length)next="needs_reconciliation";
  }
  await update(db,row,{provider_status:status,state:next,last_checked_at:new Date().toISOString()});
  await event(db,row,"provider_status_checked",{provider_status:status,state:next});
 }catch(e){await event(db,row,"reconciliation_check_failed",{reason:friendlySarvamFailure(e)});}
}
export async function GET(request:Request){return run(request);}
export async function POST(request:Request){return run(request);}
async function run(request:Request){
 const token=request.headers.get("authorization");
 if(!process.env.CRON_SECRET||token!=="Bearer "+process.env.CRON_SECRET)return NextResponse.json({error:"Unauthorized"},{status:401});
 const dispatchEnabled=process.env.ENABLE_MANUAL_RETRY_DISPATCH==="true"&&callingEnabled("campaign");
 try{
  const db=dbClient();
  const {data:pending}=await db.from("voice_campaign_manual_retry_requests").select("*").in("state",["submitted"]).order("last_checked_at",{ascending:true,nullsFirst:true}).limit(30);
  for(const row of (pending??[]) as RetryRow[])await reconcile(db,row);
  const {data:due,error}=await db.from("voice_campaign_manual_retry_requests").select("*").eq("state","queued").eq("retry_ready_for_dispatch",true).lte("scheduled_start",new Date(Date.now()+5*60000).toISOString()).order("scheduled_start",{ascending:true}).limit(20);
  if(error)throw Error("Could not load retry queue");
  const {count:overdueCount,error:overdueError}=await db.from("voice_campaign_manual_retry_requests").select("id",{count:"exact",head:true}).eq("state","queued").eq("retry_ready_for_dispatch",true).lt("scheduled_start",new Date(Date.now()-15*60000).toISOString());
  if(overdueError)throw Error("Could not inspect overdue retry requests");
  const {data:inflight,error:inflightError}=await db.from("voice_campaign_manual_retry_requests").select("id,provider_campaign_id,retry_batch_id,state").in("state",["submitting","submitted","needs_reconciliation"]).limit(500);
  if(inflightError)throw Error("Could not inspect active retry requests");
  const activeCampaigns=new Set((inflight??[]).map(r=>r.provider_campaign_id??r.retry_batch_id??r.id)).size;
  const blockedReason=!dispatchEnabled?"dispatch_disabled":activeCampaigns>=5?"active_campaign_limit":null;
  let processed=0;
  const seen=new Set<string>();
  for(const row of (dispatchEnabled?(due??[]):[]) as RetryRow[]){
   const key=row.retry_batch_id??row.id;if(seen.has(key))continue;seen.add(key);
   const {data:claimed,error:claimError}=await db.rpc("frontvox_claim_manual_retry_batch",{p_id:row.id});
   if(claimError||!Array.isArray(claimed)||!claimed.length)continue;
   const batch=claimed as RetryRow[];
   processed+=batch.length;
   try{await dispatch(db,batch);}
   catch(e){
    // The provider may have accepted a create request before a DB error.
    // Keep ambiguous rows blocked; never overwrite an already settled row.
    for(const item of batch){
     const {data:current}=await db.from("voice_campaign_manual_retry_requests").select("state").eq("id",item.id).maybeSingle();
     if(current?.state!=="submitting")continue;
     const {data:events,error:eventError}=await db.from("voice_campaign_manual_retry_events").select("id").eq("retry_request_id",item.id).eq("event_type","provider_create_started").limit(1);
     await update(db,item,{state:eventError||events?.length?"needs_reconciliation":"failed"});
     await event(db,item,"dispatch_blocked",{reason:e instanceof Error?e.message:"Verification failed"});
    }
   }
  }
  return NextResponse.json({ok:true,dispatchEnabled,claimed:processed,reconciled:pending?.length??0,queuedDue:due?.length??0,overdue:overdueCount??0,activeCampaigns,blockedReason,notice:!dispatchEnabled?"Retry dispatch disabled by server configuration; no new provider calls were initiated.":activeCampaigns>=5?"Retry capacity limit reached; queued requests will be reconsidered on the next cron run.":null});
 }catch{return NextResponse.json({error:"Retry dispatch failed; inspect audit events before rerunning."},{status:503});}
}

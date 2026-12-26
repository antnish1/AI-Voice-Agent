import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {callingEnabled,sarvamPost,sarvamGet,sarvamPath,friendlySarvamFailure} from "@/lib/sarvam/outbound-provider";
import {normalizePhone} from "@/lib/sarvam/recipient-validation";
import {manualRetryEligibility,nextPermittedRetryStart} from "@/lib/sarvam/manual-retry";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const DAYS:Record<string,string>={Mon:"Monday",Tue:"Tuesday",Wed:"Wednesday",Thu:"Thursday",Fri:"Friday",Sat:"Saturday",Sun:"Sunday"};
const terminal=new Set(["completed","ended","cancelled","canceled"]);
const finished=new Set(["completed","ended","cancelled","canceled","failed"]);
type RetryRow={id:string;campaign_id:string;dealership_id:string;recipient_phone:string;source_call_id:string;attempts:number;interval_minutes:number;scheduled_start:string;state:string;provider_campaign_id:string|null;provider_cohort_id:string|null;provider_status?:string|null};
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
async function dispatch(db:DB,row:RetryRow){
 // Revalidate the source, consent and latest status immediately before dialing.
 const [{data:config,error:configError},{data:original,error:originalError},{data:snapshot,error:snapshotError},{data:suppression,error:suppressionError},{data:customer,error:customerError},{data:source,error:sourceError}]=await Promise.all([
  db.from("campaign_draft_configs").select("configuration").eq("campaign_id",row.campaign_id).eq("dealership_id",row.dealership_id).maybeSingle(),
  db.from("voice_campaign_launches").select("sarvam_campaign_id,provider_status").eq("campaign_id",row.campaign_id).eq("dealership_id",row.dealership_id).maybeSingle(),
  db.from("voice_campaign_input_snapshots").select("payload,agent_id,agent_version").eq("campaign_id",row.campaign_id).eq("dealership_id",row.dealership_id).maybeSingle(),
  db.from("crm_contact_suppressions").select("id").eq("dealership_id",row.dealership_id).eq("mobile",row.recipient_phone).limit(1),
  db.from("customers").select("do_not_call,consent_status").eq("dealership_id",row.dealership_id).eq("mobile",row.recipient_phone).limit(1),
  db.from("voice_call_records").select("id,status,human_status,output_variables,transcript,duration_seconds").eq("id",row.source_call_id).eq("dealership_id",row.dealership_id).maybeSingle()
 ]);
 if(configError||originalError||snapshotError||suppressionError||customerError||sourceError||!config||!original||!snapshot||!source)
  throw Error("Unable to verify source campaign, recipient and safety checks");
 const remote=await sarvamGet(sarvamPath("campaigns","/"+encodeURIComponent(original.sarvam_campaign_id)));
 if(!terminal.has(String(remote.status??"").toLowerCase()))throw Error("Original provider campaign is not terminal");
 const c=customer?.[0],out=(source.output_variables??{}) as Record<string,unknown>;
 const optedOut=!!suppression?.length||!!c?.do_not_call||["declined","denied","revoked","withdrawn","opted_out"].includes(String(c?.consent_status??"").toLowerCase());
 const eligibility=manualRetryEligibility({phone:row.recipient_phone,status:String(source.status??""),humanStatus:source.human_status as "human"|"voicemail"|"unknown",optedOut,appointment:!!(out.booking_reference||out.appointment_id||out.booking_confirmed),completedFeedback:!!out.feedback_completed,callbackPending:!!out.callback_requested,noConversationEvidence:!source.transcript&&!out.call_summary&&(!source.duration_seconds||source.duration_seconds<=0)});
 if(!eligibility.eligible)throw Error("Recipient is no longer eligible: "+eligibility.reason);
 const setup=config.configuration as {agent_label?:string;agent_version_label?:string;telephony_label?:string;outgoing_number_label?:string;schedule?:{from?:string;to?:string;days?:string[]}};
 const agent=setup.agent_label,version=Number(setup.agent_version_label),connection=setup.telephony_label,caller=normalizePhone(setup.outgoing_number_label??"");
 if(!agent||!Number.isInteger(version)||version<1||!connection||!caller||!setup.schedule?.from||!setup.schedule.to||!setup.schedule.days?.length)
  throw Error("Original committed voice configuration is incomplete");
 if(snapshot.agent_id!==agent||snapshot.agent_version!==version)throw Error("Original approved agent snapshot mismatch");
 const users=(snapshot.payload??[]) as {user_phone_number:string;app_variables:Record<string,string>;user_identifier?:string}[];
 const matches=users.filter(u=>normalizePhone(u.user_phone_number)===row.recipient_phone);
 if(matches.length!==1)throw Error("Recipient is missing or duplicated in verified original cohort");
 const schedule={timezone:"Asia/Kolkata" as const,from:setup.schedule.from,to:setup.schedule.to,days:setup.schedule.days.map(d=>DAYS[d]??d)};
 const start=nextPermittedRetryStart(new Date(Date.now()+5*60000),schedule);
 const end=new Date(start.getTime()+Math.max(60,row.attempts*row.interval_minutes+60)*60000);
 const name="Retry-"+row.id.slice(0,8);
 const payload={name,description:"Manual retry linked to original CRM campaign "+row.campaign_id,
  app_config:{app_id:agent,app_version:version,app_type:"agent",attempts_per_second:1,
   connection_configs:[{connection_id:connection,phone_numbers:[caller],weight:1}],
   retry_config:{max_retries:row.attempts,retry_interval_minutes:Array.from({length:row.attempts},()=>row.interval_minutes),
    retry_on:{busy:{enabled:true},no_answer:{enabled:true},failed:{enabled:false},provider_error:{enabled:false,max_retries:1,retry_interval_minutes:5},internal_error:{enabled:false,max_retries:1,retry_interval_minutes:5}}},
   webhook_config:{webhook_id:process.env.SARVAM_STORED_WEBHOOK_ID}},
  start_timestamp:start.toISOString(),end_timestamp:end.toISOString(),
  allowed_schedule:{timezone:"Asia/Kolkata",allowed_start_time:schedule.from,allowed_end_time:schedule.to,allowed_days:schedule.days}};
 if(!process.env.SARVAM_STORED_WEBHOOK_ID)throw Error("Signed provider webhook configuration is missing");
 // Once creation is attempted, any network ambiguity is held for manual reconciliation.
 await event(db,row,"provider_create_started",{name,start:start.toISOString()});
 let created:Record<string,unknown>;
 try{created=await sarvamPost(sarvamPath("campaigns"),payload);}
 catch(e){await update(db,row,{state:"needs_reconciliation"});await event(db,row,"provider_create_uncertain",{reason:friendlySarvamFailure(e)});return;}
 const providerId=String(created.campaign_id??"");
 if(!/^[A-Za-z0-9_-]{5,200}$/.test(providerId)){
  await update(db,row,{state:"needs_reconciliation"});await event(db,row,"provider_id_missing");return;
 }
 await update(db,row,{provider_campaign_id:providerId});
 await event(db,row,"provider_created",{provider_campaign_id:providerId});
 // Webhook mapping must exist BEFORE cohort submission; original launch mapping remains unchanged.
 // Retry provider mapping lives on the retry reservation. The original CRM
 // campaign has a UNIQUE mapping and must never be overwritten.
 await event(db,row,"provider_linked",{provider_campaign_id:providerId});
 try{
  await event(db,row,"cohort_upload_started");
  const result=await sarvamPost(sarvamPath("campaigns","/"+encodeURIComponent(providerId)+"/cohorts/stream"),{name,users:matches});
  const cohortId=String(result.cohort_id??result.id??"");
  if(!/^[A-Za-z0-9_-]{1,200}$/.test(cohortId))throw Error("Cohort ID missing");
  await update(db,row,{state:"submitted",provider_cohort_id:cohortId,provider_status:"scheduled"});
  await event(db,row,"cohort_submitted",{provider_campaign_id:providerId,provider_cohort_id:cohortId,recipient_count:1});
 }catch(e){await update(db,row,{state:"needs_reconciliation"});await event(db,row,"cohort_submission_uncertain",{reason:friendlySarvamFailure(e)});}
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
    .eq("dealership_id",row.dealership_id).eq("sarvam_campaign_id",row.provider_campaign_id).limit(1);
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
 if(process.env.ENABLE_MANUAL_RETRY_DISPATCH!=="true"||!callingEnabled("campaign"))
  return NextResponse.json({error:"Manual retry dispatch is disabled. No provider calls were initiated."},{status:403});
 try{
  const db=dbClient();
  const {data:due,error}=await db.from("voice_campaign_manual_retry_requests").select("*").eq("state","queued").lte("scheduled_start",new Date().toISOString()).order("scheduled_start",{ascending:true}).limit(20);
  if(error)throw Error("Could not load retry queue");
  let processed=0;
  for(const row of (due??[]) as RetryRow[]){
   const {data:claimed,error:claimError}=await db.rpc("frontvox_claim_manual_retry",{p_id:row.id});
   if(claimError||claimed!==true)continue;
   processed++;
   try{await dispatch(db,row);}
   catch(e){await update(db,row,{state:"needs_reconciliation"});await event(db,row,"dispatch_blocked",{reason:e instanceof Error?e.message:"Verification failed"});}
  }
  const {data:pending}=await db.from("voice_campaign_manual_retry_requests").select("*").in("state",["submitted"]).limit(30);
  for(const row of (pending??[]) as RetryRow[])await reconcile(db,row);
  return NextResponse.json({ok:true,claimed:processed,reconciled:pending?.length??0});
 }catch{return NextResponse.json({error:"Retry dispatch failed; inspect audit events before rerunning."},{status:503});}
}

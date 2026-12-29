import "server-only";
import {classifyCall} from "@/lib/campaign-call-outcome";
import {hasTerminalCallOutcome,callReportingDate} from "@/lib/call-reporting";
import {notFound,redirect} from "next/navigation";
import {createClient} from "@supabase/supabase-js";
import {requireCampaignDetail} from "@/lib/campaign-detail-access";
import {campaignDisplayStatus,campaignTransitionTimes} from "@/lib/campaign-display-status";
import {agentSnapshot} from "@/lib/sarvam/voice-discovery-snapshot";
import {verifiedRecipientIndex} from "@/lib/sarvam/call-recipient-details";
import {normalizePhone,parseCSV} from "@/lib/sarvam/recipient-validation";
import {textValue,reportCallCategory} from "@/lib/report-fields";
import {newPsfReport,addPsfFeedback} from "@/lib/psf-report";
import {type ProgressCustomer,type CallOutcomeCounts,type PerformanceDay} from "../../campaign-progress";
import type {CampaignCallRecord} from "../../campaign-call-records";
export async function loadPageData({params}:{params:Promise<{id:string}>}){
 const {id}=await params;if(!/^[a-f0-9-]{36}$/i.test(id))notFound();
 const {supabase,campaign,readOnly}=await requireCampaignDetail(id);
 const dealer=campaign.dealership_id;
 const [configResult,batchResult,launchResult,dealerResult]=await Promise.all([
 supabase.from("campaign_draft_configs").select("configuration").eq("campaign_id",id).eq("dealership_id",dealer).maybeSingle(),
 supabase.from("campaign_recipient_batches").select("campaign_id,dealership_id,object_path,csv_sha256,phone_column,eligible_records,variable_mapping").eq("campaign_id",id).eq("dealership_id",dealer).maybeSingle(),
 supabase.from("voice_campaign_launches").select("state,sarvam_campaign_id,provider_status,updated_at").eq("campaign_id",id).eq("dealership_id",dealer).maybeSingle(),
 supabase.from("dealerships").select("name").eq("id",dealer).maybeSingle()
 ]);
 if(configResult.error||batchResult.error||launchResult.error||dealerResult.error)throw Error("Unable to load campaign progress.");
 const config=configResult.data?.configuration as {campaign_type?:"SMR"|"PSF";agent_label?:string;agent_version_label?:string;outgoing_number_label?:string;telephony_label?:string;schedule?:{start_mode?:string;start?:string;end?:string;from?:string;to?:string;days?:string[]}}|null;
 const launch=launchResult.data,batch=batchResult.data;
 const lifecycle={schedule:config?.schedule,launchState:launch?.state,launched:!!launch?.sarvam_campaign_id&&["cohort_submitted","cohort_completed"].includes(launch.state)};
 const status=campaignDisplayStatus(campaign.status,launch?.provider_status,lifecycle);
 if(!launch?.sarvam_campaign_id||!["Active","Hold","Ended","Cancelled","Pending"].includes(status))redirect("/campaigns/"+id+"/outbound");
 // Retry campaigns have their own provider IDs. Restrict them to retry requests
 // belonging to this exact campaign and dealership, never all dealership calls.
 // This audit table is service-role-only (RLS and no authenticated SELECT grant).
 // Campaign membership was authorized above; use the server-only key for this
 // narrowly scoped lookup rather than the user's Supabase session.
 const retryUrl=process.env.NEXT_PUBLIC_SUPABASE_URL,retryKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!retryUrl||!retryKey)throw Error("Secure retry reporting is unavailable.");
 const retryReader=createClient(retryUrl,retryKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:retryRequests,error:retryError}=await retryReader.from("voice_campaign_manual_retry_requests")
  .select("provider_campaign_id,recipient_phone,retry_agent_version").eq("campaign_id",id).eq("dealership_id",dealer).not("provider_campaign_id","is",null);
 if(retryError)throw Error("Unable to load linked retry campaigns.");
 const providerCampaignIds=[...new Set([launch.sarvam_campaign_id,...(retryRequests??[]).map(r=>r.provider_campaign_id).filter((v):v is string=>typeof v==="string"&&v.length>0)])];
 const retryVersions=new Map((retryRequests??[]).map(r=>[JSON.stringify([r.provider_campaign_id,r.recipient_phone]),r.retry_agent_version]));
 const customers=new Map<string,ProgressCustomer>();
 const campaignCalls:CampaignCallRecord[]=[];
 const uploadedByPhone=new Map<string,string[]>();
 const serviceByPhone=new Map<string,string>();
 const outcomeCounts:CallOutcomeCounts={answered:0,voicemail:0,failed:0,busy:0,no_answer:0,other:0,cancelled:0};
 const psfReport=newPsfReport();
 const daily=new Map<string,PerformanceDay>();
 let cohortVerified=false,columns:string[]=[],rows:string[][]=[],recordError="No locked recipient file is available for this campaign." ;
 if(batch&&batch.object_path===dealer+"/"+id+"/"+batch.csv_sha256+".csv"){
  try{
   // Campaign membership and batch scope were checked above. Keep the cohort bucket private.
   const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
   if(!url||!key)throw Error("Recipient storage unavailable");
   const storageReader=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
   const {data,error}=await storageReader.storage.from("frontvox-campaign-cohorts").download(batch.object_path);if(error||!data||data.size>5*1024*1024)throw Error();
   const csv=await data.text();const index=verifiedRecipientIndex(csv,batch);
   if(index.size!==batch.eligible_records)throw Error("Recipient identity verification failed");
   const parsed=parseCSV(csv);columns=parsed[0]??[];rows=parsed.slice(1);recordError="";
   const uploadedPhoneIndex=columns.indexOf(batch.phone_column);
   if(uploadedPhoneIndex>=0)for(const row of rows){const phone=normalizePhone(row[uploadedPhoneIndex]??"");if(phone&&!uploadedByPhone.has(phone))uploadedByPhone.set(phone,row);}
   for(const [phone,detail] of index){serviceByPhone.set(phone,detail.service_type);customers.set(phone,{phone,name:detail.customer_name,vehicle:detail.vehicle_model,registration:detail.registration_number,attempts:0,connected:false,ended:false,busyCall:false,noAnswerCall:false,last:null,duration:null,outcome:"",followup:"",summary:"",transcript:null});}
   cohortVerified=index.size===batch.eligible_records;
  }catch{columns=[];rows=[];recordError="Unable to verify the locked recipient file.";}
 }
 for(let offset=0;;offset+=250){
  const {data,error}=await supabase.from("voice_call_records").select("id,sarvam_campaign_id,dialed_number,status,started_at,attempted_at,ended_at,last_synced_at,duration_seconds,output_variables,transcript,human_status").eq("dealership_id",dealer).in("sarvam_campaign_id",providerCampaignIds).order("started_at",{ascending:false,nullsFirst:false}).order("id").range(offset,offset+249);
  if(error)throw Error("Unable to load verified campaign calls.");
  for(const call of data??[]){
   // Count every stored provider call, not just each customer’s latest disposition.
   const providerStatus=String(call.status??"").trim().toLowerCase().replace(/[\s-]+/g,"_");
   const bucket: keyof CallOutcomeCounts=providerStatus==="answered"?(call.human_status==="voicemail"?"voicemail":call.human_status==="human"?"answered":"other"):providerStatus==="failed"?"failed":providerStatus==="busy"?"busy":providerStatus==="no_answer"||providerStatus==="not_answered"?"no_answer":providerStatus==="cancelled"||providerStatus==="canceled"?"cancelled":"other";
   outcomeCounts[bucket]++;
   const output=call.output_variables&&typeof call.output_variables==="object"&&!Array.isArray(call.output_variables)?call.output_variables as Record<string,unknown>:{};
   if(config?.campaign_type==="PSF"&&bucket==="answered")addPsfFeedback(psfReport,output.psf_feedback_json);
   const timestamp=callReportingDate(call).date;
   if(timestamp&&Number.isFinite(Date.parse(timestamp))){
    const day=new Date(timestamp).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});
    const entry=daily.get(day)??{day,calls:0,connected:0,appointments:0};
    entry.calls++;if(bucket==="answered")entry.connected++;
    if(textValue(output.appointment_requested).toLowerCase()==="true"||Boolean(textValue(output.booking_reference)))entry.appointments++;
    daily.set(day,entry);
   }
   // Preserve every call attempt separately for the Call Logs-style records table.
   // Customer summaries above remain unchanged.
   const phone=normalizePhone(call.dialed_number??"");
   const customer=phone?customers.get(phone):undefined;
   const cohort=phone?uploadedByPhone.get(phone):undefined;
   const uploaded=(...names:string[])=>{const idx=columns.findIndex(h=>names.includes(h.trim().toLowerCase()));return idx>=0?cohort?.[idx]??"":"";};
   // Match the verified upload's actual header names and variable mapping.
   // Do not let a four-digit voice-agent field mask an available full registration.
   const mapping=batch?.variable_mapping&&typeof batch.variable_mapping==="object"&&!Array.isArray(batch.variable_mapping)?batch.variable_mapping as Record<string,unknown>:{};
   const normalizedHeader=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]/g,"");
   const registrationAliases=["vehicle_registration_number","registration_number","Registration Number","Reg. No.","Reg. Number","registration no","vehicle number","vehicle_no","vehicle_registration_no","registration","reg_no","reg number","vehicle registration"];
   const registrationCandidates:string[]=[];
   for(const alias of registrationAliases){
    for(const candidate of [textValue(mapping[alias]),alias]){
     if(!candidate)continue;
     const index=columns.findIndex(header=>normalizedHeader(header)===normalizedHeader(candidate));
     if(index>=0&&cohort?.[index]?.trim())registrationCandidates.push(cohort[index].trim());
    }
   }
   if(customer?.registration)registrationCandidates.push(customer.registration);
   const reportedRegistration=textValue(output.vehicle_registration_number)||textValue(output.registration_number);
   if(reportedRegistration)registrationCandidates.push(reportedRegistration);
   // Never reconstruct or invent a full plate from the four spoken digits.
   // Prefer verified full plates; otherwise retain the known suffix or show —.
   const registrationForDisplay=registrationCandidates.find(value=>value.replace(/[^a-z0-9]/gi,"").length>4)
    ||registrationCandidates.find(value=>value.replace(/[^a-z0-9]/gi,"").length===4)
    ||uploaded("vehicle_registration_last4").trim()
    ||"—";
   const reported=callReportingDate(call);
   campaignCalls.push({
    id:call.id,
    agentVersion:call.sarvam_campaign_id===launch.sarvam_campaign_id?config?.agent_version_label??"":String(retryVersions.get(JSON.stringify([call.sarvam_campaign_id,phone]))??""),
    phone:call.dialed_number??phone??"",
    name:textValue(output.customer_name)||customer?.name||uploaded("customer_name","name"),
    registration:registrationForDisplay,
    model:textValue(output.vehicle_model)||customer?.vehicle||uploaded("vehicle_model"),
    service:textValue(output.service_type)||textValue(output.service_category)||(phone?serviceByPhone.get(phone):undefined)||uploaded("service_type","work_type"),
    status:providerStatus||"other",
    humanStatus:call.human_status==="human"?"human":call.human_status==="voicemail"?"voicemail":"unknown",
    category:reportCallCategory(call),
    output,
    resultFinal:!!call.ended_at,
    reportingDate:reported.date,
    reportingSource:reported.source,
    duration:call.duration_seconds??null,
    summary:textValue(output.call_summary),
    nextAction:textValue(output.next_sales_followup_action),
    transcript:call.transcript??null,
    appointment:false
   });
   if(!phone)continue;
   const row:ProgressCustomer=customers.get(phone)??{phone,name:textValue(output.customer_name),vehicle:textValue(output.vehicle_model),registration:textValue(output.vehicle_registration_number)||textValue(output.registration_number),attempts:0,connected:false,ended:false,busyCall:false,noAnswerCall:false,last:null,duration:null,outcome:"",followup:"",summary:"",transcript:null};
   if(row.attempts===0){row.last=call.started_at??call.ended_at??null;row.duration=call.duration_seconds??null;row.outcome=textValue(output.call_disposition);row.callCategory=reportCallCategory(call);row.rawStatus=bucket;row.followup=textValue(output.next_sales_followup_action);row.summary=textValue(output.call_summary);row.transcript=call.transcript??null;}
   row.attempts++;row.connected ||= bucket==="answered";row.ended ||= hasTerminalCallOutcome(call);row.busyCall ||= bucket==="busy";row.noAnswerCall ||= bucket==="no_answer";customers.set(phone,row);
  }
  if((data??[]).length<250)break;
 }
 // Read only exact references and source-call callbacks through the authorized
 // tenant session. Unavailable verification fails closed, never invents a booking.
 const refs=[...new Set(campaignCalls.map(c=>textValue(c.output?.booking_reference)).filter(Boolean))];
 const appointments:{booking_reference:string;mobile:string;vehicle_registration_number:string|null;status:string}[]=[];
 for(let i=0;i<refs.length;i+=100){
  const {data,error}=await supabase.from("crm_appointments").select("booking_reference,mobile,vehicle_registration_number,status").eq("dealership_id",dealer).in("booking_reference",refs.slice(i,i+100));
  if(error)throw Error("Unable to verify campaign appointments.");
  appointments.push(...(data??[]));
 }
 const callbackIds=new Set<string>();
 for(let i=0;i<campaignCalls.length;i+=100){
  const {data,error}=await supabase.from("crm_callbacks").select("source_call_record_id,status").eq("dealership_id",dealer).in("source_call_record_id",campaignCalls.slice(i,i+100).map(c=>c.id));
  if(error)throw Error("Unable to verify campaign callbacks.");
  for(const cb of data??[])if(["pending","in_progress","scheduled"].includes(String(cb.status).toLowerCase())&&cb.source_call_record_id)callbackIds.add(cb.source_call_record_id);
 }
 for(const call of campaignCalls){
  call.appointment=appointments.some(a=>a.booking_reference===textValue(call.output?.booking_reference)&&normalizePhone(a.mobile)===normalizePhone(call.phone)&&["confirmed","scheduled"].includes(String(a.status).toLowerCase())&&(!a.vehicle_registration_number||a.vehicle_registration_number.replace(/[^a-z0-9]/gi,"").toUpperCase().endsWith(call.registration.replace(/[^a-z0-9]/gi,"").toUpperCase())&&!!call.registration));
  call.callbackRecorded=callbackIds.has(call.id);
 }
 // Recompute conversation counts using the same evidence rules as the row.
 const previouslyAnswered=outcomeCounts.answered+outcomeCounts.voicemail;
 outcomeCounts.answered=0;outcomeCounts.voicemail=0;
 for(const day of daily.values())day.connected=0;
 for(const call of campaignCalls){
  const outcome=classifyCall(call);
  if(outcome.human)outcomeCounts.answered++;
  else if(outcome.reason==="Voicemail")outcomeCounts.voicemail++;
  if(call.reportingDate&&call.reportingSource!=="synced"&&outcome.human){const day=daily.get(new Date(call.reportingDate).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"}));if(day)day.connected++;}
 }
 outcomeCounts.other+=previouslyAnswered-outcomeCounts.answered-outcomeCounts.voicemail;
 for(const customer of customers.values())customer.connected=campaignCalls.some(c=>normalizePhone(c.phone)===customer.phone&&classifyCall(c).human);
 // Include linked manual retry campaigns alongside native attempts. Assign a stable
 // per-recipient ordinal to every stored provider attempt, never replacing
 // the first attempt with a retry or counting extra recipients.
 const grouped=new Map<string,CampaignCallRecord[]>();
 for(const call of campaignCalls){
  const phone=normalizePhone(call.phone);
  if(!phone)continue;
  const group=grouped.get(phone)??[];group.push(call);grouped.set(phone,group);
 }
 for(const group of grouped.values()){
  group.sort((a,b)=>{
   const aa=a.reportingSource!=="synced"&&a.reportingDate?Date.parse(a.reportingDate):NaN;
   const bb=b.reportingSource!=="synced"&&b.reportingDate?Date.parse(b.reportingDate):NaN;
   if(Number.isFinite(aa)&&Number.isFinite(bb)&&aa!==bb)return aa-bb;
   if(Number.isFinite(aa)!==Number.isFinite(bb))return Number.isFinite(aa)?-1:1;
   return a.id.localeCompare(b.id);
  });
  for(let i=0;i<group.length;i++){group[i].attemptNumber=i+1;group[i].attemptTotal=group.length;}
 }
 return {campaignType:config?.campaign_type==="PSF"?"PSF" as const:"SMR" as const,psfReport,calls:campaignCalls,columns:columns,rows:rows,phoneColumn:batch?.phone_column??"",recordError:recordError,id:id,name:campaign.name,dealership:dealerResult.data?.name??"Assigned dealership",agent:agentSnapshot.find(a=>a.id===config?.agent_label)?.name??config?.agent_label??"Not configured",version:config?.agent_version_label??"",caller:config?.outgoing_number_label??"",schedule:config?.schedule??null,status:status,readOnly:readOnly,outcomeCounts:outcomeCounts,daily:[...daily.values()].sort((a,b)=>a.day.localeCompare(b.day)),customers:[...customers.values()],total:batch?.eligible_records??null,cohortVerified:cohortVerified,transitionTimes:campaignTransitionTimes(lifecycle),canPause:!readOnly&&campaign.status==="APPROVED"&&status==="Active",canCancel:!readOnly&&campaign.status==="APPROVED"&&["Active","Hold","Pending"].includes(status),canResume:!readOnly&&campaign.status==="APPROVED"&&status==="Hold"&&launch.state==="cohort_completed"&&launch.provider_status==="paused"&&process.env.ENABLE_LIVE_CALLS==="true"};
}

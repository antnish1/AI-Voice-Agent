import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {requireItSuperUser} from "@/lib/it-access";
import {callingEnabled,sha256,sarvamPost,sarvamPath,friendlySarvamFailure,SarvamRequestError} from "@/lib/sarvam/outbound-provider";
import {agentCohortSchemas} from "@/lib/sarvam/agent-cohort-schemas";
import {followUpDate} from "@/lib/sarvam/service-recipients";
import {earliestCampaignStart,resolveCampaignStart,hasCallingWindow} from "@/lib/sarvam/campaign-start";
import {normalizePhone,prepareRecipients} from "@/lib/sarvam/recipient-validation";
import {validateKajalInputs} from "@/lib/sarvam/cohort-integrity";
import {addVerifiedSpeechDates} from "@/lib/sarvam/verified-spoken-dates";
import {campaignRetryPolicy,sarvamRetryConfig} from "@/lib/sarvam/campaign-retry-policy";
export const runtime="nodejs";

const days:Record<string,string>={Mon:"Monday",Tue:"Tuesday",Wed:"Wednesday",Thu:"Thursday",Fri:"Friday",Sat:"Saturday",Sun:"Sunday"};
export async function POST(request:Request){
 try{
  const {supabase}=await requireItSuperUser();
  if(!callingEnabled("campaign"))return NextResponse.json({error:"Campaign launch is disabled in Vercel Production. No calls have been initiated."},{status:403});
  const input=await request.json();
  const id=String(input.campaignId??"");
  if(!/^[\da-f-]{36}$/i.test(id))return NextResponse.json({error:"Invalid campaign ID"},{status:400});
  const {data:campaign,error:campaignError}=await supabase.from("campaigns").select("id,name,dealership_id,status,approved_by,approved_at,historical_read_only").eq("id",id).maybeSingle();
  if(campaignError||!campaign||campaign.historical_read_only||!["DRAFT","PENDING","PENDING_MANAGER_APPROVAL","PAUSED","APPROVED"].includes(campaign.status))
   return NextResponse.json({error:"A pending or held local campaign is required before launching."},{status:403});
  if(input.confirm!=="LAUNCH "+campaign.name||input.confirmedLaunch!==true)return NextResponse.json({error:"Exact campaign confirmation and explicit authorization to launch real calls are required."},{status:400});
  const [{data:batch,error:batchError},{data:config,error:configError}]=await Promise.all([
   supabase.from("campaign_recipient_batches").select("*").eq("campaign_id",id).eq("dealership_id",campaign.dealership_id).maybeSingle(),
   supabase.from("campaign_draft_configs").select("configuration").eq("campaign_id",id).eq("dealership_id",campaign.dealership_id).maybeSingle()
  ]);
  if(batchError||!batch)return NextResponse.json({error:"The locked recipient cohort is missing or unavailable."},{status:409});
  if(configError||!config)return NextResponse.json({error:"Campaign configuration is missing or unavailable."},{status:409});
  const setup=config.configuration as {campaign_type?:"SMR"|"PSF";voice_override?:boolean;allow_early_kia_outreach?:boolean;agent_label?:string;agent_version_label?:string;telephony_label?:string;outgoing_number_label?:string;schedule?:{start_mode?:"now"|"custom";start?:string;end?:string;days?:string[];from?:string;to?:string;max_retries?:number;retry_interval_minutes?:number}};
  const agent=String(input.agentId??""),version=Number(input.appVersion),connection=String(input.connectionId??""),sender=normalizePhone(String(input.callerNumber??""));
  if(!/^[\w.\-]{3,200}$/.test(agent)||!Number.isInteger(version)||version<1||
     !/^[\w.\-]{3,200}$/.test(connection)||!sender||
     setup.agent_label!==agent||setup.agent_version_label!==String(version)||
     setup.telephony_label!==connection||normalizePhone(setup.outgoing_number_label??"")!==sender)
   return NextResponse.json({error:"Agent, committed version, connection and caller number must exactly match the approved campaign draft."},{status:400});
  // V77 is deliberately a callback-only Kajal agent. Refuse any normal
  // campaign launch using it even if a user manually overrides the profile.
  // Do not infer role from the latest committed Sarvam version.
  if(agent==="Conversatio-95f7d6e8-61a2"&&version===77)
   return NextResponse.json({error:"Kajal V77 is callback-only and cannot launch a normal service campaign. Select committed Kajal V76 for personalized first-contact reminders."},{status:409});
  // The committed KIA v108 contains a retired one-customer Playground
 // fixture that overrode per-recipient vehicle models in real calls.
 // No NEW KIA campaign may launch on v108. Existing already-submitted
 // campaigns are not altered or re-dialed here.
 if(agent==="Conversatio-95f7d6e8-61a2"&&version===108&&
    campaign.dealership_id===process.env.VOICE_KIA_FOLLOWUP_DEALERSHIP_ID)
  return NextResponse.json({error:"KIA Kajal v108 contains a retired QA vehicle example and is not approved for new live campaigns. Publish a tested personalized v109+ and select that committed version."},{status:409});
 const {data:global,error:globalError}=await supabase.from("global_voice_defaults").select("agent_id,app_version,connection_id,caller_number,active").eq("singleton",true).maybeSingle();
  if(globalError||!global?.active)return NextResponse.json({error:"Global voice defaults are unavailable or inactive. Ask IT to check Voice Agent Defaults."},{status:409});
  const workflow=setup.campaign_type??"SMR";
  if(workflow!=="SMR"&&workflow!=="PSF")return NextResponse.json({error:"Unknown campaign workflow. No calls started."},{status:409});
  if(workflow==="PSF"){
   const {data:profile,error:profileError}=await supabase.from("campaign_voice_type_profiles").select("agent_id,app_version,connection_id,caller_number,active,intro_personalization_verified").eq("dealership_id",campaign.dealership_id).eq("campaign_type","PSF").maybeSingle();
   if(profile?.active&&!profile.intro_personalization_verified)return NextResponse.json({error:"PSF calling is on hold: this agent version has not passed the required spoken introduction personalization test. The fixed test vehicle was removed from v24, but a real voice test and approval are still required. No calls started."},{status:409});
   if(profileError||!profile?.active||profile.agent_id!==agent||profile.app_version!==version||profile.connection_id!==connection||normalizePhone(profile.caller_number)!==sender||setup.voice_override!==true)
    return NextResponse.json({error:"The approved PSF agent profile has changed or is inactive. Refresh and re-approve the campaign; no calls started."},{status:409});
  }else{
   if(agent==="PSF-KIA-7061c807-0b27")return NextResponse.json({error:"Anjali PSF agent cannot run an SMR campaign."},{status:409});
   if(setup.voice_override!==true&&(global.agent_id!==agent||global.app_version!==version||global.connection_id!==connection||normalizePhone(global.caller_number)!==sender))return NextResponse.json({error:"Voice defaults changed. Refresh the campaign configuration and review the latest version before starting."},{status:409});
  }
  const schedule=setup.schedule;
  const approvedStart=new Date((schedule?.start??"")+"T"+(schedule?.from??"")+":00+05:30"),end=new Date((schedule?.end??"")+"T"+(schedule?.to??"")+":00+05:30");
  const initialNow=Date.now();
  let start=new Date(resolveCampaignStart(approvedStart.getTime(),initialNow,schedule?.start_mode));
  const istDate=(date:Date)=>{
   const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
   const get=(part:string)=>parts.find(p=>p.type===part)?.value??"";
   return get("year")+"-"+get("month")+"-"+get("day");
  };
  if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||
     start.getTime()<earliestCampaignStart(initialNow)||end.getTime()<=start.getTime()||end.getTime()>start.getTime()+30*86400000||
     (schedule?.start_mode!=="now"&&istDate(start)!==setup.schedule?.start)||
     istDate(end)!==setup.schedule?.end)
   return NextResponse.json({error:"Choose a valid IST schedule starting at least five minutes ahead, with a future end time and a maximum 30-day period. For immediate calling select Now."},{status:400});
  let retryConfig:ReturnType<typeof sarvamRetryConfig>;
  try{retryConfig=sarvamRetryConfig(campaignRetryPolicy({max_retries:schedule?.max_retries??0,retry_interval_minutes:schedule?.retry_interval_minutes??60}));}
  catch{return NextResponse.json({error:"Approved campaign retry settings are invalid. Review the saved configuration."},{status:400});}
  if(!schedule||!/^([01]\d|2[0-3]):[0-5]\d$/.test(schedule.from??"")||
     !/^([01]\d|2[0-3]):[0-5]\d$/.test(schedule.to??"")||
     (schedule.from??"")>=(schedule.to??"")||!schedule.days?.length||schedule.days.some(x=>!days[x]))
   return NextResponse.json({error:"Approved dialing schedule is invalid."},{status:400});
  if(!process.env.SARVAM_STORED_WEBHOOK_ID)
   return NextResponse.json({error:"A signed stored Sarvam webhook ID is required before campaign launch."},{status:503});
  const {data:file,error:fileError}=await supabase.storage.from("frontvox-campaign-cohorts").download(batch.object_path);
  if(fileError||!file)return NextResponse.json({error:"Approved recipient file cannot be retrieved."},{status:503});
  const csv=await file.text();
  if(sha256(csv)!==batch.csv_sha256)return NextResponse.json({error:"Recipient cohort digest changed after approval."},{status:409});
  const prepared=prepareRecipients(csv,{phoneColumn:batch.phone_column,consentColumn:batch.consent_column,dncColumn:batch.dnc_column,variableMapping:batch.variable_mapping??{}});
  if(prepared.eligible!==batch.eligible_records||prepared.excluded!==0)
   return NextResponse.json({error:"Recipient counts do not match the locked approved cohort."},{status:409});
  // A global Kajal default must not silently replace the intended KIA agent version.
  const isKiaKajalRecipientBatch=agent==="Conversatio-95f7d6e8-61a2"&&(
   (Boolean(process.env.VOICE_KIA_FOLLOWUP_DEALERSHIP_ID)&&campaign.dealership_id===process.env.VOICE_KIA_FOLLOWUP_DEALERSHIP_ID)||
   prepared.users.some(u=>String(u.app_variables.vehicle_manufacturer??"").trim().toUpperCase()==="KIA")
  );
  if(isKiaKajalRecipientBatch&&version<109)
   return NextResponse.json({error:"Frontier KIA service campaigns require committed Kajal v109 or later. This draft selected an older global agent version. Save an explicit campaign-specific Kajal version override on a new unlaunched draft before approval. No Sarvam campaign was created."},{status:409});
  // Recompute after storage and validation, before the payload and its reservation hash are built.
  const submitNow=Date.now();
  start=new Date(resolveCampaignStart(approvedStart.getTime(),submitNow,schedule.start_mode));
  if(start.getTime()<earliestCampaignStart(submitNow)||start>=end||!hasCallingWindow(start,end,schedule.days,schedule.from!,schedule.to!))return NextResponse.json({error:"No valid calling window remains with the required five-minute scheduling buffer. Extend or edit the schedule before starting. No remote campaign was created."},{status:400});
  const schema=agentCohortSchemas[agent]?.[version];
  if(workflow==="PSF"&&!schema)return NextResponse.json({error:"The selected Anjali version has no verified PSF variable schema. No calls started."},{status:409});
  // Unknown Kajal versions must be checked before Sarvam creates a scheduled KIA campaign.
  if(isKiaKajalRecipientBatch&&!schema)
   return NextResponse.json({error:"No verified cohort schema exists for this Kajal version. Have IT verify its committed agent variables before using it for Frontier KIA. No Sarvam campaign was created."},{status:409});
  // PSF sends only its dedicated post-service variables. Kajal SMR is unchanged.
  if(workflow==="PSF"&&batch.phone_column!=="phone_number")return NextResponse.json({error:"PSF requires the approved typed recipient cohort."},{status:409});
  // Other manual versions retain their existing behavior; known schemas get compatibility filtering.
  if(!/^[A-Za-z0-9_ -]{1,50}$/.test(batch.cohort_name))return NextResponse.json({error:"Cohort name must contain 1–50 letters, numbers, spaces, underscores or hyphens."},{status:400});
  const allowed=new Set(schema??[]),incompatible=new Set<string>();
  const defaults:Record<string,string[]>={callback_is_followup:["FALSE"],time_due_verified:["FALSE"],authorized_contact_for_crm:["TRUE"],free_expiry_wording_approved:["FALSE"],service_schedule_verified:["FALSE"],free_service_eligible:["FALSE"],free_service_terms_verified:["FALSE"],warranty_terms_verified:["FALSE"],warranty_active:["FALSE"]};
  const cohortUsers=prepared.users.map(user=>{
   const variables:Record<string,string>=schema?{}:{...user.app_variables};
   if(schema)for(const [key,value] of Object.entries(user.app_variables)){
    if(allowed.has(key))variables[key]=value;
    else if(key==="vehicle_registration_number"&&allowed.has("registration_number"))variables.registration_number=value;
    else if(!value)continue;
    else if(key==="service_due_km"&&allowed.has("next_service_due_odometer_km")&&!user.app_variables.next_service_due_odometer_km)variables.next_service_due_odometer_km=value;
    else if(batch.phone_column!=="phone_number"||!defaults[key]?.includes(value))incompatible.add(key);
   }
   // The verified KIA source sheet stores the dealership contact as 91XXXXXXXXXX.
   // Sarvam's earlier accepted v109 cohort used +91XXXXXXXXXX; normalize only
   // the representation, not the number or its source. Malformed values remain
   // unchanged so validateKajalInputs still rejects them before creating calls.
   if(isKiaKajalRecipientBatch&&variables.dealership_official_phone){
    const normalizedOfficialPhone=normalizePhone(variables.dealership_official_phone);
    if(normalizedOfficialPhone)variables.dealership_official_phone=normalizedOfficialPhone;
   }
   if(batch.phone_column==="phone_number"){
    if(allowed.has("vehicle_registration_number")&&!Object.prototype.hasOwnProperty.call(variables,"vehicle_registration_number"))variables.vehicle_registration_number="";
    // The service template clears date columns at staging so the exact dates
    // must always be recomputed here, even for not-yet-registered agent versions.
    if(allowed.has("call_plus_3_date")||(!schema&&Object.prototype.hasOwnProperty.call(variables,"call_plus_3_date")))variables.call_plus_3_date=followUpDate(istDate(start),3);
    if(allowed.has("call_plus_7_date")||(!schema&&Object.prototype.hasOwnProperty.call(variables,"call_plus_7_date")))variables.call_plus_7_date=followUpDate(istDate(start),7);
   }
   return {...user,app_variables:agent==="Conversatio-95f7d6e8-61a2"&&version>=76?addVerifiedSpeechDates(variables):variables};
  });
  // Re-check privacy/vehicle suppression at the last possible moment, even
  // when the cohort was staged before a later explicit opt-out or vehicle sale.
  const numbers=new Set(cohortUsers.map(u=>normalizePhone(u.user_phone_number)).filter((n):n is string=>!!n));
  const suppressed=new Set<string>(),sold=new Set<string>();
  const {data:optOuts,error:optError}=await supabase.from("crm_contact_suppressions")
   .select("mobile").eq("dealership_id",campaign.dealership_id).in("mobile",[...numbers]);
  if(optError)return NextResponse.json({error:"Could not verify current no-call requests. No calls started."},{status:503});
  for(const x of optOuts??[]){const n=normalizePhone(x.mobile);if(n)suppressed.add(n);}
  const {data:customerSuppressions,error:customerError}=await supabase.from("customers")
   .select("mobile,do_not_call,consent_status").eq("dealership_id",campaign.dealership_id).in("mobile",[...numbers]);
  if(customerError)return NextResponse.json({error:"Could not verify customer contact permissions. No calls started."},{status:503});
  for(const x of customerSuppressions??[]){
   const n=normalizePhone(x.mobile??"");
   if(n&&(x.do_not_call||["declined","denied","revoked","withdrawn","opted_out","no","false","rejected"].includes(String(x.consent_status).toLowerCase())))suppressed.add(n);
  }
  const {data:soldRows,error:soldError}=await supabase.from("crm_vehicle_outreach_suppressions")
   .select("mobile,registration_number").eq("dealership_id",campaign.dealership_id).in("mobile",[...numbers]);
  if(soldError)return NextResponse.json({error:"Could not verify vehicle outreach restrictions. No calls started."},{status:503});
  for(const x of soldRows??[]){const n=normalizePhone(x.mobile);if(n)sold.add(n+"|"+String(x.registration_number).replace(/[^a-zA-Z0-9]/g,"").toUpperCase());}
  const privacyIssues=cohortUsers.flatMap((u,i)=>{
   const n=normalizePhone(u.user_phone_number)??"";
   const reg=String(u.app_variables.vehicle_registration_number??"").replace(/[^a-zA-Z0-9]/g,"").toUpperCase();
   return suppressed.has(n)||sold.has(n+"|"+reg)?["Recipient "+(i+1)+": active contact/vehicle suppression."]: [];
  });
  if(privacyIssues.length)return NextResponse.json({error:"The uploaded list includes recently opted-out or sold-vehicle records. Restage a screened cohort before launching; no calls initiated.",details:privacyIssues},{status:409});
  if(incompatible.size)return NextResponse.json({error:"Selected agent version does not support these populated fields: "+[...incompatible].sort().join(", ")+". Review the approved mapping or choose a compatible committed version. No remote campaign was created."},{status:400});
  // A source-row KIA Followup Date remains the default earliest outreach day.
  // An IT-approved, campaign-scoped exception permits an earlier date only
  // when the specific campaign is explicitly flagged in the locked configuration.
  // Launch still requires manager approval, authenticated operator confirmation,
  // allowed calling hours, suppression checks and an immutable launch snapshot.
  if(agent==="Conversatio-95f7d6e8-61a2"&&version>=108&&setup.allow_early_kia_outreach!==true){
   const campaignStartDay=istDate(start);
   const earlyKiaRows=cohortUsers.flatMap((u,index)=>{
    const v=u.app_variables;
    const target=String(v.customer_followup_target_date??"").trim();
    return String(v.vehicle_manufacturer??"").toUpperCase()==="KIA"&&
     target&&target>campaignStartDay?[index+1]:[];
   });
   if(earlyKiaRows.length)
    return NextResponse.json({
     error:"KIA reminder list contains recipient follow-up dates later than the scheduled campaign start. No calls were initiated. Reschedule the campaign or restage eligible rows after manager review.",
     blocked_recipient_rows:earlyKiaRows.slice(0,30),count:earlyKiaRows.length
    },{status:409,headers:{"Cache-Control":"no-store"}});
  }
  // For Kajal V61/V62 use the exact original IST campaign date and verified inputs.
  // Reject missing or conflicting thresholds before any provider side effect.
  const inputProblems=validateKajalInputs(cohortUsers,agent,version,followUpDate(istDate(start),3),followUpDate(istDate(start),7));
  if(inputProblems.length)return NextResponse.json({error:"Recipient data did not pass pre-launch verification. No calls were initiated. "+inputProblems.slice(0,3).join(" "),details:inputProblems},{status:409,headers:{"Cache-Control":"no-store"}});
  const recipientPayloadHash=sha256(JSON.stringify(cohortUsers));

  const launchBody={
   name:campaign.name,description:"Approved Frontier Voice CRM campaign",app_config:{
    app_id:agent,app_version:version,app_type:"agent",attempts_per_second:1,
    connection_configs:[{connection_id:connection,phone_numbers:[sender],weight:1}],
    retry_config:retryConfig,
    webhook_config:{webhook_id:process.env.SARVAM_STORED_WEBHOOK_ID}
   },
   start_timestamp:start.toISOString(),end_timestamp:end.toISOString(),
   allowed_schedule:{timezone:"Asia/Kolkata",allowed_start_time:schedule.from,allowed_end_time:schedule.to,allowed_days:schedule.days.map(x=>days[x])}
  };
  const configHash=sha256(JSON.stringify({launchBody,recipientPayloadHash}));
  const {data:reservation,error:reserveError}=await supabase.rpc("frontvox_reserve_direct_launch",{p_campaign:id,p_dealer:campaign.dealership_id,p_expected_config:config.configuration,p_recipient_hash:batch.csv_sha256,p_config_hash:configHash});
  if(reserveError||!reservation)return NextResponse.json({error:"This campaign already has a launch attempt. Check its state; do not retry blindly."},{status:409});
  const persistFailure=async(stage:string,message:string,cause?:unknown)=>{
   const base={state:"needs_reconciliation",updated_at:new Date().toISOString()};
   const scoped=()=>supabase.from("voice_campaign_launches");
   const diagnostic=await scoped().update({...base,failure_stage:stage,failure_http_status:cause instanceof SarvamRequestError?cause.status:null,failure_message:message.slice(0,2000)}).eq("campaign_id",id).eq("dealership_id",campaign.dealership_id);
   if(diagnostic.error){const fallback=await scoped().update(base).eq("campaign_id",id).eq("dealership_id",campaign.dealership_id);if(fallback.error)console.warn("Launch reconciliation persistence failed",{campaignId:id,stage});}
  };
  // Immutable, access-restricted launch snapshot for auditing the exact values
  // sent to Sarvam. Persist before creating any chargeable remote campaign.
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!serviceKey){
   await persistFailure("input_snapshot","Secure input snapshot storage is not configured.");
   return NextResponse.json({error:"Secure campaign input storage is unavailable. No remote campaign was created."},{status:503});
  }
  const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {error:snapshotError}=await admin.from("voice_campaign_input_snapshots").insert({
   campaign_id:id,dealership_id:campaign.dealership_id,agent_id:agent,agent_version:version,
   source_csv_sha256:batch.csv_sha256,payload_sha256:recipientPayloadHash,
   recipient_count:cohortUsers.length,payload:cohortUsers
  });
  if(snapshotError){
   await persistFailure("input_snapshot","Could not securely record the verified recipient payload.");
   return NextResponse.json({error:"Secure campaign input snapshot failed. Apply the reviewed migration before launch. No remote campaign was created."},{status:503});
  }
  let providerId="",stage="campaign_creation";
  try{
   const created=await sarvamPost(sarvamPath("campaigns"),launchBody);
   if(typeof created.campaign_id!=="string"||!created.campaign_id)throw Error("Missing provider campaign ID");
   providerId=created.campaign_id;stage="save_campaign_reference";
   const {error:updatedError}=await supabase.from("voice_campaign_launches").update({sarvam_campaign_id:providerId,state:"campaign_created",updated_at:new Date().toISOString()}).eq("campaign_id",id);
   if(updatedError)throw Error("Could not save remote campaign ID");
   stage="map_campaign_webhooks";
   const {error:linkError}=await supabase.from("voice_campaign_links").insert({campaign_id:id,dealership_id:campaign.dealership_id,sarvam_campaign_id:providerId,agent_id:agent});
   if(linkError)throw Error("Could not map remote campaign for signed webhooks");
  }catch(e){
   await persistFailure(stage,stage==="save_campaign_reference"?"Provider returned a campaign ID but CRM could not save it.":stage==="map_campaign_webhooks"?"CRM could not map the campaign for signed webhooks.":friendlySarvamFailure(e),e);
   return NextResponse.json({error:"Campaign creation could not be confirmed for the selected agent version "+version+". "+friendlySarvamFailure(e)+" Check the campaign in Sarvam before trying again.",reconciliationRequired:true},{status:502});
  }
  // Reserve cohort submission before calling provider so retries cannot double-enqueue calls.
  const {data:cohortReservation,error:reserveCohortError}=await supabase.from("voice_campaign_launches").update({state:"cohort_submitting",updated_at:new Date().toISOString()}).eq("campaign_id",id).eq("state","campaign_created").select("campaign_id").maybeSingle();
  if(reserveCohortError||!cohortReservation){if(reserveCohortError)await persistFailure("reserve_cohort","CRM could not reserve customer upload.");return NextResponse.json({error:"Campaign created in Sarvam, but CRM could not prepare the customer list for upload. Check the campaign in Sarvam before trying again.",reconciliationRequired:true},{status:502});}
  stage="cohort_submission";
  try{
   const streamed=await sarvamPost(sarvamPath("campaigns","/"+encodeURIComponent(providerId)+"/cohorts/stream"),{
    name:batch.cohort_name,users:cohortUsers
   });
   const cohortId=typeof streamed.cohort_id==="string"?streamed.cohort_id:typeof streamed.id==="string"?streamed.id:"";
   if(!/^[A-Za-z0-9_-]{1,200}$/.test(cohortId))throw Error("Provider did not acknowledge cohort");
   stage="save_cohort_reference";
   const {error:statusError}=await supabase.from("voice_campaign_launches").update({state:"cohort_submitted",provider_status:"scheduled",sarvam_cohort_id:cohortId,updated_at:new Date().toISOString()}).eq("campaign_id",id);
   if(statusError)throw Error("Could not persist cohort state");
   return NextResponse.json({ok:true,campaignId:providerId,cohortId:cohortId,cohortStatus:streamed.status??"processing",message:"Sarvam accepted campaign and recipient cohort. Confirm processing status before the scheduled dialing window."});
  }catch(e){
   console.warn("Sarvam cohort submission requires reconciliation",{campaignId:id,reason:friendlySarvamFailure(e)});
   await persistFailure(stage,stage==="save_cohort_reference"?"Sarvam accepted the list, but CRM could not save its reference.":e instanceof Error&&e.message==="Provider did not acknowledge cohort"?"Sarvam did not return a customer-list ID.":friendlySarvamFailure(e),e);
   return NextResponse.json({error:"Campaign created in Sarvam, but customer upload could not be confirmed. "+(e instanceof Error&&e.message==="Provider did not acknowledge cohort"?"Sarvam did not return a customer-list ID.":e instanceof Error&&e.message==="Could not persist cohort state"?"Sarvam accepted the list, but CRM could not save its reference.":friendlySarvamFailure(e))+" Check Sarvam before retrying to avoid duplicate calls.",reconciliationRequired:true},{status:502});
  }
 }catch{return NextResponse.json({error:"Campaign launch was not authorized or its configuration could not be validated."},{status:403});}
}

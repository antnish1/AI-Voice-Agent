import "server-only";
import { requireMembership,canCreateCampaign } from "@/lib/auth";
import {campaignRetryPolicy,type CampaignRetryPolicy} from "./campaign-retry-policy";
import {type CampaignType} from "./psf-recipients";
type WizardInput={dealershipId:string;name:string;period?:string;configuration:{
 campaign_type:CampaignType;
 description:string;agent_label:string;agent_version_label:string;telephony_label:string;outgoing_number_label:string;
 schedule:{start_mode?:"now"|"custom";start:string;end:string;days:string[];from:string;to:string;cps:number;max_retries:number;retry_interval_minutes:number};
 recipient_preview:{filename:string;total_rows:number;phone_column:string;preview_only:true};
}};
async function saveWizardDraft(input:WizardInput):Promise<{error?:string;id?:string;reference?:string}>{
 try{
  if(!input||typeof input.name!=="string"||input.name.trim().length<3||input.name.trim().length>120) return {error:"Campaign name must be 3–120 characters."};
  const {supabase,membership}=await requireMembership(input.dealershipId);
  if(!membership||membership.dealership_id!==input.dealershipId||!canCreateCampaign(membership.role))return {error:"You may create drafts only for your assigned dealership."};
  const c=input.configuration,s=c?.schedule,r=c?.recipient_preview;
  if(!c||!s||!r||!Array.isArray(s.days)||s.days.some(d=>!["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].includes(d))||
     !Number.isInteger(s.cps)||s.cps<1||s.cps>30||!Number.isInteger(s.max_retries)||s.max_retries<0||s.max_retries>3||
     ![5,30,60,120].includes(s.retry_interval_minutes)||
     (s.start&&s.end&&s.end<s.start)||!Number.isInteger(r.total_rows)||r.total_rows<1||r.total_rows>50000||r.preview_only!==true)
     return {error:"Campaign settings are invalid."};
  const {data:global,error:globalError}=await supabase.from("global_voice_defaults").select("agent_id,app_version,connection_id,caller_number,active").eq("singleton",true).maybeSingle();
  if(globalError)return {error:"Global voice defaults unavailable."};
  const current=global?.active?global:null;
  // Do not accept recipient files, personal data, or guessed Sarvam IDs in a draft config.
  const clean=(v:string)=>String(v??"").slice(0,200);
  const safe={
   campaign_type:c.campaign_type,
   description:clean(c.description).slice(0,200),
   agent_label:current?.agent_id??"",agent_version_label:current?String(current.app_version):"",
   telephony_label:current?.connection_id??"",outgoing_number_label:current?.caller_number??"",
   schedule:{start:clean(s.start),end:clean(s.end),days:s.days,from:clean(s.from),to:clean(s.to),cps:s.cps,max_retries:s.max_retries,retry_interval_minutes:s.retry_interval_minutes},
   recipient_preview:{filename:clean(r.filename),total_rows:r.total_rows,phone_column:clean(r.phone_column),preview_only:true},
   sarvam_connected:false,launch_enabled:false
  };
  const {data,error}=input.period?await supabase.rpc("create_period_campaign_draft",{p_dealership_id:input.dealershipId,p_period:input.period,p_configuration:safe}):await supabase.rpc("create_campaign_draft_with_config",{p_dealership_id:input.dealershipId,p_name:input.name.trim(),p_configuration:safe});
  if(error)return {error:"Could not save draft. Please check database permissions and try again."};

  if(input.period){const result=data as {id:string;reference:string}|null;if(!result?.id||!result.reference)return {error:"Campaign reference was not returned."};return result;}
  return {id:String(data)};
 }catch{return {error:"Could not save this campaign draft."};}
}
/** Minimal InsureIT-style creation. Settings are server-controlled, never inferred from an Excel sheet. */
export async function createValidatedCampaignDraft(dealershipId:string,filename:string,totalRows:number,description="",period?:string,retry?:CampaignRetryPolicy,campaignType:CampaignType="SMR"):Promise<{error?:string;id?:string;reference?:string}>{
 try {
  const approvedRetry=campaignRetryPolicy(retry??{max_retries:0,retry_interval_minutes:60});
  const {supabase,membership}=await requireMembership(dealershipId);
  if(!membership||!canCreateCampaign(membership.role)||membership.dealership_id!==dealershipId)return {error:"You cannot create campaigns for another dealership."};
  if(!Number.isInteger(totalRows)||totalRows<1||totalRows>50000)return {error:"Select 1–50,000 customer records per campaign."};
  if(typeof description!=="string"||description.length>200)return {error:"Description must be 200 characters or fewer."};
  const {data:dealer,error}=await supabase.from("dealerships").select("name").eq("id",dealershipId).maybeSingle();
  if(error||!dealer?.name)return {error:"Could not verify the selected dealership."};
  if(campaignType!=="SMR"&&campaignType!=="PSF")return {error:"Unknown campaign type."};
  if(campaignType==="PSF"){
   if(!/\bkia\b/i.test(dealer.name))return {error:"The current Anjali PSF profile is for Frontier Kia only. Select a Kia dealership."};
   const {data:profile,error:profileError}=await supabase.from("campaign_voice_type_profiles").select("agent_id,app_version,active").eq("dealership_id",dealershipId).eq("campaign_type","PSF").maybeSingle();
   if(profileError||!profile?.active||!profile.agent_id||!profile.app_version)return {error:"PSF agent profile is not configured or active for this dealership. Ask IT to configure Anjali before creating PSF campaigns."};
  }
  // The date is based on IST, not the staff member's device clock. Start no sooner than tomorrow.
  const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const get=(name:string)=>Number(parts.find(x=>x.type===name)?.value??"0");
  const year=get("year"),month=get("month"),day=get("day");
  if(!period||!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(period)||Number(period.slice(0,4))<1900||Number(period.slice(0,4))>year)return {error:"Select a valid campaign month and year."};
  const startUtc=Date.UTC(year,month-1,day+1);
  const date=(value:number)=>new Date(value).toISOString().slice(0,10);
  const start=date(startUtc),end=date(startUtc+7*86400000);
  const name=(dealer.name+(campaignType==="PSF"?" PSF Campaign ":" Service Campaign ")+start).slice(0,120);
  // saveWizardDraft performs its own authoritative profile lookup and authorization.
  const draft=await saveWizardDraft({dealershipId,name,period,configuration:{
   campaign_type:campaignType,
   description:description.trim()||(campaignType==="PSF"?"Post-service feedback calling":"Service reminder calling"),
   agent_label:"",agent_version_label:"",telephony_label:"",outgoing_number_label:"",
   schedule:{start,end,days:["Mon","Tue","Wed","Thu","Fri","Sat"],from:"10:00",to:"18:00",cps:1,max_retries:approvedRetry.max_retries,retry_interval_minutes:approvedRetry.retry_interval_minutes},
   recipient_preview:{filename,total_rows:totalRows,phone_column:"Mobile",preview_only:true}
  }});
  return draft;
 }catch{return {error:"Could not create campaign draft."};}
}


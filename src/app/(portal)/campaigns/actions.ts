"use server";
import { revalidatePath } from "next/cache";
import { requireMembership, canPrepare,canCreateCampaign } from "@/lib/auth";
export async function createCampaign(_form:FormData){throw new Error("Upload a valid Excel or CSV recipient file using New Campaign.");}
export async function submitCampaign(form:FormData){
 const dealershipId=String(form.get("dealership_id")??""),id=String(form.get("campaign_id")??"");
 const {supabase,membership}=await requireMembership(dealershipId);
 if(!membership||!canPrepare(membership.role))throw new Error("Not authorized.");
 const {data:config,error:configError}=await supabase.from("campaign_draft_configs").select("configuration").eq("campaign_id",id).eq("dealership_id",dealershipId).maybeSingle();
 if(configError)throw new Error("Could not verify campaign setup.");
 const {data:batch,error:batchError}=await supabase.from("campaign_recipient_batches").select("csv_sha256,eligible_records").eq("campaign_id",id).eq("dealership_id",dealershipId).maybeSingle();
 if(batchError||!batch||batch.eligible_records<1)throw new Error("Stage a consent-screened, DNC-filtered CSV cohort before submitting for approval.");
 const {data,error}=await supabase.from("campaigns").update({status:"PENDING_MANAGER_APPROVAL"}).eq("id",id).eq("dealership_id",dealershipId).eq("status","DRAFT").select("id");
 if(error||!data?.length)throw new Error("Could not submit campaign.");
 revalidatePath("/campaigns");revalidatePath("/approvals");
}

export async function saveReviewSchedule(id:string,dealershipId:string,schedule:{start:string;end:string;days:string[];from:string;to:string;cps:number;max_retries:number;retry_interval_minutes:number}):Promise<{error?:string}>{
 try{
 const {requireItSuperUser}=await import("@/lib/it-access");const {supabase}=await requireItSuperUser();
 const {error}=await supabase.rpc("frontvox_save_review_schedule",{p_campaign:id,p_dealership:dealershipId,p_schedule:schedule});
 if(error)return {error:"Schedule could not be saved. Check the dates, calling hours and draft status."};
 revalidatePath("/campaigns/"+id+"/outbound");return {};
 }catch{return {error:"Unable to save schedule."};}
}

export async function setUnlaunchedCampaignState(id:string,dealershipId:string,decision:"PAUSED"|"REJECTED"){const {requireItSuperUser}=await import("@/lib/it-access");const {supabase,user}=await requireItSuperUser();if(!["PAUSED","REJECTED"].includes(decision))throw Error("Invalid action");const {data,error}=await supabase.from("campaigns").update({status:decision,approved_by:decision==="REJECTED"?user.id:null,approved_at:decision==="REJECTED"?new Date().toISOString():null}).eq("id",id).eq("dealership_id",dealershipId).in("status",["DRAFT","PENDING","PENDING_MANAGER_APPROVAL","APPROVED","PAUSED"]).select("id");if(error||!data?.length)throw Error("Campaign cannot be changed, or has already launched.");revalidatePath("/campaigns");revalidatePath("/campaigns/"+id+"/outbound");}

export async function refreshCampaignVoice(id:string):Promise<{error?:string;ok?:boolean}>{try{const {requireItSuperUser}=await import("@/lib/it-access");const {supabase}=await requireItSuperUser();const {error}=await supabase.rpc("frontvox_refresh_campaign_voice",{p_campaign:id,p_missing_only:false});if(error)return {error:"Unable to refresh voice configuration. Verify that global voice defaults are active and the campaign is not locked."};revalidatePath("/campaigns/"+id+"/outbound");return {ok:true};}catch{return {error:"Unable to refresh voice configuration."};}}

type CampaignVoiceFields={agentId:string;version:string;connectionId:string;callerNumber:string};
export async function saveCampaignVoice(id:string,dealershipId:string,voice:CampaignVoiceFields,expected:CampaignVoiceFields,manualVersionAcknowledged=false):Promise<{error?:string;voice?:CampaignVoiceFields}>{
 try{
  const {requireItSuperUser}=await import("@/lib/it-access");const {supabase}=await requireItSuperUser();
  if(!/^[0-9a-f-]{36}$/i.test(id)||!/^[0-9a-f-]{36}$/i.test(dealershipId))return {error:"Invalid campaign."};
  const agentId=String(voice?.agentId??"").trim(),version=Number(voice?.version),connectionId=String(voice?.connectionId??"").trim();
  const raw=String(voice?.callerNumber??"").trim().replace(/[\s()-]/g,""),callerNumber=/^[6-9]\d{9}$/.test(raw)?"+91"+raw:/^91[6-9]\d{9}$/.test(raw)?"+"+raw:raw;
  if(!/^[A-Za-z0-9_.-]{3,200}$/.test(agentId)||!Number.isSafeInteger(version)||version<1||version>2147483647||!/^[A-Za-z0-9_.-]{3,200}$/.test(connectionId)||!/^\+[1-9]\d{7,14}$/.test(callerNumber))return {error:"Enter a real Sarvam agent ID, committed version, telephony connection ID and valid caller number."};
  if(agentId==="Conversatio-95f7d6e8-61a2"&&version===77)
   return {error:"Kajal V77 is callback-only. Choose committed Kajal V76 for a normal service reminder campaign."};
  // Use the actual saved campaign configuration, not client-supplied expected fields,
  // to scope self-service Kajal version-only edits. Other credential edits retain verification.
  const {data:campaignConfig,error:configError}=await supabase.from("campaign_draft_configs").select("configuration").eq("campaign_id",id).eq("dealership_id",dealershipId).maybeSingle();
  if(configError||!campaignConfig)return {error:"Campaign configuration unavailable."};
  const configured=campaignConfig.configuration as {campaign_type?:string;agent_label?:string;telephony_label?:string;outgoing_number_label?:string};
  const workflow=configured.campaign_type??"SMR";
  if(workflow!=="SMR"&&workflow!=="PSF")return {error:"Unknown campaign workflow."};
  if(workflow==="PSF"&&agentId!=="PSF-KIA-7061c807-0b27")return {error:"PSF campaigns must use the configured Anjali agent."};
  if(workflow==="SMR"&&agentId!=="Conversatio-95f7d6e8-61a2")return {error:"SMR campaigns must use the configured Kajal agent."};
  if(workflow==="PSF"){
   const {data:profile,error:profileError}=await supabase.from("campaign_voice_type_profiles").select("agent_id,connection_id,caller_number,active").eq("dealership_id",dealershipId).eq("campaign_type","PSF").maybeSingle();
   if(profileError||!profile?.active||profile.agent_id!==agentId||profile.connection_id!==connectionId||profile.caller_number!==callerNumber)return {error:"The selected agent and telephony connection do not match the dealership's approved PSF profile."};
  }
  // IT has explicitly selected a committed release. Saving an unlaunched
  // campaign version is a local configuration edit, not a provider approval.
  // A version-only change for the established Kajal workflow must not depend
  // on authoring API permissions or require a new hard-coded release number.
  // The exact version is pinned by the RPC and sent at launch; live-call,
  // cohort, DNC, schedule and authorization guards remain independent.
  const selfServiceKajalVersion=workflow==="SMR"
   &&agentId==="Conversatio-95f7d6e8-61a2"&&version>=109
   &&configured.agent_label===agentId
   &&configured.telephony_label===connectionId
   &&configured.outgoing_number_label===callerNumber;
  if(!(workflow==="PSF"&&manualVersionAcknowledged)&&!selfServiceKajalVersion){
  try{
   const {requireProviderConfig}=await import("@/lib/sarvam/outbound-provider");
   const {key,base,org,workspace}=requireProviderConfig();
   const url=base+"/api/app-authoring/v1/orgs/"+org+"/workspaces/"+workspace+"/apps/"+encodeURIComponent(agentId)+"?app_version="+version;
   const headers={"X-API-Key":key,Accept:"application/json"};
   // Record only status and response shape, never credentials, provider bodies or customer data.
   const fetchVersion=async(target:string,label:"exact"|"versions")=>{
    const response=await fetch(target,{headers,cache:"no-store",signal:AbortSignal.timeout(12000)});
    if(!response.ok){console.warn("Sarvam committed-version lookup rejected",{endpoint:label,httpStatus:response.status});return null;}
    const body:unknown=await response.json();
    const shape=body&&typeof body==="object"&&!Array.isArray(body)?Object.keys(body as Record<string,unknown>).filter(k=>["config","data","app_id","app_version","status","versions","items","result"].includes(k)):[];
    console.info("Sarvam committed-version lookup response",{endpoint:label,httpStatus:response.status,shape});
    return body;
   };
   const asObject=(value:unknown):Record<string,unknown>|null=>value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:null;
   const isCommitted=(value:unknown)=>typeof value==="string"&&["committed","published","deployed"].includes(value.toLowerCase());
   // Sarvam may wrap a version in config/data or return a versions collection.
   // Never approve the mutable draft, an unrelated agent, or an unversioned record.
   const matches=(value:unknown,parentAgentId?:string):boolean=>{
    const obj=asObject(value);
    if(!obj)return false;
    const id=obj.app_id??obj.agent_id??parentAgentId;
    const v=Number(obj.app_version??obj.version);
    if(id===agentId&&v===version&&isCommitted(obj.status??obj.version_status))return true;
    for(const key of ["config","data","agent","app","result"]){
     const nested=asObject(obj[key]);
     if(nested&&matches(nested,typeof id==="string"?id:parentAgentId))return true;
    }
    for(const key of ["versions","items"]){
     if(Array.isArray(obj[key])&&(obj[key] as unknown[]).some(item=>matches(item,typeof id==="string"?id:parentAgentId)))return true;
    }
    return false;
   };
   const exact=await fetchVersion(url,"exact");
   const versions=matches(exact)?null:await fetchVersion(base+"/api/app-authoring/v1/orgs/"+org+"/workspaces/"+workspace+"/apps/"+encodeURIComponent(agentId)+"/versions","versions");
   if(!matches(exact)&&!matches(versions,agentId)){
    // Probe a documented read-only workspace endpoint to distinguish credentials
    // from an unavailable agent route. Never log credentials or provider bodies.
    try{
     const probe=await fetch(base+"/api/app-authoring/v1/orgs/"+org+"/workspaces/"+workspace+"/deployments?limit=1",{
      headers,cache:"no-store",signal:AbortSignal.timeout(12000)
     });
     console.warn("Sarvam workspace credential probe",{endpoint:"deployments",httpStatus:probe.status});
     // The workspace can be reachable while the selected agent belongs to a different workspace.
     // Inspect the supported workspace agent directory without trusting it as committed-version proof.
     try{
      const directory=await fetch(base+"/api/app-authoring/v1/orgs/"+org+"/workspaces/"+workspace+"/apps?limit=100&offset=0",{
       headers,cache:"no-store",signal:AbortSignal.timeout(12000)
      });
      let selectedAgentFound=false;
      if(directory.ok){
       const raw:unknown=await directory.json();
       const object=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw as Record<string,unknown>:{};
       const data=object.data&&typeof object.data==="object"&&!Array.isArray(object.data)?object.data as Record<string,unknown>:object;
       const items=Array.isArray(data.items)?data.items:Array.isArray(data.apps)?data.apps:Array.isArray(data.agents)?data.agents:[];
       selectedAgentFound=items.some((item:unknown)=>item!==null&&typeof item==="object"&&!Array.isArray(item)&&(item as Record<string,unknown>).app_id===agentId);
      }
      console.warn("Sarvam workspace agent directory diagnostic",{httpStatus:directory.status,selectedAgentFound,firstPageOnly:true});
     }catch(error){
      console.warn("Sarvam workspace agent directory diagnostic unavailable",{reason:error instanceof Error?error.name:"unknown"});
     }
    }catch(error){
     console.warn("Sarvam workspace credential probe unavailable",{
      reason:error instanceof Error?error.name:"unknown"
     });
    }
    return {error:"Sarvam could not confirm this exact committed agent version for the changed agent or telephony settings. Keep the configured agent and connection to edit only the Kajal version; no settings changed."};
   }
  }catch{return {error:"Sarvam version verification is unavailable. No settings changed."};}
  }
  const next={agentId,version:String(version),connectionId,callerNumber};
  const {error}=await supabase.rpc("frontvox_save_campaign_voice",{p_campaign:id,p_dealership:dealershipId,p_agent:agentId,p_version:version,p_connection:connectionId,p_caller:callerNumber,p_expected:expected});
  if(error)return {error:"Voice settings could not be saved. Refresh the campaign, check its launch state and verify the database migration."};
  revalidatePath("/campaigns");revalidatePath("/campaigns/"+id+"/outbound");return {voice:next};
 }catch{return {error:"Unable to save campaign voice configuration."};}
}

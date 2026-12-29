import {NextResponse} from "next/server";
import {requireItSuperUser} from "@/lib/it-access";
import {sarvamGet,sarvamPath} from "@/lib/sarvam/outbound-provider";
export const runtime="nodejs";

/**
 * A provider error is not proof of non-creation. In particular HTTP 429 may
 * arrive after a request has been accepted. Never reset the launch reservation
 * on the strength of an HTTP status, missing ID, or a browser confirmation.
 */
export async function POST(request:Request){
 try{
  const {supabase}=await requireItSuperUser();
  const body=await request.json();
  const campaignId=String(body.campaignId??"");
  if(!/^[\da-f-]{36}$/i.test(campaignId))return NextResponse.json({error:"Invalid campaign ID"},{status:400});
  const {data:campaign,error:campaignError}=await supabase.from("campaigns").select("id,dealership_id,name").eq("id",campaignId).maybeSingle();
  if(campaignError||!campaign)return NextResponse.json({error:"Campaign not found"},{status:404});
  const {data:launch,error}=await supabase.from("voice_campaign_launches").select("state,sarvam_campaign_id,sarvam_cohort_id,failure_stage,failure_http_status,failure_message,updated_at").eq("campaign_id",campaignId).eq("dealership_id",campaign.dealership_id).maybeSingle();
  if(error||!launch)return NextResponse.json({error:"Launch reservation unavailable"},{status:409});
  if(launch.state!=="needs_reconciliation")return NextResponse.json({error:"Campaign is not awaiting launch reconciliation"},{status:409});
  if(body.action==="reset"){
   if(body.confirm!=="RESET "+campaign.name)return NextResponse.json({error:"Confirm the exact campaign name before resetting."},{status:400});
   if(launch.failure_stage!=="input_snapshot"||launch.sarvam_campaign_id||launch.sarvam_cohort_id)return NextResponse.json({error:"Provider submission may have occurred. Manual Sarvam reconciliation is required; automatic reset is blocked."},{status:409});
   const {data:reset,error:resetError}=await supabase.rpc("frontvox_reset_preprovider_launch",{p_campaign:campaignId,p_dealer:campaign.dealership_id,p_expected_updated_at:launch.updated_at});
   if(resetError||!reset)return NextResponse.json({error:"Atomic reset could not be verified. Do not restart until the recovery migration is applied and the launch is rechecked."},{status:409});
   return NextResponse.json({ok:true,reset:true,message:"The pre-provider reservation was safely reset. Review the campaign and confirm Start again; no calls were initiated."});
  }
  // A provider listing can positively identify a matching campaign, but an
  // empty or paginated listing cannot establish non-creation. Fail closed.
  let providerMatch:{id:string,status:string}|null=null;
  let providerLookup:"verified_match"|"no_match_unverified"|"unavailable"="unavailable";
  if(launch.failure_stage!=="input_snapshot"){
   try{
    const found:Record<string,unknown>[]=[];
    let offset=0,complete=false;
    for(let page=0;page<100;page++){
     const result=await sarvamGet(sarvamPath("campaigns")+"?limit=100&offset="+offset);
     const entries=Array.isArray(result.campaigns)?result.campaigns:Array.isArray(result.items)?result.items:Array.isArray(result.data)?result.data:null;
     if(!entries)throw Error("Unrecognized provider campaign list");
     for(const entry of entries)if(entry&&typeof entry==="object"&&entry.name===campaign.name)found.push(entry as Record<string,unknown>);
     const pagination=result.pagination as {more?:boolean;next_offset?:number;total?:number}|undefined;
     const next=pagination?.next_offset;
     if(pagination?.more===false||typeof pagination?.total==="number"&&offset+entries.length>=pagination.total){complete=true;break;}
     if(entries.length===0){complete=true;break;}
     if(typeof next!=="number"||next<=offset)throw Error("Provider pagination could not be verified");
     offset=next;
    }
    if(!complete)throw Error("Provider campaign listing incomplete");
    if(found.length===1){
     const candidate=found[0];const id=typeof candidate.campaign_id==="string"?candidate.campaign_id:typeof candidate.id==="string"?candidate.id:null;
     if(id){providerMatch={id,status:String(candidate.status??"unknown")};providerLookup="verified_match";}
    }else if(found.length===0)providerLookup="no_match_unverified";

   }catch{providerLookup="unavailable";}
  }
  const remotePossiblyCreated=launch.failure_stage!=="input_snapshot";
  const savedProviderId=Boolean(launch.sarvam_campaign_id||launch.sarvam_cohort_id);
  const mustVerify=remotePossiblyCreated||savedProviderId;
  // The provider can accept a campaign even if its HTTP response is lost.
  // A 429 response and absent local provider IDs are never sufficient evidence
  // that no chargeable campaign was created.
  return NextResponse.json({
   ok:true,recoverable:false,providerVerificationRequired:mustVerify,
   providerLookup,providerMatch,
   stage:launch.failure_stage,status:launch.failure_http_status,
   safeToAutomaticallyRestart:!mustVerify,
   message:providerMatch
    ?"A matching campaign exists in Sarvam. Do not restart: verify and restore its provider linkage before any new launch."
    :mustVerify
    ?"The provider may have accepted this launch. Verify the campaign and cohort in Sarvam before resetting its reservation. A missing saved provider ID or HTTP 429 does not prove non-creation."
    :"This failed before a provider campaign was submitted. Recovery requires an atomic database reservation reset and a new launch confirmation.",
   campaignId:launch.sarvam_campaign_id,cohortId:launch.sarvam_cohort_id
  });
 }catch{return NextResponse.json({error:"Launch recovery requires IT authorization"},{status:403});}
}

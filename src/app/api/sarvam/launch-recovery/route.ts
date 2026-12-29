import {NextResponse} from "next/server";
import {requireItSuperUser} from "@/lib/it-access";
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
  const {data:launch,error}=await supabase.from("voice_campaign_launches").select("state,sarvam_campaign_id,sarvam_cohort_id,failure_stage,failure_http_status,failure_message").eq("campaign_id",campaignId).eq("dealership_id",campaign.dealership_id).maybeSingle();
  if(error||!launch)return NextResponse.json({error:"Launch reservation unavailable"},{status:409});
  if(launch.state!=="needs_reconciliation")return NextResponse.json({error:"Campaign is not awaiting launch reconciliation"},{status:409});
  const remotePossiblyCreated=launch.failure_stage!=="input_snapshot";
  const savedProviderId=Boolean(launch.sarvam_campaign_id||launch.sarvam_cohort_id);
  const mustVerify=remotePossiblyCreated||savedProviderId;
  // The provider can accept a campaign even if its HTTP response is lost.
  // A 429 response and absent local provider IDs are never sufficient evidence
  // that no chargeable campaign was created.
  return NextResponse.json({
   ok:true,recoverable:false,providerVerificationRequired:mustVerify,
   stage:launch.failure_stage,status:launch.failure_http_status,
   safeToAutomaticallyRestart:false,
   message:mustVerify
    ?"The provider may have accepted this launch. Verify the campaign and cohort in Sarvam before resetting its reservation. A missing saved provider ID or HTTP 429 does not prove non-creation."
    :"This failed before a provider campaign was submitted. Recovery requires an atomic database reservation reset and a new launch confirmation.",
   campaignId:launch.sarvam_campaign_id,cohortId:launch.sarvam_cohort_id
  });
 }catch{return NextResponse.json({error:"Launch recovery requires IT authorization"},{status:403});}
}

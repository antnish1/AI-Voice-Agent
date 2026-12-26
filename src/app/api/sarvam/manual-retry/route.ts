import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {requireItSuperUser} from "@/lib/it-access";
import {normalizePhone} from "@/lib/sarvam/recipient-validation";
import {manualRetryEligibility,nextPermittedRetryStart,validateManualRetryPolicy} from "@/lib/sarvam/manual-retry";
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
   db.from("voice_campaign_input_snapshots").select("payload").eq("campaign_id",campaignId).eq("dealership_id",campaign.dealership_id).maybeSingle()
  ]);
  if(cfgError||launchError||snapshotError||!cfg||!launch?.sarvam_campaign_id||!snapshot)
   return NextResponse.json({error:"Verified original campaign inputs are unavailable."},{status:409});
  if(!["completed","ended","cancelled","canceled"].includes(String(launch.provider_status).toLowerCase()))
   return NextResponse.json({error:"Wait until the original Sarvam campaign has ended to avoid overlapping native retries."},{status:409});
  const config=cfg.configuration as {schedule?:{from?:string;to?:string;days?:string[]}};
  const schedule=config.schedule;
  if(!schedule?.from||!schedule?.to||!schedule?.days)return NextResponse.json({error:"Approved calling hours are missing."},{status:409});
  const start=nextPermittedRetryStart(new Date(Date.now()+5*60000),{timezone:"Asia/Kolkata",from:schedule.from,to:schedule.to,days:schedule.days.map(d=>DAYS[d]??d)});
  const members=new Set(((snapshot.payload??[]) as {user_phone_number?:string}[]).map(u=>normalizePhone(u.user_phone_number??"")));
  const {data:linkedRetries,error:linkedError}=await db.from("voice_campaign_manual_retry_requests")
   .select("provider_campaign_id").eq("campaign_id",campaignId).eq("dealership_id",campaign.dealership_id).not("provider_campaign_id","is",null);
  if(linkedError)return NextResponse.json({error:"Unable to verify linked retry outcomes."},{status:503});
  const providerIds=[...new Set([launch.sarvam_campaign_id,...(linkedRetries??[]).map(r=>r.provider_campaign_id).filter((v):v is string=>typeof v==="string"&&v.length>0)])];
  const rejected:{phone:string;reason:string}[]=[],accepted:{phone:string;id:string}[]=[];
  for(const phone of phones){
   if(!members.has(phone)){rejected.push({phone,reason:"Not in verified original cohort."});continue;}
   const [{data:records,error:callError},{data:suppressions,error:suppressError},{data:customer,error:customerError}]=await Promise.all([
    db.from("voice_call_records").select("id,status,human_status,output_variables,transcript,duration_seconds,started_at,attempted_at").eq("dealership_id",campaign.dealership_id).in("sarvam_campaign_id",providerIds).eq("dialed_number",phone).order("attempted_at",{ascending:false}).limit(100),
    db.from("crm_contact_suppressions").select("id").eq("dealership_id",campaign.dealership_id).eq("mobile",phone).limit(1),
    db.from("customers").select("do_not_call,consent_status").eq("dealership_id",campaign.dealership_id).eq("mobile",phone).limit(1)
   ]);
   if(callError||suppressError||customerError){rejected.push({phone,reason:"Could not verify current safety checks."});continue;}
   const history=records??[];
   const hasConversation=history.some(item=>{
    const output=(item.output_variables??{}) as Record<string,unknown>;
    return item.human_status==="human"||item.human_status==="voicemail"||
     Boolean(item.transcript)||Boolean(output.call_summary)||Boolean(output.booking_reference)||
     Boolean(output.appointment_id)||Boolean(output.booking_confirmed)||Boolean(output.callback_requested)||
     Boolean(output.feedback_completed);
   });
   if(hasConversation){rejected.push({phone,reason:"A previous attempt has a conversation, voicemail, booking or callback."});continue;}
   const call=records?.[0],c=customer?.[0],out=(call?.output_variables??{}) as Record<string,unknown>;
   const optedOut=!!suppressions?.length||!!c?.do_not_call||["declined","denied","revoked","withdrawn","opted_out"].includes(String(c?.consent_status??"").toLowerCase());
   const eligible=manualRetryEligibility({phone,status:String(call?.status??""),humanStatus:call?.human_status as "human"|"voicemail"|"unknown",optedOut,appointment:Boolean(out.booking_reference||out.appointment_id||out.booking_confirmed),completedFeedback:Boolean(out.feedback_completed),callbackPending:Boolean(out.callback_requested),noConversationEvidence:!call?.transcript&&!out.call_summary&&(!call?.duration_seconds||call.duration_seconds<=0)});
   if(!call||!eligible.eligible){rejected.push({phone,reason:eligible.reason||"No verified final call."});continue;}
   const {data:reservation,error:reserveError}=await db.from("voice_campaign_manual_retry_requests").insert({campaign_id:campaignId,dealership_id:campaign.dealership_id,recipient_phone:phone,source_call_id:call.id,requested_by:user.id,attempts:policy.attempts,interval_minutes:policy.intervalMinutes,scheduled_start:start.toISOString()}).select("id").single();
   if(reserveError||!reservation){rejected.push({phone,reason:"An open retry already exists or reservation failed."});continue;}
   await db.from("voice_campaign_manual_retry_events").insert({retry_request_id:reservation.id,event_type:"queued",actor_id:user.id,detail:{attempts:policy.attempts,interval_minutes:policy.intervalMinutes,scheduled_start:start.toISOString(),source_call_id:call.id}});
   accepted.push({phone,id:reservation.id});
  }
  return NextResponse.json({ok:true,queued:accepted.length,rejected,scheduledStart:start.toISOString(),message:"Requests reserved for dispatch. No Sarvam calls have been initiated."});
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
  const {data,error}=await db.from("voice_campaign_manual_retry_requests")
   .select("id,recipient_phone,state,provider_status,scheduled_start,attempts,interval_minutes,created_at,provider_campaign_id")
   .eq("campaign_id",campaignId).order("created_at",{ascending:false}).limit(250);
  if(error)return NextResponse.json({error:"Retry history unavailable"},{status:503});
  return NextResponse.json({requests:data??[]},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Unauthorized"},{status:403});}
}

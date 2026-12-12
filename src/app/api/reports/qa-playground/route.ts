import {NextResponse} from "next/server";
import {requireItSuperUser} from "@/lib/it-access";
import {requireProviderConfig,sarvamGet} from "@/lib/sarvam/outbound-provider";
import {recoverTranscript} from "@/lib/sarvam/transcript-provider";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const agent="Conversatio-95f7d6e8-61a2";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const val=(v:unknown)=>typeof v==="string"?v:"";
type Attempt={interaction_id?:string;app_id?:string;is_debug_call?:number;campaign_id?:string;
 start_datetime?:string;attempted_at?:string;duration_in_seconds?:number;num_messages?:number;
 connectivity_status?:string;channel_type?:string};
async function qaAttempts(){
 const {org,workspace}=requireProviderConfig();
 const end=new Date(),start=new Date(end.getTime()-2*86400000);
 const params=new URLSearchParams({start_datetime:start.toISOString(),end_datetime:end.toISOString(),
  limit:"100",offset:"0"});
 const result=await sarvamGet("/api/analytics/v1/"+org+"/"+workspace+"/"+encodeURIComponent(agent)+"/attempts?"+params);
 if(!Array.isArray(result.items))throw Error("Provider attempts unavailable");
 return (result.items as Attempt[]).filter(x=>x.is_debug_call===1&&
  (!x.campaign_id||x.campaign_id==="NO_CAMPAIGN_ID")&&x.channel_type==="v2v"&&
  typeof x.interaction_id==="string"&&/^\d{8}\/[A-Za-z0-9._:-]{1,180}$/.test(x.interaction_id))
  .sort((a,b)=>Date.parse(val(b.attempted_at)||val(b.start_datetime))-
               Date.parse(val(a.attempted_at)||val(a.start_datetime))).slice(0,30);
}
export async function GET(req:Request){
 try{await requireItSuperUser();}catch{return json({error:"Not authorized"},403);}
 try{
  const identifier=new URL(req.url).searchParams.get("interaction")??"";
  if(identifier&&!/^\d{8}\/[A-Za-z0-9._:-]{1,180}$/.test(identifier))
   return json({error:"Invalid interaction identifier"},400);
  const rows=await qaAttempts();
  if(identifier){
   if(!rows.some(a=>a.interaction_id===identifier))
    return json({error:"Recent QA interaction unavailable"},404);
   const transcript=await recoverTranscript(agent,identifier,null);
   return json({interaction_id:identifier,transcript,trace_available:false,
    note:"Provider tool traces remain in Sarvam; this read-only view does not modify CRM records."});
  }
  return json({agent_id:agent,period:"Last 48 hours",items:rows.map(a=>({
   interaction_id:a.interaction_id,
   started_at:a.attempted_at??a.start_datetime??null,
   duration_seconds:a.duration_in_seconds??null,
   num_messages:a.num_messages??null,connectivity_status:a.connectivity_status??"unknown"
  })),note:"Standalone QA playground calls are read directly from Sarvam, not inserted into production campaign call logs."});
 }catch{return json({error:"Recent Sarvam QA calls could not be retrieved"},502);}
}

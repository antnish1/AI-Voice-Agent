import type {SupabaseClient} from "@supabase/supabase-js";
import {sarvamGet,sarvamPath} from "./outbound-provider";
const statuses=new Set(["active","scheduled","in_progress","paused","completed","ended","cancelled","canceled"]);
export async function syncCampaignStatuses(db:SupabaseClient,deadline=Date.now()+18000){
 const {data,error}=await db.from("voice_campaign_launches").select("campaign_id,dealership_id,sarvam_campaign_id,provider_status,state").not("sarvam_campaign_id","is",null).order("campaign_id").limit(1001);
 if(error)throw Error("Campaign lookup unavailable");
 const links=(data??[]).filter(l=>l.state!=="needs_reconciliation"&&!["cancelled","canceled","ended","completed"].includes(l.provider_status??""));
 let saved=0,failed=0;
 const remote=new Map<string,string>();
 try{
  for(let offset=0;offset<1000&&Date.now()<deadline;offset+=50){
   const result=await sarvamGet(sarvamPath("campaigns","?limit=50&offset="+offset));
   if(!Array.isArray(result.items))throw Error("Invalid campaign list");
   for(const item of result.items){if(item&&typeof item.campaign_id==="string"&&statuses.has(item.status))remote.set(item.campaign_id,item.status);}
   if(result.items.length<50||links.every(l=>remote.has(l.sarvam_campaign_id)))break;
  }
 }catch{ return {saved,failed:links.length,incomplete:data?.length===1001?1:0}; }
 for(const link of links){
  const status=remote.get(link.sarvam_campaign_id);
  if(!status){failed++;continue;}
  if(status===link.provider_status)continue;
  const query=db.from("voice_campaign_launches").update({provider_status:status}).eq("campaign_id",link.campaign_id).eq("dealership_id",link.dealership_id).eq("sarvam_campaign_id",link.sarvam_campaign_id).eq("state",link.state);
  const {error}=await (link.provider_status===null?query.is("provider_status",null):query.eq("provider_status",link.provider_status));
  if(error)failed++;else saved++;
 }
 return {saved,failed,incomplete:data?.length===1001?1:0};
}

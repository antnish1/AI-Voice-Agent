import "server-only";
import {hasTerminalCallOutcome} from "@/lib/call-reporting";
import {normalizePhone} from "@/lib/sarvam/recipient-validation";
import {agentSnapshot} from "@/lib/sarvam/voice-discovery-snapshot";
import {campaignDisplayStatus,campaignTransitionTimes} from "@/lib/campaign-display-status";
import {requireMembership,canCreateCampaign} from "@/lib/auth";
import {isItSuperUser} from "@/lib/it-access";

type Filters={create?:string;dealership?:string;q?:string;status?:string;type?:string;from?:string;to?:string;view?:string};
type Campaign={historical_read_only:boolean;dealership_id:string;id:string;name:string;status:string;created_at:string;approved_at:string|null};


import type {CampaignRow} from "./campaign-list";
export async function loadPageData({searchParams}:{searchParams:Promise<Filters>}){
 const {supabase,membership,user,memberships}=await requireMembership();if(!membership)return null;
 const itUser=isItSuperUser(user.id,user.email??"",memberships.some(m=>m.role==="super_admin")?"super_admin":"");
 const params=await searchParams;
 const dealerOptions:{id:string;name:string}[]=[];
 const dealerOptionsPromise=(async()=>{if(itUser){for(let offset=0;;offset+=500){const {data,error}=await supabase.from("dealerships").select("id,name").order("id").range(offset,offset+499);if(error)throw Error("Could not load dealerships.");dealerOptions.push(...(data??[]));if((data??[]).length<500)break;}dealerOptions.sort((a,b)=>a.name.localeCompare(b.name));} })();
 const dealerNames=new Map<string,string>();
 const dealershipName=membership.dealerships?.name??"Assigned dealership";
 const nameFor=(id:string)=>itUser?(dealerNames.get(id)??"Dealership unavailable"):dealershipName;
 const scope=itUser?undefined:membership.dealership_id;
 const campaigns:Campaign[]=[];
 const launches:{campaign_id:string;provider_status:string|null;state:string;sarvam_campaign_id:string|null}[]=[];
 type Setup={campaign_type?:"SMR"|"PSF";agent_label?:string;agent_version_label?:string;schedule?:{start_mode?:string;start?:string;end?:string;from?:string;to?:string}};
 const configs=new Map<string,Setup>(),batches=new Map<string,number>(),remoteIds=new Map<string,string>(),fallbackAgents=new Map<string,string>();
 const attempts=new Map<string,Set<string>>();
 await Promise.all([(async()=>{ for(let offset=0;;offset+=500){
  let query=supabase.from("campaigns").select("id,name,status,created_at,approved_at,dealership_id,historical_read_only");
  if(scope)query=query.eq("dealership_id",scope);
  const {data,error}=await query.order("created_at",{ascending:false}).order("id").range(offset,offset+499);
  if(error)throw Error("Could not read campaigns.");
  campaigns.push(...(data??[]) as Campaign[]);if((data??[]).length<500)break;
 }})(),(async()=>{ for(let offset=0;;offset+=500){
  let query=supabase.from("voice_campaign_launches").select("campaign_id,provider_status,state,sarvam_campaign_id");
  if(scope)query=query.eq("dealership_id",scope);
  const {data,error}=await query.order("campaign_id").range(offset,offset+499);
  if(error)throw Error("Could not load campaign lifecycle status.");
  launches.push(...(data??[]));if((data??[]).length<500)break;
 }})()]);
 await dealerOptionsPromise;
 for(const dealer of dealerOptions)dealerNames.set(dealer.id,dealer.name);
 const ownerByCampaign=new Map(campaigns.map(c=>[c.id,c.dealership_id]));
 await Promise.all([(async()=>{ for(let offset=0;;offset+=500){
  let q=supabase.from("campaign_draft_configs").select("campaign_id,dealership_id,configuration");if(scope)q=q.eq("dealership_id",scope);
  const {data,error}=await q.order("campaign_id").range(offset,offset+499);if(error)throw Error("Could not load campaign schedules.");
  for(const x of data??[])if(ownerByCampaign.get(x.campaign_id)===x.dealership_id)configs.set(x.campaign_id,x.configuration as Setup);
  if((data??[]).length<500)break;
 }})(),(async()=>{ for(let offset=0;;offset+=500){
  let q=supabase.from("campaign_recipient_batches").select("campaign_id,dealership_id,eligible_records");if(scope)q=q.eq("dealership_id",scope);
  const {data,error}=await q.order("campaign_id").range(offset,offset+499);if(error)throw Error("Could not load campaign recipient counts.");
  for(const x of data??[])if(ownerByCampaign.get(x.campaign_id)===x.dealership_id)batches.set(x.campaign_id,x.eligible_records);
  if((data??[]).length<500)break;
 }})(),(async()=>{ for(let offset=0;;offset+=500){
  let q=supabase.from("voice_campaign_links").select("campaign_id,dealership_id,sarvam_campaign_id,agent_id");if(scope)q=q.eq("dealership_id",scope);
  const {data,error}=await q.order("id").range(offset,offset+499);if(error)throw Error("Could not load campaign references.");
  for(const x of data??[])if(ownerByCampaign.get(x.campaign_id)===x.dealership_id){remoteIds.set(x.dealership_id+":"+x.sarvam_campaign_id,x.campaign_id);fallbackAgents.set(x.campaign_id,x.agent_id);}
  if((data??[]).length<500)break;
 }})()]);
 // Prefer the active launch reference, matching the progress page; retain links for historical campaigns.
 for(const launch of launches){const dealer=ownerByCampaign.get(launch.campaign_id);if(!dealer||!launch.sarvam_campaign_id)continue;for(const [key,campaignId] of remoteIds)if(campaignId===launch.campaign_id)remoteIds.delete(key);remoteIds.set(dealer+":"+launch.sarvam_campaign_id,launch.campaign_id);}
 const providerIds=[...new Set([...remoteIds.keys()].map(k=>k.slice(k.indexOf(":")+1)))];
 // Fetch recorded outcomes for linked campaigns, in bounded batches; never serialize phone numbers to the browser.
 for(let index=0;index<providerIds.length;index+=100){
  const ids=providerIds.slice(index,index+100);
  for(let offset=0;;offset+=500){
   let q=supabase.from("voice_call_records").select("dealership_id,sarvam_campaign_id,dialed_number,status,ended_at").in("sarvam_campaign_id",ids);if(scope)q=q.eq("dealership_id",scope);
   const {data,error}=await q.order("id").range(offset,offset+499);if(error)throw Error("Could not load recorded campaign progress.");
   for(const x of data??[]){const id=remoteIds.get(x.dealership_id+":"+x.sarvam_campaign_id);if(!id||!x.dialed_number||!hasTerminalCallOutcome(x))continue;const phone=normalizePhone(x.dialed_number);if(!phone)continue;const set=attempts.get(id)??new Set<string>();set.add(phone);attempts.set(id,set);}
   if((data??[]).length<500)break;
  }
 }
 const launchByCampaign=new Map(launches.map(l=>[l.campaign_id,l]));
 const now=Date.now();
 const rows:CampaignRow[]=campaigns.map(c=>{const launch=launchByCampaign.get(c.id),config=configs.get(c.id),agentId=config?.agent_label??fallbackAgents.get(c.id);return {id:c.id,name:c.name,dealershipId:c.dealership_id,dealership:nameFor(c.dealership_id),historical:c.historical_read_only,created:c.created_at,approved:c.approved_at,status:campaignDisplayStatus(c.status,launch?.provider_status,{schedule:config?.schedule,launched:!!launch?.sarvam_campaign_id&&["cohort_submitted","cohort_completed"].includes(launch.state),launchState:launch?.state,historical:c.historical_read_only,now}),needsReview:campaignDisplayStatus(c.status,launch?.provider_status,{schedule:config?.schedule,launched:!!launch?.sarvam_campaign_id&&["cohort_submitted","cohort_completed"].includes(launch.state),launchState:launch?.state,historical:c.historical_read_only,now})==="Needs Review",count:batches.get(c.id)??null,recorded:attempts.get(c.id)?.size??0,campaignType:config?.campaign_type==="PSF"?"PSF":"SMR",agent:agentSnapshot.find(a=>a.id===agentId)?.name??agentId??"",version:config?.agent_version_label??"",schedule:config?.schedule??null};});
 return {rows:rows,dealerOptions:dealerOptions,itUser:itUser,permitted:canCreateCampaign(membership.role),initialDealershipId:membership.dealership_id,initial:params,transitionTimes:campaigns.flatMap(c=>{const launch=launchByCampaign.get(c.id);return campaignTransitionTimes({schedule:configs.get(c.id)?.schedule,launched:!!launch?.sarvam_campaign_id&&["cohort_submitted","cohort_completed"].includes(launch.state),launchState:launch?.state,historical:c.historical_read_only,now});})};
}

import "server-only";
import {sarvamGet,sarvamPath} from "./outbound-provider";
type Row=Record<string,unknown>;
const str=(v:unknown)=>typeof v==="string"||typeof v==="number"?String(v):"";
const obj=(v:unknown):Row=>v&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
export function positiveVersion(value:unknown){const s=str(value).trim();return /^[1-9][0-9]{0,8}$/.test(s)?s:"";}
export function reportAgentVersionKey(row:Row){return JSON.stringify([str(row.dealership_id),str(row.sarvam_campaign_id),str(row.agent_id),str(row.id)]);}
const groupKey=(row:Row)=>JSON.stringify([str(row.dealership_id),str(row.sarvam_campaign_id),str(row.agent_id)]);
// The page supplies only tenant-scoped, RLS-authorized call records, links and launch snapshots.
// Historical provider reads are GET-only and verify both campaign and agent identity.
export async function resolveReportAgentVersions(calls:Row[],links:Row[],launches:Row[],configs:Row[],allowRemote=true,retryLinks:Row[]=[]){
 const retryMap=new Map(retryLinks.map(r=>[JSON.stringify([str(r.dealership_id),str(r.sarvam_campaign_id),str(r.retry_agent_id)]),positiveVersion(r.retry_agent_version)]));
 const resolved=new Map<string,string>(),missing=new Map<string,Row[]>();
 const linkMap=new Map(links.map(l=>[str(l.sarvam_campaign_id),str(l.campaign_id)]));
 const launchMap=new Map(launches.map(l=>[str(l.campaign_id),l]));
 const configMap=new Map(configs.map(c=>[str(c.campaign_id),obj(c.configuration)]));
 for(const call of calls){
  const vars=obj(call.output_variables),external=str(call.sarvam_campaign_id),agent=str(call.agent_id),id=linkMap.get(external)??"";
  const launch=launchMap.get(id),config=configMap.get(id);
  const explicit=positiveVersion(vars.agent_version)||positiveVersion(vars.app_version);
  const committed=launch&&str(launch.sarvam_campaign_id)===external&&config&&str(config.agent_label)===agent?positiveVersion(config.agent_version_label):"";
  const pinned=retryMap.get(groupKey(call));
  const version=pinned||explicit||committed;
  if(version){resolved.set(reportAgentVersionKey(call),version);continue;}
  if(!external||!agent||!/^[A-Za-z0-9_-]{1,200}$/.test(external))continue;
  const k=groupKey(call),group=missing.get(k)??[];group.push(call);missing.set(k,group);
 }
 // One request per unresolved campaign/agent, bounded to avoid slow/unbounded report loads.
 // If a provider request fails, keep those versions unknown rather than inventing a value.
 if(!allowRemote)return resolved;
 const groups=Array.from(missing.values()).slice(0,12);
 for(let i=0;i<groups.length;i+=6)await Promise.all(groups.slice(i,i+6).map(async group=>{
  const first=group[0],external=str(first.sarvam_campaign_id),agent=str(first.agent_id);
  try{
   const remote=await sarvamGet(sarvamPath("campaigns","/"+encodeURIComponent(external))),config=obj(remote.app_config);
   if(str(remote.campaign_id||remote.id)!==external||str(remote.app_id||config.app_id)!==agent||str(remote.app_type||config.app_type)!=="agent")return;
   const top=positiveVersion(remote.app_version),nested=positiveVersion(config.app_version);
   if(top&&nested&&top!==nested)return;
   const version=top||nested;if(!version)return;
   for(const call of group)resolved.set(reportAgentVersionKey(call),version);
  }catch{/* Provider unavailable; leave version unknown. */}
 }));
 return resolved;
}

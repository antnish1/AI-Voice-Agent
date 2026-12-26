import "server-only";
import {requireProviderConfig} from "./outbound-provider";
type Row=Record<string,unknown>;
const obj=(value:unknown):Row|null=>value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Row:null;
export type KajalContractCheck="compatible"|"changed"|"unavailable";

// An exact agent/version response can verify variable names even when the
// authoring API labels that immutable version "draft". This is NOT publication
// verification; scheduling still submits the exact selected version to Sarvam.
export function compareKajalContract(raw:unknown,agent:string,version:number,contract:readonly string[]):KajalContractCheck{
 function walk(value:unknown,depth=0):KajalContractCheck{
  const row=obj(value);if(!row||depth>4)return "unavailable";
  if(row.app_id===agent&&Number(row.app_version)===version){
   const llm=obj(row.llm_config),cfg=obj(llm?.agent_config),vars=obj(cfg?.agent_variables);
   if(vars){
    const names=Object.keys(vars);
    // Compare only stable CRM contract fields. New extra provider variables
    // are not populated automatically; removed/renamed CRM fields require review.
    return contract.every(name=>Object.prototype.hasOwnProperty.call(vars,name))&&names.length>=contract.length?"compatible":"changed";
   }
  }
  for(const key of ["config","data","agent","app","result"]){
   const result=walk(row[key],depth+1);if(result!=="unavailable")return result;
  }
  return "unavailable";
 }
 return walk(raw);
}

export async function checkKajalContract(agent:string,version:number,contract:readonly string[]):Promise<KajalContractCheck>{
 try{
  const {key,base,org,workspace}=requireProviderConfig();
  // Existing read-only authoring route; some scheduling credentials lack access.
  const url=base+"/api/app-authoring/v1/orgs/"+org+"/workspaces/"+workspace+"/apps/"+encodeURIComponent(agent)+"?app_version="+version;
  const response=await fetch(url,{headers:{"X-API-Key":key,Accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(2500)});
  if(!response.ok)return "unavailable";
  return compareKajalContract(await response.json(),agent,version,contract);
 }catch{return "unavailable";}
}

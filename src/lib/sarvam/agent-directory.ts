import "server-only";
import {requireProviderConfig,sarvamGet} from "./outbound-provider";
export type ProviderAgent={id:string;name:string;version:number;status:string;channel:string;deployed:boolean};
function parse(raw:unknown):ProviderAgent{
 if(!raw||typeof raw!=="object")throw Error("Invalid agent");
 const x=raw as Record<string,unknown>;
 if(typeof x.app_id!=="string"||typeof x.app_name!=="string"||typeof x.app_version!=="number"||typeof x.status!=="string"||typeof x.is_deployed!=="boolean")throw Error("Invalid agent fields");
 return {id:x.app_id,name:x.app_name,version:x.app_version,status:x.status,channel:typeof x.channel_type==="string"?x.channel_type:"Unknown",deployed:x.is_deployed};
}
export async function loadProviderAgents():Promise<{agents:ProviderAgent[];live:boolean;message:string}>{
 try{
  const {org,workspace}=requireProviderConfig();
  const root="/api/app-authoring/v1/orgs/"+org+"/workspaces/"+workspace;
  for(const resource of ["apps","agents"]){
   try{
    const agents:ProviderAgent[]=[];
    for(let offset=0;offset<5000;offset+=100){
     const page=await sarvamGet(root+"/"+resource+"?limit=100&offset="+offset);
     if(!Array.isArray(page.items))throw Error("Unexpected list");
     agents.push(...page.items.map(parse));
     const pagination=page.pagination&&typeof page.pagination==="object"?page.pagination as Record<string,unknown>:undefined;
     const total=typeof page.total==="number"?page.total:typeof pagination?.total==="number"?pagination.total:undefined;
     if((total!==undefined&&agents.length>=total)||page.items.length<100){
      if(total!==undefined&&agents.length<total)throw Error("Incomplete list");
      return {agents:Array.from(new Map(agents.map(a=>[a.id,a])).values()),live:true,message:"Live Sarvam workspace"};
     }
    }
   }catch(error){console.warn("Sarvam agent directory request failed",{resource,reason:error instanceof Error?error.name:"Unknown",status:error instanceof Error&&"status" in error?error.status:undefined});}
  }
 }catch{console.warn("Sarvam agent directory configuration unavailable");}
 return {agents:[],live:false,message:"Live Sarvam directory unavailable. Refresh to retry; no stale agent versions are displayed."};
}

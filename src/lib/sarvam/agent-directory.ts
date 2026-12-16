import "server-only";
import {requireProviderConfig} from "./outbound-provider";
export type ProviderAgent={id:string;name:string;version:number;status:string;channel:string;deployed:boolean};
// Read-only emergency inventory verified via the Sarvam workspace connector on 2 Dec 2026.
const verifiedSnapshot:ProviderAgent[]=[{"id":"Kajal---Neh-cbdefe69-fa37","name":"Kajal – Neha Pickup Callback","version":12,"status":"draft","channel":"v2v","deployed":false},{"id":"Conversatio-95f7d6e8-61a2","name":"Kajal","version":65,"status":"draft","channel":"v2v","deployed":false},{"id":"Kajal---Neh-d2a156f6-d548","name":"Kajal – Neha Readiness Test","version":24,"status":"draft","channel":"v2v","deployed":false},{"id":"Kajal-Backu-b3654b77-9e77","name":"Kajal Backup Before CRM Simplification 27 Nov 2026","version":1,"status":"draft","channel":"v2v","deployed":false},{"id":"Kajal-Isola-91d0ebec-bb21","name":"Kajal Isolated Test","version":1,"status":"draft","channel":"v2v","deployed":false},{"id":"Kajal-Minim-13cf3465-0d13","name":"Kajal Minimal Test","version":1,"status":"draft","channel":"v2v","deployed":false},{"id":"INSUREIT-Re-d369ce6e-1bcd","name":"Frontier TATA Motor Renewal Assistant","version":17,"status":"draft","channel":"v2v","deployed":false}];
let lastSuccessful:ProviderAgent[]|undefined;
let lastSuccessfulAt:string|undefined;
async function getDirectoryPage(path:string,signal:AbortSignal):Promise<Record<string,unknown>>{
 const {key,base}=requireProviderConfig();
 const response=await fetch(base+path,{headers:{"X-API-Key":key,Accept:"application/json"},cache:"no-store",signal});
 if(!response.ok)throw Error("HTTP "+response.status);
 const body:unknown=await response.json();
 if(!body||typeof body!=="object")throw Error("Invalid response shape");
 if(Array.isArray(body))return {items:body};
 const obj=body as Record<string,unknown>;
 if(Array.isArray(obj.items))return obj;
 if(Array.isArray(obj.apps))return {...obj,items:obj.apps};
 if(Array.isArray(obj.agents))return {...obj,items:obj.agents};
 if(Array.isArray(obj.data))return {...obj,items:obj.data};
 if(obj.data&&typeof obj.data==="object"&&!Array.isArray(obj.data))return obj.data as Record<string,unknown>;
 throw Error("Unrecognized directory response shape");
}
function parse(raw:unknown):ProviderAgent{
 if(!raw||typeof raw!=="object")throw Error("Invalid agent");
 const x=raw as Record<string,unknown>;
 if(typeof x.app_id!=="string"||typeof x.app_name!=="string"||typeof x.app_version!=="number"||typeof x.status!=="string"||typeof x.is_deployed!=="boolean")throw Error("Invalid agent fields");
 return {id:x.app_id,name:x.app_name,version:x.app_version,status:x.status,channel:typeof x.channel_type==="string"?x.channel_type:"Unknown",deployed:x.is_deployed};
}
type DirectoryResult={agents:ProviderAgent[];live:boolean;message:string};
const DIRECTORY_BUDGET_MS=2500;
const FAILURE_COOLDOWN_MS=15000;
let failedUntil=0;
let pending:Promise<DirectoryResult>|undefined;
function fallback():DirectoryResult{return {agents:lastSuccessful??verifiedSnapshot,live:false,message:"Live Sarvam sync unavailable. Showing last verified inventory ("+(lastSuccessfulAt??"2 Dec 2026")+"). Versions may have changed; retry shortly."};}
export function loadProviderAgents():Promise<DirectoryResult>{
 if(pending)return pending;
 if(Date.now()<failedUntil)return Promise.resolve(fallback());
 pending=fetchDirectory().then(result=>{failedUntil=result.live?0:Date.now()+FAILURE_COOLDOWN_MS;return result;}).finally(()=>{pending=undefined;});
 return pending;
}
async function fetchDirectory():Promise<DirectoryResult>{
 const signal=AbortSignal.timeout(DIRECTORY_BUDGET_MS);
 try{
  const {org,workspace}=requireProviderConfig();
  const root="/api/app-authoring/v1/orgs/"+org+"/workspaces/"+workspace;
  for(const resource of ["apps","agents"]){
   if(signal.aborted)break;
   try{
    const agents:ProviderAgent[]=[];
    for(let offset=0;offset<5000;offset+=100){
     const page=await getDirectoryPage(root+"/"+resource+"?limit=100&offset="+offset,signal);
     if(!Array.isArray(page.items))throw Error("Unexpected list");
     agents.push(...page.items.map(parse));
     const pagination=page.pagination&&typeof page.pagination==="object"?page.pagination as Record<string,unknown>:undefined;
     const total=typeof page.total==="number"?page.total:typeof pagination?.total==="number"?pagination.total:undefined;
     if((total!==undefined&&agents.length>=total)||page.items.length<100){
      if(total!==undefined&&agents.length<total)throw Error("Incomplete list");
      lastSuccessful=Array.from(new Map(agents.map(a=>[a.id,a])).values());
      lastSuccessfulAt=new Date().toISOString();
      return {agents:lastSuccessful,live:true,message:"Live Sarvam workspace"};
     }
    }
   }catch(error){console.warn("Sarvam agent directory request failed",{resource,reason:error instanceof Error&&/^(HTTP \d{3}|Invalid response shape|Unrecognized directory response shape|Unexpected list|Invalid agent fields|Invalid agent|Incomplete list)$/.test(error.message)?error.message:error instanceof Error?error.name:"Unknown"});}
  }
 }catch{console.warn("Sarvam agent directory configuration unavailable");}
 return fallback();
}

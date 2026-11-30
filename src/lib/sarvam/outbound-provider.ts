import "server-only";
import {createHash} from "node:crypto";

export function sha256(text:string|Buffer){return createHash("sha256").update(text).digest("hex");}
export function callingEnabled(type:"test"|"campaign"){return process.env[type==="test"?"ENABLE_TEST_CALLS":"ENABLE_LIVE_CALLS"]==="true";}
export function requireProviderConfig(){
 const key=process.env.SARVAM_API_KEY?.trim(),org=process.env.SARVAM_ORG_ID?.trim(),workspace=process.env.SARVAM_WORKSPACE_ID?.trim();
 if(!key||!org||!workspace||[org,workspace].some(x=>!x||x.length>256||/[\\/\u0000-\u001f]/.test(x)))throw Error("Sarvam Production credentials or workspace IDs are unavailable.");
 return {key,base:"https://apps.sarvam.ai",org:encodeURIComponent(org),workspace:encodeURIComponent(workspace)};
}
export class SarvamRequestError extends Error { constructor(public status:number,public validationFields:string[]=[],public validationReasons:string[]=[]){super("Sarvam request failed (HTTP "+status+")");this.name="SarvamRequestError";} }
export function friendlySarvamFailure(e:unknown){
 if(e instanceof SarvamRequestError){const s=e.status;const reason=s===400||s===422?"Sarvam rejected the submitted settings or customer data.":s===401||s===403?"Sarvam denied access. Ask IT to check the API credentials and permissions.":s===404?"Sarvam could not find the requested resource.":s===409?"Sarvam reported a conflict with an existing operation.":s===429?"Sarvam is temporarily limiting requests.":s>=500?"Sarvam reported a server error.":"Sarvam rejected the request.";return reason+" (HTTP "+s+")."+(e.validationFields.length?" Validation fields: "+e.validationFields.join(", ")+".":"")+(e.validationReasons.length?" Provider validation: "+e.validationReasons.join("; ")+".":"");}
 if(e instanceof Error&&(e.name==="TimeoutError"||e.name==="AbortError"))return "Sarvam did not respond in time.";
 if(e instanceof TypeError)return "The connection to Sarvam was interrupted.";
 return "The operation could not be confirmed.";
}
// Only known schema field names are exposed; never forward raw provider messages or values.
export function safeValidationFields(body:Record<string,unknown>):string[]{
 const permitted=new Set(["body","name","description","app_config","app_type","app_id","app_version","experiment_id","attempts_per_second","connection_configs","connection_id","phone_numbers","weight","retry_config","max_retries","retry_interval_minutes","retry_on","webhook_config","webhook_id","start_timestamp","end_timestamp","allowed_schedule","timezone","allowed_start_time","allowed_end_time","allowed_days","users","app_variables","user_phone_number","user_identifier"]);
 const detail=body.detail; if(!Array.isArray(detail))return [];
 const paths=new Set<string>();
 for(const issue of detail.slice(0,20)){if(!issue||typeof issue!=="object"||!Array.isArray(issue.loc))continue;const parts=issue.loc; if(parts.length>12||!parts.every((x:unknown)=>typeof x==="string"&&permitted.has(x)||typeof x==="number"&&Number.isInteger(x)&&x>=0&&x<=250))continue;const path=parts.filter((x:unknown)=>x!=="body").join(".");if(path)paths.add(path);}
 return Array.from(paths);
}
// Classify provider errors without exposing raw messages, credentials or customer data.
export function safeValidationReasons(body:Record<string,unknown>):string[]{
 const messages:string[]=[];
 function visit(value:unknown,depth=0){
  if(depth>5||messages.length>=40)return;
  if(typeof value==="string"){messages.push(value.slice(0,2000));return;}
  if(Array.isArray(value)){for(const item of value.slice(0,20))visit(item,depth+1);return;}
  if(value&&typeof value==="object"){for(const [key,item] of Object.entries(value))if(["detail","error","errors","message","msg","type","code","reason","error_message","error_code","description"].includes(key))visit(item,depth+1);}
 }
 visit(body);
 const labels=new Set<string>();
 for(const value of messages){
  if(/retry|retries/i.test(value))labels.add("Retry configuration");
  if(/webhook/i.test(value))labels.add("Webhook configuration");
  if(/app.version|agent.version|committed|published version/i.test(value))labels.add("Agent version");
  if(/connection|telephony|caller.id|phone.number/i.test(value))labels.add("Telephony or phone configuration");
  if(/schedule|timestamp|start.time|end.time|timezone|allowed.days|past date/i.test(value))labels.add("Schedule or time window");
  if(/required|missing/i.test(value))labels.add("Required field missing");
  if(/list.type|array|valid list/i.test(value))labels.add("Expected a list");
  if(/duplicate|already exists/i.test(value))labels.add("Duplicate resource");
  if(/credit|balance|quota|limit exceeded/i.test(value))labels.add("Account limit or balance");
  if(/permission|unauthorized|forbidden/i.test(value))labels.add("Provider permission");
 }
 return Array.from(labels);
}
function safeResponseShape(body:Record<string,unknown>){
 return Object.fromEntries(["detail","error","errors","message","msg","code","reason","error_message","error_code"].filter(k=>Object.prototype.hasOwnProperty.call(body,k)).map(k=>[k,Array.isArray(body[k])?"array":typeof body[k]]));
}
export async function sarvamPost(path:string,data:unknown){
 const {key,base}=requireProviderConfig();
 if(!path.startsWith("/api/")||path.includes("..")||path.startsWith("//"))throw Error("Unsafe provider path");
 const response=await fetch(base+path,{method:"POST",headers:{"X-API-Key":key,"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(data),cache:"no-store",signal:AbortSignal.timeout(20000)});
 let result:Record<string,unknown>={};
 try{const body=await response.json();if(body&&typeof body==="object"&&!Array.isArray(body))result=body;}catch{}
 if(!response.ok){const fields=safeValidationFields(result),reasons=safeValidationReasons(result);console.warn("Sarvam POST rejected",{status:response.status,fields,reasons,responseShape:safeResponseShape(result)});throw new SarvamRequestError(response.status,fields,reasons);}
 return result;
}
export async function sarvamGet(path:string){
 const {key,base}=requireProviderConfig();
 if(!path.startsWith("/api/")||path.includes("..")||path.startsWith("//"))throw Error("Unsafe provider path");
 const response=await fetch(base+path,{method:"GET",headers:{"X-API-Key":key,"Accept":"application/json"},cache:"no-store",signal:AbortSignal.timeout(12000)});
 let result:Record<string,unknown>={};
 try{const body=await response.json();if(body&&typeof body==="object"&&!Array.isArray(body))result=body;}catch{}
 if(!response.ok)throw Error("Sarvam returned HTTP "+response.status+" while checking cohort.");
 return result;
}
export function sarvamPath(kind:"outbounds"|"campaigns",suffix=""){
 const {org,workspace}=requireProviderConfig();
 return kind==="outbounds"?`/api/outbounds/v1/orgs/${org}/workspaces/${workspace}/outbounds`:
 `/api/scheduling/v1/orgs/${org}/workspaces/${workspace}/campaigns`+suffix;
}

export async function sarvamPut(path:string,data:unknown){
 const {key,base}=requireProviderConfig();
 if(!path.startsWith("/api/")||path.includes("..")||path.startsWith("//"))throw Error("Unsafe provider path");
 const response=await fetch(base+path,{method:"PUT",headers:{"X-API-Key":key,"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(data),cache:"no-store",signal:AbortSignal.timeout(20000)});
 let payload:Record<string,unknown>={};
 try{const body=await response.json();if(body&&typeof body==="object"&&!Array.isArray(body))payload=body;}catch{}
 if(!response.ok)throw Error("Sarvam rejected campaign lifecycle request (HTTP "+response.status+").");
 return payload;
}

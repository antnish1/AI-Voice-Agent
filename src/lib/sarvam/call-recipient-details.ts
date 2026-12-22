import "server-only";
import {createClient,type SupabaseClient} from "@supabase/supabase-js";
import {normalizePhone,parseCSV} from "./recipient-validation";
import {sha256} from "./outbound-provider";
import {textValue} from "../report-fields";
type Row=Record<string,unknown>;
type Details={customer_name:string;registration_number:string;vehicle_model:string;service_type:string;exportInputs?:Record<string,string>};
type Batch={campaign_id:string;dealership_id:string;object_path:string;csv_sha256:string;phone_column:string;eligible_records:number;variable_mapping:unknown};
const scopeKey=(dealer:unknown,campaign:unknown)=>JSON.stringify([textValue(dealer),textValue(campaign)]);
export function callRecipientKey(row:Row){return JSON.stringify([textValue(row.dealership_id),textValue(row.sarvam_campaign_id),normalizePhone(textValue(row.dialed_number))??""]);}
export function verifiedRecipientIndex(csv:string,batch:Batch):Map<string,Details>{
 if(sha256(csv)!==batch.csv_sha256)throw Error("Recipient hash mismatch");
 const [headers,...rows]=parseCSV(csv);
 if(!headers||new Set(headers).size!==headers.length||rows.length!==batch.eligible_records||rows.some(r=>r.length!==headers.length))throw Error("Recipient shape mismatch");
 const phoneIndex=headers.indexOf(batch.phone_column);
 if(phoneIndex<0)throw Error("Missing phone column");
 const mapping=batch.variable_mapping&&typeof batch.variable_mapping==="object"&&!Array.isArray(batch.variable_mapping)?batch.variable_mapping as Row:{};
 const pick=(row:string[],aliases:string[])=>{for(const key of aliases){for(const column of [textValue(mapping[key]),key]){const index=headers.indexOf(column);if(index>=0&&row[index].trim())return row[index].trim();}}return "";};
 const result=new Map<string,Details>(),ambiguous=new Set<string>();
 for(const row of rows){const phone=normalizePhone(row[phoneIndex]);if(!phone||ambiguous.has(phone))continue;if(result.has(phone)){result.delete(phone);ambiguous.add(phone);continue;}
 result.set(phone,{customer_name:pick(row,["customer_name","Customer Name"]),registration_number:pick(row,["vehicle_registration_number","vehicle_registration_last4","registration_number","Reg. No.","Reg. Number","Registration Number"]),vehicle_model:pick(row,["vehicle_model","Model"]),service_type:pick(row,["service_type","work_type","Service Type"]),exportInputs:Object.fromEntries(["customer_address","dealership_brand","dealership_location","last_service_date","last_reported_mileage","next_service_due_date","service_due_km","service_category","free_service_eligible","free_service_expiry_date","warranty_active","active_offer_description","complimentary_pickup_drop_available"].map(key=>[key,pick(row,[key])]))});}
 return result;
}
// Caller supplies only call rows already selected under its authenticated RLS session.
// Link and batch lookups also use that session. The privileged client is limited to
// downloading exact, hash-addressed objects for those verified dealership/campaign pairs.
export async function loadCallRecipientDetails(supabase:SupabaseClient,rows:Row[]):Promise<Map<string,Details>>{
 const result=new Map<string,Details>();
 const needed=rows.filter(r=>textValue(r.dealership_id)&&textValue(r.sarvam_campaign_id)&&normalizePhone(textValue(r.dialed_number)));
 const ids=Array.from(new Set(needed.map(r=>textValue(r.sarvam_campaign_id))));
 const scopes=new Set(needed.map(r=>scopeKey(r.dealership_id,r.sarvam_campaign_id)));
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key||!ids.length)return result;
 const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const links:Array<{dealership_id:string;campaign_id:string;sarvam_campaign_id:string}>=[];
 for(let i=0;i<ids.length;i+=100){const {data,error}=await supabase.from("voice_campaign_links").select("dealership_id,campaign_id,sarvam_campaign_id").in("sarvam_campaign_id",ids.slice(i,i+100));if(error)continue;for(const l of data??[])if(scopes.has(scopeKey(l.dealership_id,l.sarvam_campaign_id)))links.push(l);}
 const campaignIds=Array.from(new Set(links.map(l=>l.campaign_id))),batches=new Map<string,Batch>();
 for(let i=0;i<campaignIds.length;i+=100){const {data,error}=await supabase.from("campaign_recipient_batches").select("campaign_id,dealership_id,object_path,csv_sha256,phone_column,eligible_records,variable_mapping").in("campaign_id",campaignIds.slice(i,i+100));if(error)continue;for(const b of data??[])batches.set(scopeKey(b.dealership_id,b.campaign_id),b);}
 const rowsByScope=new Map<string,Row[]>();for(const r of needed){const k=scopeKey(r.dealership_id,r.sarvam_campaign_id);const group=rowsByScope.get(k)??[];group.push(r);rowsByScope.set(k,group);}
 for(let i=0;i<links.length;i+=6)await Promise.all(links.slice(i,i+6).map(async l=>{
  const batch=batches.get(scopeKey(l.dealership_id,l.campaign_id));if(!batch||batch.object_path!==l.dealership_id+"/"+l.campaign_id+"/"+batch.csv_sha256+".csv")return;
  try{const {data,error}=await admin.storage.from("frontvox-campaign-cohorts").download(batch.object_path);if(error||!data||data.size>5*1024*1024)return;
  const index=verifiedRecipientIndex(await data.text(),batch);
  for(const r of rowsByScope.get(scopeKey(l.dealership_id,l.sarvam_campaign_id))??[]){const phone=normalizePhone(textValue(r.dialed_number));const match=phone?index.get(phone):undefined;if(match)result.set(callRecipientKey(r),match);}
  }catch{/* Missing/corrupt source: preserve existing call outputs, never guess. */}
 }));
 return result;
}

/** Read only authenticated dealership-scoped, hash-verified campaign cohorts.
 * An incomplete or ambiguous roster is not treated as authoritative. */
export async function loadExportRecipientRosters(supabase:SupabaseClient,dealerId:string,campaignId?:string):Promise<Map<string,Map<string,Details>>>{
 const result=new Map<string,Map<string,Details>>();
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return result;
 const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 for(let offset=0;;offset+=100){
  const query=supabase.from("campaign_recipient_batches").select("campaign_id,dealership_id,object_path,csv_sha256,phone_column,eligible_records,variable_mapping").eq("dealership_id",dealerId);
  const {data,error}=await (campaignId?query.eq("campaign_id",campaignId):query).order("id").range(offset,offset+99);
  if(error)break;
  const rows=data??[];
  for(let i=0;i<rows.length;i+=6)await Promise.all(rows.slice(i,i+6).map(async (b:Batch)=>{
   if(b.dealership_id!==dealerId||b.object_path!==dealerId+"/"+b.campaign_id+"/"+b.csv_sha256+".csv")return;
   try{
    const {data,error}=await admin.storage.from("frontvox-campaign-cohorts").download(b.object_path);
    if(error||!data||data.size>5*1024*1024)return;
    const index=verifiedRecipientIndex(await data.text(),b);
    if(index.size===b.eligible_records)result.set(b.campaign_id,index);
   }catch{/* Fall back to scoped prospect records, never fabricate recipients. */}
  }));
  if(rows.length<100)break;
 }
 return result;
}

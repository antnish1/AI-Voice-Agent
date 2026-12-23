import {callReportingDate} from "@/lib/call-reporting";
import {reportCallCategory} from "@/lib/report-fields";
import {requireMembership,canPrepare} from "@/lib/auth";
import type {CustomerRow} from "./customers-directory";
import {isItSuperUser} from "@/lib/it-access";
const PAGE_SIZE=12;
export async function loadCustomers(params:{q?:string;page?:string;campaign?:string;dealer?:string;summary?:string},exportAll=false){
 const {supabase,membership,user}=await requireMembership();if(!membership)return null;
 const query=String(params.q??"").trim().replace(/[%,()"'\\]/g,"").slice(0,80);
 const summary=["active","contacted","followup"].includes(String(params.summary??""))?String(params.summary):"all";
 const status="all";
 const period="all";
 const requested=Math.max(1,Math.min(100000,Number.parseInt(String(params.page??"1"),10)||1));
 const id=membership.dealership_id;
 const it=isItSuperUser(user.id,user.email??"",membership.role);
 const scope=(q:any)=>it&&dealerFilter==="all"?q:q.eq("dealership_id",dealerFilter==="all"?id:dealerFilter);
 const {data:dealerRows,error:dealerError}=await supabase.from("dealerships").select("id,name").order("name").limit(500);
 if(dealerError)throw Error("Unable to load dealerships.");
 const dealerships=(dealerRows??[]).filter(d=>it||d.id===id);
 const dealerFilter=it&&dealerships.some(d=>d.id===params.dealer)?params.dealer!:"all";
 const dealerNames=new Map(dealerships.map(d=>[d.id,d.name]));
 const readAll=async <T,>(make:()=>any):Promise<T[]>=>{const result:T[]=[];for(let offset=0;;offset+=500){const {data,error}=await make().range(offset,offset+499);if(error)throw Error("Unable to load customer records.");result.push(...(data??[]));if((data??[]).length<500)return result;}};
 const [campaigns,links]=await Promise.all([readAll<{id:string;name:string;dealership_id:string}>(()=>scope(supabase.from("campaigns").select("id,name,dealership_id")).order("id")),readAll<{campaign_id:string;sarvam_campaign_id:string;dealership_id:string}>(()=>scope(supabase.from("voice_campaign_links").select("campaign_id,sarvam_campaign_id,dealership_id")).order("campaign_id").order("sarvam_campaign_id"))]);
 const campaignFilter=campaigns.some(c=>c.id===params.campaign)?params.campaign!:"all";
 const campaignNames=new Map(campaigns.map(c=>[c.id,c.name]));
 const linkNames=new Map(links.map(l=>[l.dealership_id+"|"+l.sarvam_campaign_id,campaignNames.get(l.campaign_id)??l.sarvam_campaign_id]));
 const makeQuery=()=>{let q=scope(supabase.from("customers").select("id,name,mobile,consent_status,do_not_call,created_at,dealership_id"));if(query)q=q.or(`name.ilike.%${query}%,mobile.ilike.%${query}%`);return q.order("created_at",{ascending:false}).order("id");};
 const simplePage=!exportAll&&campaignFilter==="all"&&(summary==="all"||summary==="active");
 const customerQuery=()=>summary==="active"?makeQuery().eq("consent_status","verified").eq("do_not_call",false):makeQuery();
 let countQuery=scope(supabase.from("customers").select("id",{count:"exact",head:true}));if(query)countQuery=countQuery.or(`name.ilike.%${query}%,mobile.ilike.%${query}%`);if(summary==="active")countQuery=countQuery.eq("consent_status","verified").eq("do_not_call",false);
 const counted=simplePage?await countQuery:null;
 if(counted?.error)throw Error("Unable to count customers.");
 const sqlCount=counted?.count??0,sqlPage=Math.min(requested,Math.max(1,Math.ceil(sqlCount/PAGE_SIZE)));
 const pageResult=simplePage?await customerQuery().range((sqlPage-1)*PAGE_SIZE,sqlPage*PAGE_SIZE-1):null;
 if(pageResult?.error)throw Error("Unable to load customer page.");
 const allCustomers=simplePage?(pageResult?.data??[]) as (CustomerRow&{dealership_id:string})[]:await readAll<CustomerRow&{dealership_id:string}>(makeQuery);
 // Fetch detailed call and callback data only for the current customer page on
 // ordinary directory views. Filtered exports and cross-customer views retain
 // their full scoped history so campaign/summary matching stays correct.
 const visibleIds=allCustomers.map(c=>c.id);
 const callQuery=()=>{let q=scope(supabase.from("voice_call_records").select("customer_id,started_at,status,sarvam_campaign_id,dealership_id")).not("customer_id","is",null);if(simplePage)q=q.in("customer_id",visibleIds);return q.order("id");};
 const callbackQuery=()=>{let q=scope(supabase.from("crm_callbacks").select("customer_id")).in("status",["pending","requested","scheduled"]).not("customer_id","is",null);if(simplePage)q=q.in("customer_id",visibleIds);return q.order("id");};
 const [calls,callbacks,aggregated]=await Promise.all([
  simplePage&&!visibleIds.length?Promise.resolve([]):readAll<{customer_id:string|null;started_at:string|null;status:string;sarvam_campaign_id:string|null;dealership_id:string}>(callQuery),
  simplePage&&!visibleIds.length?Promise.resolve([]):readAll<{customer_id:string|null}>(callbackQuery),
  supabase.rpc("crm_customer_directory_metrics",{p_dealership_id:it&&dealerFilter==="all"?null:dealerFilter==="all"?id:dealerFilter})
 ]);
 if(aggregated.error)throw Error("Unable to load customer summary counts.");
 const aggregatedMetrics=aggregated.data as {total:number;active:number;contacted:number;followup:number};
 const campaignCustomers=new Set<string>();
 if(campaignFilter!=="all"){
  const target=campaigns.find(c=>c.id===campaignFilter)!;
  const external=new Set(links.filter(l=>l.campaign_id===target.id&&l.dealership_id===target.dealership_id).map(l=>l.sarvam_campaign_id));
  // Reuse the already scoped call records rather than downloading the same calls again.
  const callRows=calls.filter(row=>row.dealership_id===target.dealership_id);
  for(const v of callRows)if(v.customer_id&&v.sarvam_campaign_id&&external.has(v.sarvam_campaign_id))campaignCustomers.add(v.customer_id);
  const batches=await readAll<{id:string}>(()=>supabase.from("customer_import_batches").select("id").eq("dealership_id",target.dealership_id).eq("filename","campaign-"+target.id+".csv").order("id"));
  for(const b of batches){const rows=await readAll<{customer_id:string|null}>(()=>supabase.from("customer_import_rows").select("customer_id").eq("dealership_id",target.dealership_id).eq("batch_id",b.id).order("id"));for(const v of rows)if(v.customer_id)campaignCustomers.add(v.customer_id);}
 }
 const campaignMatched=campaignFilter==="all"?allCustomers:allCustomers.filter(c=>campaignCustomers.has(c.id));
 // Select customer-summary filters against the full scoped population before
 // pagination, so card clicks show real matches across all customer pages.
 let summaryIds:Set<string>|null=null;
 if(summary==="contacted"){
  const answered=calls.filter(c=>c.status==="answered");
  summaryIds=new Set(answered.map(x=>x.customer_id).filter((id):id is string=>!!id));
 }else if(summary==="followup"){
  const pendingCallbacks=callbacks;
  summaryIds=new Set(pendingCallbacks.map(x=>x.customer_id).filter((id):id is string=>!!id));
 }
 const matched=campaignMatched.filter(c=>summary==="active"?c.consent_status==="verified"&&!c.do_not_call:summaryIds?summaryIds.has(c.id):true);
 const count=simplePage?sqlCount:matched.length,page=Math.min(requested,Math.max(1,Math.ceil(count/PAGE_SIZE)));
 const customers=exportAll||simplePage?matched:matched.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE);
 const customerIds=customers.map(c=>c.id);
 const sourceById=new Map<string,string>();
 const importedFields=new Map<string,Record<string,unknown>>();
 const detailCalls: {data:any[]}={data:[]},detailCallbacks:{data:any[]}={data:[]};
 for(let offset=0;offset<customerIds.length;offset+=100){
  const chunk=customerIds.slice(offset,offset+100);
  const [history,chunkCalls,chunkCallbacks]=await Promise.all([readAll<any>(()=>scope(supabase.from("customer_import_rows").select("customer_id,source_data,customer_import_batches(filename)")).in("customer_id",chunk).order("id")),readAll<any>(()=>scope(supabase.from("voice_call_records").select("customer_id,started_at,attempted_at,ended_at,last_synced_at,status,output_variables,duration_seconds,sarvam_campaign_id,dealership_id")).in("customer_id",chunk).order("started_at",{ascending:false,nullsFirst:false}).order("id")),readAll<any>(()=>scope(supabase.from("crm_callbacks").select("customer_id,requested_at,status,notes")).in("customer_id",chunk).in("status",["pending","requested","scheduled"]).order("requested_at",{ascending:true,nullsFirst:false}).order("id"))]);
  for(const row of history){if(!row.customer_id||sourceById.has(row.customer_id))continue;const source=row.source_data;if(source&&typeof source==="object")importedFields.set(row.customer_id,source);sourceById.set(row.customer_id,source?.entry_type==="Manual"?"Manual":source?.entry_type==="Campaign"?"Campaign":"CSV Upload");}
  detailCalls.data.push(...chunkCalls);
  detailCallbacks.data.push(...chunkCallbacks);
 }
 const latest=new Map<string,typeof calls[number]>();for(const call of calls){if(!call.customer_id)continue;const old=latest.get(call.customer_id);if(!old||(call.started_at??"")>(old.started_at??""))latest.set(call.customer_id,call);}
 const metrics=aggregatedMetrics;
 const staffRemarks:{customer_id:string;dealership_id:string;body:string;created_at:string}[]=[];let staffRemarksAvailable=true;
 for(let i=0;i<customerIds.length;i+=100){const chunk=customerIds.slice(i,i+100);try{staffRemarks.push(...await readAll<typeof staffRemarks[number]>(()=>scope(supabase.from("customer_staff_remarks").select("customer_id,dealership_id,body,created_at")).in("customer_id",chunk).order("created_at",{ascending:false}).order("id")));}catch{staffRemarksAvailable=false;break;}}
 const remarksByCustomer=new Map<string,typeof staffRemarks>();for(const remark of staffRemarks){const key=remark.dealership_id+"|"+remark.customer_id;const group=remarksByCustomer.get(key)??[];group.push(remark);remarksByCustomer.set(key,group);}
 const detailByCustomer=new Map<string,any[]>();for(const call of detailCalls.data){const key=call.dealership_id+"|"+call.customer_id;const group=detailByCustomer.get(key)??[];group.push(call);detailByCustomer.set(key,group);}
 const callbackByCustomer=new Map<string,any>();for(const cb of detailCallbacks.data){if(cb.customer_id&&!callbackByCustomer.has(cb.customer_id))callbackByCustomer.set(cb.customer_id,cb);}
 const scalar=(v:unknown)=>typeof v==="string"?v.trim().slice(0,2000):typeof v==="number"||typeof v==="boolean"?String(v):"";
 const callsByCustomer=new Map<string,typeof calls>();for(const call of calls){if(!call.customer_id)continue;const key=call.dealership_id+"|"+call.customer_id;const list=callsByCustomer.get(key)??[];list.push(call);callsByCustomer.set(key,list);}
 const records=customers.map(c=>{
  const history=(detailByCustomer.get(c.dealership_id+"|"+c.id)??[]).sort((a,b)=>(callReportingDate(b).date??"").localeCompare(callReportingDate(a).date??""));
  const callback=callbackByCustomer.get(c.id);
  const imported=importedFields.get(c.id)??{};
  const pick=(...keys:string[])=>{for(const row of history){const fields=(row.output_variables??{}) as Record<string,unknown>;for(const key of keys){const value=scalar(fields[key]);if(value)return value;}}for(const key of keys){const value=scalar(imported[key]);if(value)return value;}return null;};
  const last=history[0],lastFields=(last?.output_variables??{}) as Record<string,unknown>;
  const ownCalls=callsByCustomer.get(c.dealership_id+"|"+c.id)??[];
  const contactStatus:"Contacted"|"Not Connected"|"Not Attempted"=ownCalls.some(x=>x.status==="answered")?"Contacted":ownCalls.length?"Not Connected":"Not Attempted";
  return {...c,contactStatus,staffRemarksAvailable,staffRemarks:(remarksByCustomer.get(c.dealership_id+"|"+c.id)??[]).slice(0,10).map(x=>({body:x.body,createdAt:x.created_at})),source:sourceById.get(c.id)??(latest.has(c.id)?"Sarvam":"Unknown"),lastContacted:ownCalls.filter(x=>x.status==="answered").map(x=>x.started_at??"").sort().at(-1)??null,campaign:campaignFilter!=="all"?campaignNames.get(campaignFilter)??null:linkNames.get(c.dealership_id+"|"+(latest.get(c.id)?.sarvam_campaign_id??""))??latest.get(c.id)?.sarvam_campaign_id??null,
   dealership:dealerNames.get(c.dealership_id)??null,vehicleModel:pick("vehicle_model","Model","Vehicle Model"),registration:pick("registration_number","Reg. Number","Registration Number"),lastService:pick("last_service_date","Last ServiceDate"),serviceDue:pick("next_service_due_date","Service DueDate"),serviceType:pick("service_type","Service Type","service_category"),mileage:pick("last_reported_mileage","Last Reported Mileage"),warranty:pick("warranty_active"),address:pick("customer_address"),remarks:scalar(lastFields.customer_remarks)||scalar(lastFields.call_summary)||null,lastCallStatus:last?.status??null,lastOutcome:last?reportCallCategory(last):null,attempts:ownCalls.length,followup:callback?.requested_at??null,followupStatus:callback?.status??null,
   callHistory:history.slice(0,10).map(x=>({date:callReportingDate(x).date,status:x.status,duration:x.duration_seconds,outcome:scalar((x.output_variables as Record<string,unknown>|null)?.call_disposition)||null}))};
 });
 return {metrics,customers:records,count,page,pageSize:PAGE_SIZE,query,status,period,summary,dealershipId:id,canManage:canPrepare(membership.role),campaigns,dealerships,campaignFilter,dealerFilter,it};
}

import {detailedFields} from "@/lib/detailed-campaign-report";
import {callReportingDate} from "@/lib/call-reporting";
import {requireMembership} from "@/lib/auth";
import {isItSuperUser} from "@/lib/it-access";
import {reportCallCategory,reportValues,phoneKey,type OperationalReport} from "@/lib/report-fields";
import {loadCallRecipientDetails,loadExportRecipientRosters,callRecipientKey} from "@/lib/sarvam/call-recipient-details";
import type {CampaignSchedule} from "@/lib/campaign-display-status";
import type {ReportCampaign} from "@/lib/campaign-report-summary";
import {resolveReportAgentVersions,reportAgentVersionKey} from "@/lib/sarvam/report-agent-versions";
import {createClient} from "@supabase/supabase-js";
import {NextResponse} from "next/server";
import type {TestCallReport} from "@/app/(portal)/reports/test-call-reports";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
export async function GET(request:Request){
 const params=new URL(request.url).searchParams;
 const mode=params.get("mode")??"full";
 if(!["full","summary","agent","export"].includes(mode))return NextResponse.json({error:"Invalid report mode"},{status:400,headers});
 const exportCampaignId=params.get("campaignId")??"";
 const exportDealerId=params.get("dealershipId")??"";
 const {supabase,membership,user,memberships}=await requireMembership();if(!membership)return NextResponse.json({error:"Not authorized"},{status:403,headers});
 const id=membership.dealership_id;
 const dealershipView=!isItSuperUser(user.id,user.email??"",memberships.some(m=>m.role==="super_admin")?"super_admin":"");
 const testReports:TestCallReport[]=[];
 let testLoadError=false;
 const loadTestReports=(async()=>{if(!dealershipView){
  // Test requests belong to IT, not the currently selected dealership. Existing RLS and ownership still apply.
  for(let offset=0;;offset+=200){
   const {data,error}=await supabase.from("voice_test_call_requests").select("id,phone_last4,agent_id,agent_version,connection_id,caller_number,status,created_at,sarvam_attempt_id").eq("user_id",user.id).order("created_at",{ascending:false}).order("id").range(offset,offset+199);
   if(error){testLoadError=true;break;}
   const batch=data??[];
   const ids=batch.map(x=>x.id);
   const linked=ids.length?await supabase.from("voice_test_call_results").select("request_id,status,duration_seconds,started_at,transcript").in("request_id",ids):{data:[],error:null};
   if(linked.error)testLoadError=true;
   const resultsByRequest=new Map((linked.data??[]).map(x=>[x.request_id,x]));
   for(const t of batch){const call=resultsByRequest.get(t.id);testReports.push({...t,caller_number:t.caller_number?String(t.caller_number).slice(-4):null,outcome:call?.status??null,duration_seconds:call?.duration_seconds??null,started_at:call?.started_at??null,has_transcript:Array.isArray(call?.transcript)&&call.transcript.length>0});}
   if(batch.length<200)break;
  }
 }})();
 const dealershipOptionsPromise=dealershipView?Promise.resolve([] as {id:string;name:string}[]):(async()=>{
  const options:{id:string;name:string}[]=[];
  for(let offset=0;;offset+=500){
   const {data,error}=await supabase.from("dealerships").select("id,name").order("id").range(offset,offset+499);
   if(error)throw Error("Could not load dealership report options.");
   options.push(...(data??[]));if((data??[]).length<500)break;
  }
  return options.sort((a,b)=>a.name.localeCompare(b.name));
 })();
 const [dealershipOptions]=await Promise.all([dealershipOptionsPromise,loadTestReports]);
 const authorizedDealerIds=dealershipView?[id]:dealershipOptions.map(d=>d.id);
 if(mode==="export"&&(!exportCampaignId||!authorizedDealerIds.includes(exportDealerId)))return NextResponse.json({error:"Not authorized"},{status:403,headers});
 const dealerIds=mode==="export"?[exportDealerId]:authorizedDealerIds;
 const all=async (dealerId:string,table:string,columns:string,orderColumn="id")=>{
  const rows:Record<string,unknown>[]=[];
  for(let offset=0;;offset+=500){
   const {data,error}=await supabase.from(table).select(columns).eq("dealership_id",dealerId).order(orderColumn).range(offset,offset+499);
   if(error)throw Error("Could not load service records.");
   const batch=(data??[]) as unknown as Record<string,unknown>[];
   rows.push(...batch);if(batch.length<500)break;
  }
  return rows;
 };
 // Only retrieve retry mappings for campaigns in the already authorized dealer.
 const retryLinks=async(dealerId:string)=>{
  if(!authorizedDealerIds.includes(dealerId))throw Error("Unauthorized retry report lookup.");
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)throw Error("Secure retry report unavailable.");
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const links=new Map<string,Record<string,unknown>>();
  for(let offset=0;;offset+=500){
   const {data,error}=await admin.from("voice_campaign_manual_retry_requests").select("id,campaign_id,dealership_id,provider_campaign_id,retry_agent_id,retry_agent_version").eq("dealership_id",dealerId).not("provider_campaign_id","is",null).order("id").range(offset,offset+499);
   if(error)throw Error("Retry report linkage unavailable.");
   for(const r of data??[])if(r.provider_campaign_id)links.set(r.provider_campaign_id,{...r,sarvam_campaign_id:r.provider_campaign_id});
   if((data??[]).length<500)break;
  }
  return [...links.values()];
 };
 // Agent-version enrichment must not block the default report. Fetch only the
 // tenant-scoped fields needed by the agent tab, without storage downloads.
 if(mode==="agent"){
  const testAttemptIds=new Set(testReports.map(t=>t.sarvam_attempt_id).filter(Boolean));
  const agentVersions:{callId:string;version:string}[]=[];
  for(let i=0;i<dealerIds.length;i+=3){
   const groups=await Promise.all(dealerIds.slice(i,i+3).map(async dealerId=>{
    const [calls,links,launches,configs,retries]=await Promise.all([
     all(dealerId,"voice_call_records","id,dealership_id,sarvam_campaign_id,sarvam_attempt_id,agent_id,output_variables"),
     all(dealerId,"voice_campaign_links","id,campaign_id,sarvam_campaign_id"),
     all(dealerId,"voice_campaign_launches","campaign_id,sarvam_campaign_id,state,provider_status","campaign_id"),
     all(dealerId,"campaign_draft_configs","campaign_id,configuration","campaign_id"),retryLinks(dealerId)
    ]);
    const customerCalls=calls.filter(c=>!testAttemptIds.has(String(c.sarvam_attempt_id??"")));
    const versions=await resolveReportAgentVersions(customerCalls,links,launches,configs,true,retries);
    return customerCalls.map(c=>({callId:String(c.id),version:versions.get(reportAgentVersionKey(c))??""}));
   }));
   agentVersions.push(...groups.flat());
  }
  return NextResponse.json({agentVersions},{headers});
 }
 async function loadDealership(dealerId:string){
 const listedPromise=(async()=>{
 const listed:ReportCampaign[]=[];
 for(let offset=0;;offset+=500){
  const {data,error}=await supabase.from("campaigns").select("id,name,status,created_at,dealership_id,historical_read_only").eq("dealership_id",dealerId).order("id").range(offset,offset+499);
  if(error)throw Error("Could not load campaigns.");
  listed.push(...(data??[]).map(c=>({...c,historical:c.historical_read_only})));if((data??[]).length<500)break;
 }
 return listed;
 })();
 const scopedAll=(table:string,columns:string,orderColumn="id")=>all(dealerId,table,columns,orderColumn);
 const recordsPromise=Promise.all([
  scopedAll("customers","id,name,mobile,created_at"),
  scopedAll("customer_import_rows","id,customer_id,batch_id,row_number,source_data,status"),
  scopedAll("campaign_prospects","id,campaign_id,customer_name,mobile,vehicle_model,registration_number,service_type,service_due,last_service,follow_up_at,call_summary,next_action,created_at,updated_at"),
  scopedAll("customer_import_batches","id,created_at"),
  scopedAll("voice_call_records","id,dealership_id,customer_id,sarvam_campaign_id,sarvam_attempt_id,sarvam_interaction_id,agent_id,dialed_number,status,duration_seconds,started_at,attempted_at,ended_at,last_synced_at,output_variables,transcript,human_status"),
  scopedAll("voice_campaign_links","id,campaign_id,sarvam_campaign_id"),
  scopedAll("crm_appointments","id,customer_id,status,appointment_at,updated_at"),
  scopedAll("crm_callbacks","id,customer_id,status,source,source_call_record_id,preferred_callback_at,customer_followup_date,updated_at"),
  scopedAll("crm_pickup_drop","id,customer_id,status,requested_at,pickup_address,drop_address,updated_at"),
  scopedAll("campaign_recipient_batches","id,campaign_id,eligible_records,total_records"),
  scopedAll("voice_campaign_launches","campaign_id,sarvam_campaign_id,state,provider_status","campaign_id"),
  scopedAll("campaign_draft_configs","campaign_id,configuration","campaign_id"),retryLinks(dealerId)
 ]);
 const [listed,[people,history,prospects,batches,calls,links,appointments,callbacks,pickups,recipientBatches,launches,configs,retries]]=await Promise.all([listedPromise,recordsPromise]);
 // These complete, paginated rows are already fetched; avoid four redundant count queries.
 const metrics={customers:people.length,campaigns:listed.length,imports:batches.length,pending:listed.filter(c=>c.status==="PENDING_MANAGER_APPROVAL").length};
 const str=(x:unknown)=>typeof x==="string"||typeof x==="number"?String(x):"";
 const normalize=(x:string)=>x.toLowerCase().replace(/[^a-z0-9]/g,"");
 const byId=new Map(people.map(x=>[str(x.id),x]));
 const batchDates=new Map(batches.map(x=>[str(x.id),str(x.created_at)]));
 const rows=new Map<string,{values:string[];date:string}>();
 const seenCustomers=new Set<string>();
 const key=(mobile:string,reg:string)=>mobile.replace(/\\D/g,"").replace(/^91(?=\\d{10}$)/,"")+"|"+normalize(reg);
 const put=(values:string[],date:string,unique:string)=>{
  const k=values[1]&&values[3]?key(values[1],values[3]):unique;
  const old=rows.get(k);
  if(!old||date>=old.date)rows.set(k,{values:values.map((v,i)=>v||old?.values[i]||""),date});
 };
 for(const h of history.sort((a,b)=>(batchDates.get(str(a.batch_id))??"").localeCompare(batchDates.get(str(b.batch_id))??"")||Number(a.row_number)-Number(b.row_number))){
  if(h.status==="REJECTED")continue;
  const p=byId.get(str(h.customer_id));if(!p)continue;
  seenCustomers.add(str(p.id));
  const raw=h.source_data&&typeof h.source_data==="object"?h.source_data as Record<string,unknown>:{};
  const fields=Object.fromEntries(Object.entries(raw).map(([k,v])=>[normalize(k),str(v)]));
  const get=(...keys:string[])=>keys.map(k=>fields[normalize(k)]).find(Boolean)??"";
  put([get("Customer Name")||str(p.name),str(p.mobile),get("Model","vehicle_model"),get("Reg. Number","registration_number"),get("Service Type"),get("Service DueDate","service_due"),get("Last ServiceDate","last_service"),get("Original CallDate"),get("Last Reported Mileage"),get("Last Follow up date"),get("Last Follow up Remarks")],batchDates.get(str(h.batch_id))??str(p.created_at),"import:"+str(h.id));
 }
 for(const p of prospects.sort((a,b)=>str(a.updated_at).localeCompare(str(b.updated_at)))){
  put([str(p.customer_name),str(p.mobile),str(p.vehicle_model),str(p.registration_number),str(p.service_type),str(p.service_due),str(p.last_service),"","","",""],str(p.updated_at)||str(p.created_at),"prospect:"+str(p.id));
 }
 const existingCustomerKeys=new Set(Array.from(rows.values()).filter(r=>r.values[1]).map(r=>key(r.values[1],"")));
 for(const p of people){
  const customerKey=key(str(p.mobile),"");
  if(!seenCustomers.has(str(p.id))&&!existingCustomerKeys.has(customerKey)){
   put([str(p.name),str(p.mobile),"","","","","","","","",""],str(p.created_at),"customer:"+str(p.id));
   existingCustomerKeys.add(customerKey);
  }
 }
 const inputs=Array.from(rows.entries());
 const linkMap=new Map([...retries,...links].map(l=>[str(l.sarvam_campaign_id),str(l.campaign_id)]));
 const unique=<T,>(xs:T[])=>xs.length===1?xs[0]:undefined;
 const latestByCustomer=(xs:Record<string,unknown>[])=>{
  const index=new Map<string,Record<string,unknown>>();
  for(const item of xs){const customerId=str(item.customer_id);if(!customerId)continue;const previous=index.get(customerId);if(!previous||str(item.updated_at)>str(previous.updated_at))index.set(customerId,item);}
  return index;
 };
 const latestAppointments=latestByCustomer(appointments),latestPickups=latestByCustomer(pickups);
 const callbacksByCall=new Map(callbacks.filter(x=>str(x.source_call_record_id)).map(x=>[str(x.source_call_record_id),x]));
 const operations=(customerId:string,callId?:string)=>({appointment:latestAppointments.get(customerId),callback:callId?callbacksByCall.get(callId):undefined,pickup:latestPickups.get(customerId)});
 const matched=new Set<string>();
 const testAttemptIds=new Set(testReports.map(t=>t.sarvam_attempt_id).filter(Boolean));
 const [verified,agentVersions]=await Promise.all([loadCallRecipientDetails(supabase,calls),resolveReportAgentVersions(calls.filter(c=>!testAttemptIds.has(str(c.sarvam_attempt_id))),links,launches,configs,mode==="full",retries)]);
 // Index records once instead of rescanning the full customer and prospect rosters for every call.
 const prospectsByCampaignPhone=new Map<string,typeof prospects>();
 const prospectsByPhone=new Map<string,typeof prospects>();
 for(const p of prospects){
  const phone=phoneKey(p.mobile),campaign=str(p.campaign_id),key=campaign+"|"+phone;
  prospectsByCampaignPhone.set(key,[...(prospectsByCampaignPhone.get(key)??[]),p]);
  prospectsByPhone.set(phone,[...(prospectsByPhone.get(phone)??[]),p]);
 }
 const inputsByPhone=new Map<string,typeof inputs>();
 for(const item of inputs){const phone=phoneKey(item[1].values[1]);inputsByPhone.set(phone,[...(inputsByPhone.get(phone)??[]),item]);}
 const peopleByPhone=new Map<string,typeof people>();
 for(const person of people){const phone=phoneKey(person.mobile);peopleByPhone.set(phone,[...(peopleByPhone.get(phone)??[]),person]);}
 const historicalCampaignIds=new Set(listed.map(c=>c.id));
 const serviceRecords:OperationalReport[]=calls.filter(c=>!testAttemptIds.has(str(c.sarvam_attempt_id))).map(c=>{
  const phone=phoneKey(c.dialed_number);
  const external=str(c.sarvam_campaign_id);
  const campaign=linkMap.get(external)||(external?"historical:"+dealerId+":"+external:undefined);
  if(campaign&&external&&!linkMap.has(external)&&!historicalCampaignIds.has(campaign)){listed.push({id:campaign,name:external==="MG-Remainin-348e8be3-4718"?"MG Remaining november":external,status:"HISTORICAL",created_at:str(c.started_at),dealership_id:dealerId});historicalCampaignIds.add(campaign);}
  const p=campaign&&phone?unique(prospectsByCampaignPhone.get(campaign+"|"+phone)??[]):undefined;
  const recipient=verified.get(callRecipientKey(c));
  const candidates=phone?inputsByPhone.get(phone)??[]:[];
  const vars=c.output_variables&&typeof c.output_variables==="object"&&!Array.isArray(c.output_variables)?c.output_variables as Record<string,unknown>:{};
  const reg=recipient?.registration_number||str(p?.registration_number)||str(vars.registration_number)||str(vars.vehicle_registration_number);
  // Never infer a vehicle from a phone number alone. An exact registration is required.
  const exact=reg?candidates.filter(([,x])=>normalize(x.values[3])===normalize(reg)):[];
  const match=unique(exact);
  for(const [key] of exact)matched.add(key);
  const base=match?.[1].values??[];
  const person=byId.get(str(c.customer_id));
  const input=[recipient?.customer_name||str(p?.customer_name)||base[0]||str(person?.name),str(c.dialed_number)||base[1]||"",recipient?.vehicle_model||str(p?.vehicle_model)||base[2]||"",recipient?.registration_number||str(p?.registration_number)||base[3]||"",recipient?.service_type||str(p?.service_type)||base[4]||"",str(p?.service_due)||base[5]||"",str(p?.last_service)||base[6]||"",base[7]||"",base[8]||"",base[9]||"",base[10]||""];
  return {id:"call:"+str(c.id),callId:str(c.id),recordingLinked:!!str(c.agent_id)&&/^\d{8}\/[A-Za-z0-9._:-]{1,180}$/.test(str(c.sarvam_interaction_id)),callCategory:reportCallCategory(c),agentId:str(c.agent_id),agentName:str(vars.agent_name)||(str(c.agent_id)==="Conversatio-95f7d6e8-61a2"?"Kajal":""),agentVersion:agentVersions.get(reportAgentVersionKey(c))||"",date:callReportingDate(c).date??"",dateSource:callReportingDate(c).source,campaignId:campaign,exportFields:detailedFields(c,recipient,p),values:reportValues(input,c,p,operations(str(c.customer_id),str(c.id)),recipient)};
 });
 for(const [k,row] of inputs)if(!matched.has(k)){
  const phone=phoneKey(row.values[1]);
  const p=phone?unique((prospectsByPhone.get(phone)??[]).filter(x=>normalize(str(x.registration_number))===normalize(row.values[3]??""))):undefined;
  const person=phone?unique(peopleByPhone.get(phone)??[]):undefined;
  serviceRecords.push({id:k,date:row.date,campaignId:p?str(p.campaign_id):undefined,values:reportValues(row.values,undefined,p,operations(str(person?.id)))});
 }
 serviceRecords.sort((a,b)=>b.date.localeCompare(a.date));
 // Keep campaign-specific records separate even when the same customer appears in several campaigns.
 const campaignRecords:OperationalReport[]=serviceRecords.filter(r=>!!r.callId);
 // Keep a separate recipient roster for Excel; do not change call-level report metrics.
 const includeExport=mode==="full"||mode==="export";
 const verifiedRosters:Awaited<ReturnType<typeof loadExportRecipientRosters>>=includeExport&&!(mode==="export"&&exportCampaignId.startsWith("historical:"))?await loadExportRecipientRosters(supabase,dealerId,mode==="export"?exportCampaignId:undefined):new Map();
 const exportRecipientRecords:OperationalReport[]=prospects.filter(p=>includeExport&&(mode!=="export"||str(p.campaign_id)===exportCampaignId)&&!verifiedRosters.has(str(p.campaign_id))).map(p=>({id:"export-prospect:"+str(p.id),campaignId:str(p.campaign_id),date:str(p.created_at),exportFields:detailedFields(undefined,undefined,p),values:[]}));
 for(const [campaignId,roster] of verifiedRosters)if(mode!=="export"||campaignId===exportCampaignId)for(const [mobile,recipient] of roster)exportRecipientRecords.push({id:"verified-export-recipient:"+campaignId+":"+mobile,campaignId,date:"",exportFields:detailedFields(undefined,recipient,{mobile}),values:[]});
 const campaignCallsByPhone=new Map<string,OperationalReport[]>();
 for(const record of campaignRecords){const k=str(record.campaignId)+"|"+phoneKey(record.values[1]);const group=campaignCallsByPhone.get(k)??[];group.push(record);campaignCallsByPhone.set(k,group);}
 for(const prospect of prospects){
  const campaignId=str(prospect.campaign_id),mobile=phoneKey(prospect.mobile);
  if((campaignCallsByPhone.get(campaignId+"|"+mobile)??[]).some(r=>normalize(r.values[2]??"")===normalize(str(prospect.registration_number))||(!str(prospect.registration_number)&&!!r.callId&&(prospectsByCampaignPhone.get(campaignId+"|"+mobile)??[]).length===1)))continue;
  const person=mobile?unique(peopleByPhone.get(mobile)??[]):undefined;
  const input=[str(prospect.customer_name),str(prospect.mobile),str(prospect.vehicle_model),str(prospect.registration_number),str(prospect.service_type),str(prospect.service_due),str(prospect.last_service),"","","",""];
  campaignRecords.push({id:"campaign-prospect:"+str(prospect.id),campaignId,date:str(prospect.updated_at)||str(prospect.created_at),exportFields:detailedFields(undefined,undefined,prospect),values:reportValues(input,undefined,prospect,operations(str(person?.id)))});
 }
 // Execution state and sync counts are independent of manager approval.
 const batchByCampaign=new Map(recipientBatches.map(b=>[str(b.campaign_id),b]));
 const launchByCampaign=new Map(launches.map(l=>[str(l.campaign_id),l]));
 const configByCampaign=new Map(configs.map(c=>[str(c.campaign_id),c.configuration as {schedule?:CampaignSchedule}|null]));
 const linkedIds=new Set(links.map(l=>str(l.campaign_id)));
 const actualByCampaign=new Map<string,OperationalReport[]>();
 for(const r of campaignRecords)if(r.callId&&r.campaignId){const group=actualByCampaign.get(r.campaignId)??[];group.push(r);actualByCampaign.set(r.campaignId,group);}
 const lastSyncByCampaign=new Map<string,string>();
 for(const r of calls){if(testAttemptIds.has(str(r.sarvam_attempt_id)))continue;const external=str(r.sarvam_campaign_id);if(!external)continue;const campaign=linkMap.get(external)||"historical:"+dealerId+":"+external;const time=str(r.last_synced_at);if(time&&time>(lastSyncByCampaign.get(campaign)??""))lastSyncByCampaign.set(campaign,time);}
 for(const campaign of listed){
  const batch=batchByCampaign.get(campaign.id),launch=launchByCampaign.get(campaign.id),actual=actualByCampaign.get(campaign.id)??[];
  campaign.recipientCount=batch?Number(batch.eligible_records):null;campaign.recipientTotal=batch?Number(batch.total_records):null;
  campaign.providerStatus=str(launch?.provider_status)||null;campaign.launchState=str(launch?.state)||null;
  campaign.schedule=configByCampaign.get(campaign.id)?.schedule;campaign.launched=!!str(launch?.sarvam_campaign_id)&&["cohort_submitted","cohort_completed"].includes(str(launch?.state));
  campaign.linked=linkedIds.has(campaign.id)||Boolean(str(launch?.sarvam_campaign_id))||actual.length>0;
  campaign.totalCalls=actual.length;campaign.connectedCalls=actual.filter(r=>r.values[5]==="answered").length;
  // Count per-call provider appointment requests only, not unrelated customer-level appointments.
  campaign.appointmentRequests=calls.filter(r=>{if(testAttemptIds.has(str(r.sarvam_attempt_id)))return false;const external=str(r.sarvam_campaign_id);if(!external||(linkMap.get(external)||"historical:"+dealerId+":"+external)!==campaign.id)return false;const v=r.output_variables as Record<string,unknown>|null;return String(v?.appointment_requested??"").toLowerCase()==="true";}).length;
  campaign.lastSyncedAt=lastSyncByCampaign.get(campaign.id)??null;
 }
 return {dealershipId:dealerId,campaigns:listed,serviceRecords:serviceRecords.map(r=>({...r,dealershipId:dealerId})),campaignRecords:campaignRecords.map(r=>({...r,dealershipId:dealerId})),exportRecipientRecords:exportRecipientRecords.map(r=>({...r,dealershipId:dealerId})),metrics};
 }
 // Keep joins isolated by dealership; never join identical phone numbers across tenants.
 const reports=[];
 // Load a small number of dealerships concurrently so one slow tenant does not
 // serially block every other report. Keep result order stable for existing filters.
 for(let i=0;i<dealerIds.length;i+=3){
  const batch=await Promise.all(dealerIds.slice(i,i+3).map(loadDealership));
  reports.push(...batch);
 }
 const serviceRecords=reports.flatMap(r=>r.serviceRecords).sort((a,b)=>b.date.localeCompare(a.date));
 const campaignRecords=reports.flatMap(r=>r.campaignRecords).filter(r=>mode!=="export"||r.campaignId===exportCampaignId).sort((a,b)=>b.date.localeCompare(a.date));
 const campaigns=reports.flatMap(r=>r.campaigns).sort((a,b)=>b.created_at.localeCompare(a.created_at));
 if(mode==="export"&&!campaigns.some(c=>c.id===exportCampaignId&&c.dealership_id===exportDealerId))return NextResponse.json({error:"Campaign unavailable"},{status:404,headers});
 if(mode==="export")return NextResponse.json({campaigns:campaigns.filter(c=>c.id===exportCampaignId),campaignRecords,exportRecipientRecords:reports.flatMap(r=>r.exportRecipientRecords)},{headers});
 const metrics=reports.reduce((a,r)=>({customers:a.customers+r.metrics.customers,campaigns:a.campaigns+r.metrics.campaigns,imports:a.imports+r.metrics.imports,pending:a.pending+r.metrics.pending}),{customers:0,campaigns:0,imports:0,pending:0});
 return NextResponse.json({testReports,testLoadError,dealershipView,dealershipOptions,dealershipMetrics:reports.map(r=>({dealershipId:r.dealershipId,...r.metrics})),campaignRecords,exportRecipientRecords:reports.flatMap(r=>r.exportRecipientRecords),serviceRecords,metrics,campaigns},{headers});
}

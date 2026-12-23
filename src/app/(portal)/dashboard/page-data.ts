import "server-only";
import {isItSuperUser} from "@/lib/it-access";




import {campaignDisplayStatus,campaignTransitionTimes,type CampaignSchedule} from "@/lib/campaign-display-status";


import {requireMembership,canCreateCampaign} from "@/lib/auth";

type Campaign={historical_read_only?:boolean;dealership_id:string;id:string;name:string;status:string;created_at:string};
type ImportBatch={id:string;dealership_id:string;filename:string;imported_rows:number;rejected_rows:number;created_at:string};
const localDate=(date:string|Date)=>new Date(date).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"});
const formatted=(date:string)=>new Date(date).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric",timeZone:"Asia/Kolkata"});
export async function loadPageData({searchParams}:{searchParams:Promise<{days?:string;period?:string;from?:string;to?:string;chartPeriod?:string;chartFrom?:string;chartTo?:string}>}){
 const {supabase,user,membership,memberships}=await requireMembership();if(!membership)return null;
 const canCreate=canCreateCampaign(membership.role);
 const profileName=typeof user.user_metadata?.display_name==="string"?user.user_metadata.display_name.trim():"";
 const fallbackName=(user.email??"").split("@")[0]?.trim()||"there";
 const userName=(profileName||fallbackName).slice(0,80);
 const id=membership.dealership_id;
 const itUser=isItSuperUser(user.id,user.email??"",memberships.some(m=>m.role==="super_admin")?"super_admin":"");
 const params=await searchParams;
 const period=["all","mtd","today","90","custom"].includes(params.period??"")?params.period!:"all";
 const today=localDate(new Date());
 const shift=(date:string,n:number)=>new Date(Date.parse(date+"T00:00:00+05:30")+n*86400000).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});
 const valid=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00+05:30"))&&localDate(v+"T00:00:00+05:30")===v;
 const from=period==="today"?today:period==="mtd"?today.slice(0,7)+"-01":period==="90"?shift(today,-89):period==="custom"&&valid(params.from)?params.from:"";
 const to=period==="custom"&&valid(params.to)?params.to:period==="all"?"":today;
 const invalid=!!(from&&to&&from>to);
 const lower=from?new Date(from+"T00:00:00+05:30").toISOString():"";
 const upper=to?new Date(Date.parse(to+"T00:00:00+05:30")+86400000).toISOString():"";
 const scoped=<T extends {gte:(column:string,value:string)=>T;lt:(column:string,value:string)=>T}>(q:T,column="created_at"):T=>{if(invalid)return q.gte(column,"9999-01-01T00:00:00Z");if(lower)q=q.gte(column,lower);if(upper)q=q.lt(column,upper);return q;};
 // Match the reporting-date fallback without changing stored call timestamps.
 const callScoped=<T extends {or:(filters:string)=>T;gte:(column:string,value:string)=>T}>(q:T):T=>{
  if(invalid)return q.gte("started_at","9999-01-01T00:00:00Z");
  if(!lower&&!upper)return q;
  const bounds=(column:string)=>[lower?column+".gte."+lower:"",upper?column+".lt."+upper:""].filter(Boolean);
  return q.or(["and("+bounds("started_at").join(",")+")","and(started_at.is.null,"+bounds("attempted_at").join(",")+")","and(started_at.is.null,attempted_at.is.null,"+bounds("ended_at").join(",")+")","and(started_at.is.null,attempted_at.is.null,ended_at.is.null,"+bounds("last_synced_at").join(",")+")"].join(","));
 };
 const chartPeriod=["all","today","mtd","custom"].includes(params.chartPeriod??"")?params.chartPeriod!:"all";
 const chartCustomValid=valid(params.chartFrom)&&valid(params.chartTo)&&params.chartFrom<=params.chartTo&&params.chartTo<=today;
 const ownFrom=chartPeriod==="today"?today:chartPeriod==="mtd"?today.slice(0,7)+"-01":chartPeriod==="custom"&&chartCustomValid?params.chartFrom!:"";
 const ownTo=chartPeriod==="custom"&&chartCustomValid?params.chartTo!:today;
 const chartFrom=from&&from>ownFrom?from:ownFrom;
 const chartTo=to&&to<ownTo?to:ownTo;
 const chartInvalid=invalid||(chartPeriod==="custom"&&!chartCustomValid)||!!(chartFrom&&chartFrom>chartTo);
 const fetchPeriod=async()=>{
  const rows:{id:string;created_at:string}[]=[];
  if(chartInvalid)return {data:rows,error:null};
  for(let offset=0;;offset+=500){
   let q=(itUser?supabase.from("campaigns").select("id,created_at"):supabase.from("campaigns").select("id,created_at").eq("dealership_id",id)).lt("created_at",shift(chartTo,1)+"T00:00:00+05:30");
   if(chartFrom)q=q.gte("created_at",chartFrom+"T00:00:00+05:30");
   const result=await q.order("created_at",{ascending:true}).order("id",{ascending:true}).range(offset,offset+499);
   if(result.error)return {data:rows,error:result.error};
   rows.push(...(result.data??[]));
   if((result.data??[]).length<500)return {data:rows,error:null};
  }
 };
 const loadLifecycleRows=async()=>{
  const campaigns:Campaign[]=[],launches=new Map<string,{provider_status:string|null;state:string;sarvam_campaign_id:string|null;dealership_id:string}>(),configs=new Map<string,{schedule?:CampaignSchedule;dealership_id:string}>();
  for(let offset=0;;offset+=500){const q=scoped(itUser?supabase.from("campaigns").select("id,name,status,created_at,dealership_id,historical_read_only"):supabase.from("campaigns").select("id,name,status,created_at,dealership_id,historical_read_only").eq("dealership_id",id));const r=await q.order("id").range(offset,offset+499);if(r.error)return {error:r.error,campaigns,launches,configs};campaigns.push(...(r.data??[]));if((r.data??[]).length<500)break;}
  for(let i=0;i<campaigns.length;i+=100){const ids=campaigns.slice(i,i+100).map(c=>c.id);const [l,s]=await Promise.all([supabase.from("voice_campaign_launches").select("campaign_id,dealership_id,provider_status,state,sarvam_campaign_id").in("campaign_id",ids),supabase.from("campaign_draft_configs").select("campaign_id,dealership_id,configuration").in("campaign_id",ids)]);if(l.error||s.error)return {error:l.error||s.error,campaigns,launches,configs};for(const x of l.data??[])launches.set(x.campaign_id,x);for(const x of s.data??[])configs.set(x.campaign_id,{...(x.configuration as {schedule?:CampaignSchedule}),dealership_id:x.dealership_id});}
  return {error:null,campaigns,launches,configs};
 };
 const [customerCount,campaignCount,recentCampaigns,periodCampaigns,recentImports,callCount,answeredCount,lifecycleRows]=await Promise.all([
  scoped((itUser?supabase.from("customers").select("id",{count:"exact",head:true}):supabase.from("customers").select("id",{count:"exact",head:true}).eq("dealership_id",id))),
  scoped((itUser?supabase.from("campaigns").select("id",{count:"exact",head:true}):supabase.from("campaigns").select("id",{count:"exact",head:true}).eq("dealership_id",id))),
  scoped((itUser?supabase.from("campaigns").select("id,name,status,created_at,dealership_id,historical_read_only"):supabase.from("campaigns").select("id,name,status,created_at,dealership_id,historical_read_only").eq("dealership_id",id))).order("created_at",{ascending:false}).limit(12),
  fetchPeriod(),
  scoped((itUser?supabase.from("customer_import_batches").select("id,dealership_id,filename,imported_rows,rejected_rows,created_at"):supabase.from("customer_import_batches").select("id,dealership_id,filename,imported_rows,rejected_rows,created_at").eq("dealership_id",id))).order("created_at",{ascending:false}).limit(12),
  callScoped((itUser?supabase.from("voice_call_records").select("id",{count:"exact",head:true}):supabase.from("voice_call_records").select("id",{count:"exact",head:true}).eq("dealership_id",id))),
  callScoped((itUser?supabase.from("voice_call_records").select("id",{count:"exact",head:true}):supabase.from("voice_call_records").select("id",{count:"exact",head:true}).eq("dealership_id",id)).eq("status","answered")),
  loadLifecycleRows()
 ]);
 if([customerCount,campaignCount,recentCampaigns,periodCampaigns,recentImports,callCount,answeredCount,lifecycleRows].some(x=>x.error))throw new Error("Could not load dealership dashboard.");
 const activityCampaigns=(recentCampaigns.data??[]) as Campaign[];
 const recent=activityCampaigns.slice(0,5);
 const recentDealerIds=Array.from(new Set(recent.map(c=>c.dealership_id)));
 const dealerNames=new Map<string,string>();
 if(itUser&&recentDealerIds.length){
  const {data,error}=await supabase.from("dealerships").select("id,name").in("id",recentDealerIds);
  if(error)throw new Error("Could not load recent campaign dealerships.");
  for(const dealer of data??[])dealerNames.set(dealer.id,dealer.name);
 }else if(!itUser&&membership.dealerships?.name){dealerNames.set(id,membership.dealerships.name);}
 // Per-campaign lifetime totals, constrained to the authorized recent campaign and its tenant.
 const recentIds=recent.map(c=>c.id);
 const recentTenants=Array.from(new Set(recent.map(c=>c.dealership_id)));
 const [configs,batches,links]=await Promise.all([
  recent.length?supabase.from("campaign_draft_configs").select("campaign_id,dealership_id,configuration").in("campaign_id",recentIds).in("dealership_id",recentTenants):Promise.resolve({data:[],error:null}),
  recent.length?supabase.from("campaign_recipient_batches").select("campaign_id,dealership_id,eligible_records").in("campaign_id",recentIds).in("dealership_id",recentTenants):Promise.resolve({data:[],error:null}),
  recent.length?supabase.from("voice_campaign_links").select("campaign_id,dealership_id,sarvam_campaign_id,agent_id").in("campaign_id",recentIds).in("dealership_id",recentTenants):Promise.resolve({data:[],error:null})
 ]);
 const recentDetails=new Map(await Promise.all(recent.map(async c=>{
  const match=<T extends {campaign_id:string;dealership_id:string}>(r:{data:T[]|null;error:unknown})=>{
   const rows=(r.data??[]).filter(row=>row.campaign_id===c.id&&row.dealership_id===c.dealership_id);
   return {data:!r.error&&rows.length===1?rows[0]:null,error:r.error||rows.length>1};
  };
  const config=match(configs),batch=match(batches),link=match(links);
  const setup=config.data?.configuration as {agent_label?:string}|null|undefined;
  const agentId=link.data?.agent_id||setup?.agent_label||"";
  const agent=agentId==="Conversatio-95f7d6e8-61a2"?"Kajal":agentId||"Not configured";
  let calls:number|null=null,answered:number|null=null;
  if(!link.error){
   if(!link.data?.sarvam_campaign_id){calls=0;answered=0;}
   else{
    const [total,connected]=await Promise.all([
     supabase.from("voice_call_records").select("id",{count:"exact",head:true}).eq("dealership_id",c.dealership_id).eq("sarvam_campaign_id",link.data.sarvam_campaign_id),
     supabase.from("voice_call_records").select("id",{count:"exact",head:true}).eq("dealership_id",c.dealership_id).eq("sarvam_campaign_id",link.data.sarvam_campaign_id).eq("status","answered")
    ]);
    if(!total.error)calls=total.count;
    if(!connected.error)answered=connected.count;
   }
  }
  return [c.id,{agent:config.error&&!link.data?.agent_id?"Unavailable":agent,type:batch.data||link.data?"Outbound":"—",contacts:batch.error?null:batch.data?.eligible_records??null,calls,answerRate:calls!==null&&calls>0&&answered!==null?(100*answered/calls).toFixed(1).replace(/\.0$/,"")+"%":"—",unavailable:!!(config.error||batch.error||link.error)||calls===null||answered===null}] as const;
 })));
 const now=Date.now();
 const lifecycle=(c:Campaign)=>{const l=lifecycleRows.launches.get(c.id),s=lifecycleRows.configs.get(c.id);return {schedule:s?.dealership_id===c.dealership_id?s.schedule:undefined,launched:l?.dealership_id===c.dealership_id&&!!l.sarvam_campaign_id&&["cohort_submitted","cohort_completed"].includes(l.state),launchState:l?.dealership_id===c.dealership_id?l.state:undefined,historical:c.historical_read_only,now};};
 const display=(c:Campaign)=>{const l=lifecycleRows.launches.get(c.id);return campaignDisplayStatus(c.status,l?.dealership_id===c.dealership_id?l.provider_status:undefined,lifecycle(c));};
 const campaignHref=(c:Campaign)=>c.historical_read_only?"/reports":"/campaigns/"+c.id+(display(c)==="Active"?"/progress":"/outbound");
 const statusCounts=new Map<string,number>();
 for(const campaign of lifecycleRows.campaigns){const status=display(campaign);statusCounts.set(status,(statusCounts.get(status)??0)+1);}
 const countStatus=(status:string)=>statusCounts.get(status)??0;
 const imports=(recentImports.data??[]) as ImportBatch[];
 const records=periodCampaigns.data??[];
 const first=chartFrom||(records.length?localDate(records[0].created_at):today);
 const days=Math.max(1,Math.round((Date.parse(chartTo+"T00:00:00Z")-Date.parse(first+"T00:00:00Z"))/86400000)+1);
 const bucketSize=Math.max(1,Math.ceil(days/60));
 const counts=new Map<string,number>();
 for(const record of records){const key=localDate(record.created_at);counts.set(key,(counts.get(key)??0)+1);}
 const label=(key:string)=>new Date(key+"T00:00:00Z").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:days>365?"numeric":undefined,timeZone:"UTC"});
 const daily=Array.from({length:Math.ceil(days/bucketSize)},(_,i)=>{
  const key=shift(first,i*bucketSize),end=shift(first,Math.min(days-1,(i+1)*bucketSize-1));
  let count=0;for(let j=i*bucketSize;j<Math.min(days,(i+1)*bucketSize);j++)count+=counts.get(shift(first,j))??0;
  return {key,label:key===end?label(key):label(key)+" – "+label(end),count};
 });
 const importHref=(x:ImportBatch)=>{
  const campaignId=/^campaign-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.csv$/i.exec(x.filename)?.[1];
  const query=new URLSearchParams();
  if(itUser)query.set("dealer",x.dealership_id);
  if(campaignId)query.set("campaign",campaignId);
  return "/customers"+(query.size?"?"+query.toString():"");
 };
 const activity=[...activityCampaigns.map(c=>({key:"c-"+c.id,href:campaignHref(c),title:"Campaign · "+display(c),detail:c.name,at:c.created_at,icon:"◫",tone:"campaign-"+display(c).toLowerCase()})),...imports.map(x=>({key:"i-"+x.id,href:importHref(x),title:"Customer list imported",detail:x.filename+" · "+x.imported_rows+" new",at:x.created_at,icon:"⇧",tone:"blue"}))].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,12);
 const dealerList:{id:string;name:string}[]=itUser?await (async()=>{const result=await supabase.from("dealerships").select("id,name").order("name").limit(500);if(result.error)throw Error("Unable to load dealerships.");return result.data??[];})():[{id,name:membership.dealerships?.name??"Your dealership"}];
 const dealershipCampaigns=dealerList.map(d=>({id:d.id,name:d.name,total:0,running:0,ended:0,pending:0}));
 const campaignByDealer=new Map(dealershipCampaigns.map(d=>[d.id,d]));
 for(const campaign of lifecycleRows.campaigns){const row=campaignByDealer.get(campaign.dealership_id);if(!row)continue;row.total++;const status=display(campaign);if(status==="Active")row.running++;else if(status==="Ended")row.ended++;else if(status==="Pending")row.pending++;}
 const callOutcomes:{dealershipId:string;status:string}[]=[];
 for(let offset=0;;offset+=500){let q=supabase.from("voice_call_records").select("dealership_id,status");if(!itUser)q=q.eq("dealership_id",id);const result=await q.order("id").range(offset,offset+499);if(result.error)throw Error("Unable to load call outcomes.");callOutcomes.push(...(result.data??[]).map(r=>({dealershipId:r.dealership_id,status:r.status??"other"})));if((result.data??[]).length<500)break;}
 const appointmentRows:{id:string;dealershipId:string;at:string;customer:string;status:string;mobile:string;purpose:string;bookingReference:string|null}[]=[];
 for(let offset=0;;offset+=500){let q=supabase.from("crm_appointments").select("id,dealership_id,appointment_at,customer_name,status,mobile,purpose,booking_reference");if(!itUser)q=q.eq("dealership_id",id);const result=await q.order("appointment_at",{ascending:false}).range(offset,offset+499);if(result.error)throw Error("Unable to load appointment calendar.");appointmentRows.push(...(result.data??[]).filter(r=>r.appointment_at).map(r=>({id:r.id,dealershipId:r.dealership_id,at:r.appointment_at,customer:r.customer_name??"Customer",status:r.status??"",mobile:r.mobile??"",purpose:r.purpose??"",bookingReference:r.booking_reference??null})));if((result.data??[]).length<500)break;}
 const hour=Number(new Intl.DateTimeFormat("en-GB",{hour:"numeric",hour12:false,timeZone:"Asia/Kolkata"}).format(new Date()));
 const greeting=hour<12?"Good Morning":hour<17?"Good Afternoon":"Good Evening";
 const metrics=[{name:"Total Customers",value:String(customerCount.count??0),note:itUser?"All dealerships":"Dealership records",icon:"♙",tone:"blue"},
 {name:"Total Campaigns",value:String(campaignCount.count??0),note:"All campaign states",icon:"◫",tone:"mint"},
 {name:"Active Campaigns",value:String(countStatus("Active")),note:"Active",icon:"▶",tone:"violet"},
 {name:"Ended Campaigns",value:String(countStatus("Ended")),note:"Ended",icon:"✓",tone:"mint"},
 {name:"Pending Campaigns",value:String(countStatus("Pending")),note:"Waiting to start",icon:"◷",tone:"amber"},
 {name:"Total Calls",value:String(callCount.count??0),note:String(answeredCount.count??0)+" answered",icon:"◕",tone:"blue"}];
 return {greeting,userName,canCreate,dealershipCampaigns,callOutcomes,appointmentRows,chartPeriod,params,today,daily,days,periodCampaignCount:(periodCampaigns.data??[]).length,chartInvalid,recent,recentDetails:[...recentDetails],dealerNames:[...dealerNames],displayEntries:recent.map(c=>[c.id,display(c)] as const),hrefEntries:recent.map(c=>[c.id,campaignHref(c)] as const),activity,transitionTimes:lifecycleRows.campaigns.flatMap(c=>campaignTransitionTimes(lifecycle(c)))};
}

"use client";
import {AnimatePresence} from "motion/react";
import {AnimatedOverlay} from "@/components/motion/animated-overlay";
import {saveCustomerQuickAction} from "./quick-actions";
import {ArtworkImage} from "@/components/artwork-image";
import {EmptyState} from "@/components/empty-state";
import {RobotSummaryIcon} from "@/components/robot-summary-icon";
import {Pagination} from "@/components/pagination";
import {OperationProgress,downloadWithProgress} from "@/components/motion/operation-progress";
import {LoadingLink} from "@/components/loading-link";
import {useEffect,useRef,useState,useTransition,useId,type ReactNode} from "react";
import {createPortal} from "react-dom";
import "./customers-reference.css";
import {usePortalRouter as useRouter} from "@/components/portal-data";
import {createBrowserSupabase} from "@/lib/supabase/browser";
import {CustomerImport} from "./customer-import";
import {callStatusBadgeColor} from "@/lib/call-status-badge";
import {reportCategoryColor} from "@/lib/report-fields";
import {serviceDueTone,customerOutcomeTone} from "@/lib/customer-card-presentation";


/** Five original characters from the user-supplied Customers reference artwork.
 * The supplied sprite is order: header, total, active, contacted, follow-up.
 * Fall back to the existing robot image until the new sprite is available.
 */
function CustomerReferenceArtwork({index,fallback}:{index:number;fallback:ReactNode}){
 const [failed,setFailed]=useState(false);
 if(failed)return <>{fallback}</>;
 return <span className="customers-ref-robot-crop" aria-hidden="true">
  <img src={"/assets/robot-icons/"+(["welcome-team","contacts","audience","phone-call","task-schedule"][index]??"contacts")+".png"}
   alt="" draggable={false} onError={()=>setFailed(true)}
   style={{objectFit:"contain"}}/>
 </span>;
}

function CustomerCallStatus({customer:c}:{customer:CustomerRow}){
 const status=c.lastCallStatus;
 const label=status==="answered"?(c.lastOutcome||"Outcome Unclassified"):status?outcomeLabel(status):c.attempts?"Outcome Unknown":"Not Attempted";
 const category=c.lastOutcome??"";
 const color=status==="answered"&&/^customer requested hang[ -]?up$/i.test(category)?"#C46B32":status==="answered"&&/^outcome unclassified$/i.test(category)?"#7563C8":status==="answered"&&/^(complete|incomplete) conversation$/i.test(category)?"#087F8C":status?reportCategoryColor(status,category)||callStatusBadgeColor(status):"#64748b";
 return <span className="customers-consent-tag" style={{background:color,color:"#fff",whiteSpace:"normal",textAlign:"center"}} title="Latest recorded call outcome; not calling permission">{label}</span>;
}
export type CustomerRow={id:string;dealership_id?:string;name:string;mobile:string|null;consent_status:string;do_not_call:boolean;created_at:string;source:string;staffRemarksAvailable?:boolean;staffRemarks?:{body:string;createdAt:string}[];contactStatus?:"Contacted"|"Not Connected"|"Not Attempted";lastContacted?:string|null;campaign?:string|null;dealership?:string|null;vehicleModel?:string|null;registration?:string|null;lastService?:string|null;serviceDue?:string|null;serviceType?:string|null;mileage?:string|null;warranty?:string|null;address?:string|null;remarks?:string|null;lastOutcome?:string|null;lastCallStatus?:string|null;attempts?:number;followup?:string|null;followupStatus?:string|null;callHistory?:{date:string|null;status:string;duration:number|null;outcome:string|null}[]};
type Props={metrics:{total:number|null;active:number|null;contacted:number;followup:number|null};customers:CustomerRow[];count:number;page:number;pageSize:number;query:string;status:string;period:string;summary:string;canManage:boolean;dealershipId:string;campaigns:{id:string;name:string;dealership_id:string}[];dealerships:{id:string;name:string}[];campaignFilter:string;dealerFilter:string;it:boolean};
const formatNumber=(n:number)=>new Intl.NumberFormat("en-IN").format(n);
function Icon({name,size=18}:{name:string;size?:number}){
 const common={width:size,height:size,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.9,strokeLinecap:"round" as const,strokeLinejoin:"round" as const};
 const paths:Record<string,React.ReactNode>={
 users:<><circle cx="8" cy="8" r="3"/><path d="M1.5 20v-2c0-3 2.5-5.2 6.5-5.2s6.5 2.2 6.5 5.2v2M16 5a3.2 3.2 0 0 1 0 6.4M17 13.5c3.3.4 5 2.1 5 5V20"/></>,
 phone:<path d="M5 2.5h4l1 5-2.5 2c1.4 3 3.7 5.3 6.8 6.8l2-2.5 5 1v4c0 1.4-1.4 2.3-2.7 2.2C9.2 20.4 3.6 14.8 2.8 5.2 2.7 3.9 4 2.5z"/>,
 check:<><circle cx="12" cy="12" r="9"/><path d="m7.5 12 3 3 6-6"/></>,
 clock:<><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/></>,
 upload:<><path d="M12 16V3m-5 5 5-5 5 5"/><path d="M4 15v5h16v-5"/></>,
 plus:<path d="M12 4v16M4 12h16"/>,
 search:<><circle cx="11" cy="11" r="7"/><path d="m16 16 4 4"/></>,
 refresh:<><path d="M20 7a8 8 0 0 0-14-2L4 7"/><path d="M4 3v4h4M4 17a8 8 0 0 0 14 2l2-2M20 21v-4h-4"/></>,
 download:<><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></>,
 list:<><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></>,
 grid:<><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
 eye:<><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></>,
 edit:<><path d="m4 16 12-12 4 4-12 12-5 1zM14 6l4 4"/></>,
 trash:<><path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 10v7M14 10v7"/></>,
 calendar:<><rect x="3" y="5" width="18" height="17" rx="2"/><path d="M7 2v6M17 2v6M3 10h18"/></>,
 car:<><path d="m5 11 2-6h10l2 6M3 11h18v8H3zM5 19v2m14-2v2M7 15h2m6 0h2"/></>,
 outgoing:<><path d="M5 3h4l1 5-2 2c1.5 3 3.5 5 6.5 6.5l2-2 5 1v4c0 1-1 2-2.5 2C9 20 4 15 3 5c0-1 1-2 2-2Z"/><path d="M15 3h6v6m0-6-8 8"/></>,
 wrench:<path d="M14 6a6 6 0 0 0-8 8l-4 4 4 4 9-9a6 6 0 0 0 6-8l-4 4-3-3Z"/>,
 followup:<><rect x="3" y="5" width="18" height="17" rx="2"/><path d="M7 2v6M17 2v6M3 10h18m-13 6 3 3 5-6"/></>,
 chevron:<path d="m9 5 7 7-7 7"/>,
 info:<><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/></>
 };return <svg {...common} aria-hidden="true">{paths[name]??paths.info}</svg>;
}
function CustomerArtwork({kind}:{kind:string}){
 const id=useId().replace(/:/g,""),g=(name:string)=>"url(#"+id+name+")";
 const person=(x:number,y:number,scale:number,color:string)=> <g transform={`translate(${x} ${y}) scale(${scale})`}><path d="M-31 53Q-30 24 0 24T31 53Z" fill={g(color)}/><path d="m-11 27 11 17 11-17" fill="#fff"/><path d="m0 36-4 13 4 6 4-6z" fill="#e44b55"/><ellipse cy="5" rx="20" ry="24" fill={g("skin")}/><path d="M-21 3Q-26-27 0-25q26 0 21 28L10-10Q-4 4-21 3" fill={g("hair")}/><ellipse cx="-7" cy="6" rx="2" ry="3" fill="#362c32"/><ellipse cx="7" cy="6" rx="2" ry="3" fill="#362c32"/><path d="M-7 16Q0 22 7 16" fill="#aa5350"/></g>;
 return <svg className={"customer-art customer-art-"+kind} viewBox={kind==="hero"?"0 0 260 140":"0 0 160 130"} aria-hidden="true">
 <defs>
 {([["blue","#a9d6ff","#4388ef","#1946a8"],["green","#e0ff9c","#77c943","#2d8b30"],["orange","#fff0a1","#ffa72b","#e57410"],["red","#ffb0a1","#ff5053","#bc192d"],["paper","#fff","#eef5ff","#b6d0ef"],["navy","#768eae","#38567f","#172941"],["skin","#ffe9d3","#f4ba91","#ca805d"],["hair","#95604d","#5b362d","#2d2229"]] as const).map(([name,a,b,c])=><linearGradient key={name} id={id+name} x1="0" y1="0" x2=".9" y2="1"><stop stopColor={a}/><stop offset=".48" stopColor={b}/><stop offset="1" stopColor={c}/></linearGradient>)}
 </defs>
 {kind==="hero"?<><ellipse cx="135" cy="132" rx="111" ry="7" fill="#8badd3" opacity=".16"/><g transform="translate(18 8) rotate(-8 65 65)"><ellipse cx="15" cy="106" rx="10" ry="28" fill={g("green")} transform="rotate(-45 15 106)"/><rect x="30" y="12" width="103" height="118" rx="13" fill={g("blue")}/><rect x="38" y="20" width="87" height="101" rx="9" fill={g("paper")}/><rect x="62" y="6" width="40" height="15" rx="6" fill={g("orange")}/>{[42,67,92].map((y,i)=><g key={y}>{person(54,y,.27,i===1?"red":"blue")}<path d={`M70 ${y}h40m-40 7h29`} stroke="#a6b6d3" strokeWidth="4" strokeLinecap="round"/></g>)}<circle cx="120" cy="37" r="11" fill={g("green")}/><path d="m115 37 4 4 7-8" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round"/></g>{person(190,46,1.48,"paper")}<g transform="rotate(-12 190 102)"><rect x="158" y="79" width="55" height="48" rx="5" fill={g("navy")}/><circle cx="185" cy="102" r="3" fill="#a0b3d0"/><ellipse cx="160" cy="105" rx="7" ry="12" fill={g("skin")}/></g><path d="m236 38 8-10m-4 24 13-3m-15 14 12 4" stroke="#4388ef" strokeWidth="4" strokeLinecap="round"/></>:<><ellipse cx="80" cy="117" rx="59" ry="7" fill="#607da9" opacity=".14"/>
 {kind==="total"?<>{person(38,59,.79,"orange")}{person(122,59,.79,"navy")}{person(80,45,1.23,"blue")}</>:kind==="active"?<>{[35,60,85,110].map((x,i)=><rect key={x} x={x} y={95-i*17} width="20" height={18+i*17} rx="4" fill={g("blue")}/>)}<path d="m25 70 33-32 22 11 42-39" fill="none" stroke={g("red")} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/><path d="m109 8 20-3-3 21" fill={g("red")}/></>:kind==="contacted"?<><path d="M42 24q-12-4-18 10-5 19 19 49 29 30 48 26 15-3 14-15l-15-20q-5-4-12 1l-7 8Q51 73 43 53l9-7q6-6 2-12Z" fill={g("green")}/><path d="M83 25q26 3 32 30M84 40q15 3 17 18" fill="none" stroke={g("green")} strokeWidth="7" strokeLinecap="round"/></>:kind==="followup"?<><rect x="29" y="24" width="102" height="88" rx="14" fill={g("orange")}/><rect x="36" y="45" width="88" height="59" rx="7" fill={g("paper")}/>{[51,80,109].map(x=><rect key={x} x={x-5} y="14" width="10" height="24" rx="5" fill={g("orange")}/>)}<path d="m58 73 15 15 29-34" stroke={g("orange")} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" fill="none"/></>:<><ellipse cx="29" cy="94" rx="12" ry="29" fill={g("green")} transform="rotate(-40 29 94)"/><ellipse cx="36" cy="105" rx="10" ry="23" fill={g("green")} transform="rotate(-70 36 105)"/><g transform="rotate(-9 70 63)"><rect x="39" y="16" width="86" height="99" rx="13" fill={g("blue")}/>{[35,53,71,89].map(y=><path key={y} d={`M46 ${y}q-22-10-15 6h15`} fill="none" stroke="#dce8ff" strokeWidth="5" strokeLinecap="round"/>)}<circle cx="83" cy="47" r="12" fill="#fff"/><path d="M61 83v-6a22 22 0 0 1 44 0v6Z" fill="#fff"/></g><path d="m122 92 22 22" stroke={g("navy")} strokeWidth="12" strokeLinecap="round"/><circle cx="113" cy="77" r="24" fill="#c6ecff" fillOpacity=".88" stroke={g("red")} strokeWidth="8"/><path d="m129 25 5-10m3 19 11-5" stroke="#ff5053" strokeWidth="4" strokeLinecap="round"/></>}</>}
 </svg>;
}
function CustomerEmpty({action}:{action:ReactNode}){return <div className="customers-illustrated-empty"><ArtworkImage name="customers-empty" fallback={<CustomerArtwork kind="empty"/>}/><h3>No customers found</h3><p>Add a customer or adjust your filters to see records here.</p>{action}</div>}
const safeDate=(date:string)=>new Date(date).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric",timeZone:"Asia/Kolkata"});
const outcomeLabel=(v:string|null|undefined)=>v?v.replace(/_/g," ").toLowerCase().replace(/\b\w/g,s=>s.toUpperCase()):"—";
const csvEscape=(raw:string)=>{const s=/^[\s]*[=+\-@\t\r]/.test(raw)?"'"+raw:raw;return '"'+s.replace(/"/g,'""')+'"';};
export function CustomersDirectory(initial:Props){
 const [data,setData]=useState(initial);
 const {metrics,customers,count,page,pageSize,query,status,period,summary,canManage,dealershipId,campaigns,dealerships,campaignFilter,dealerFilter,it}=data;
 const [filterPending,setFilterPending]=useState(false),[selectedSummary,setSelectedSummary]=useState(initial.summary);
 const filterRequest=useRef<AbortController|null>(null),requestVersion=useRef(0);
 const pageCache=useRef(new Map<string,{data:Props;at:number}>());
 useEffect(()=>{if(filterRequest.current&&!filterRequest.current.signal.aborted)return;requestVersion.current++;pageCache.current.clear();setData(initial);setSelectedSummary(initial.summary);setFilterPending(false);},[initial]);
 useEffect(()=>()=>filterRequest.current?.abort(),[]);
 const router=useRouter();const [term,setTerm]=useState(query),[showUpload,setShowUpload]=useState(false),[showAdd,setShowAdd]=useState(false),[details,setDetails]=useState<CustomerRow|null>(null),[name,setName]=useState(""),[phone,setPhone]=useState(""),[error,setError]=useState(""),[success,setSuccess]=useState(""),[pending,startTransition]=useTransition(),[grid,setGrid]=useState(false);
 const modalBodyRef=useRef<HTMLDivElement>(null);
 const [quick,setQuick]=useState<{customer:CustomerRow;kind:"callback"|"remark"}|null>(null);
 const [quickError,setQuickError]=useState("");
 const pages=Math.max(1,Math.ceil(count/pageSize));
 const from=count===0?0:(page-1)*pageSize+1,to=Math.min(page*pageSize,count);
 const pathname=(params:{page?:number;query?:string;status?:string;period?:string;campaign?:string;dealer?:string;summary?:string})=>{const p=new URLSearchParams();const searchValue=params.query??query;const pg=params.page??1;if(searchValue)p.set("q",searchValue);const campaign=params.campaign??campaignFilter,dealer=params.dealer??dealerFilter;if(campaign!=="all")p.set("campaign",campaign);if(dealer!=="all")p.set("dealer",dealer);const sum=params.summary??summary;if(sum!=="all")p.set("summary",sum);if(pg>1)p.set("page",String(pg));return "/customers"+(p.size?"?"+p.toString():"");};
 const navigate=async(params:{page?:number;query?:string;status?:string;period?:string;campaign?:string;dealer?:string;summary?:string},replace=false)=>{
  const href=pathname({...params,summary:params.summary??selectedSummary});
  const key=href.split("?")[1]??"";
  const version=++requestVersion.current;
  filterRequest.current?.abort();
  const controller=new AbortController();filterRequest.current=controller;
  setSelectedSummary(params.summary??selectedSummary);setError("");
  const cached=pageCache.current.get(key);
  if(cached&&Date.now()-cached.at<15000){filterRequest.current=null;setData(cached.data);setSelectedSummary(cached.data.summary);setFilterPending(false);if(replace)window.history.replaceState(null,"",href);else window.history.pushState(null,"",href);return;}
  setFilterPending(true);
  try{
   const response=await fetch("/api/customers/page-data?"+key,{cache:"no-store",signal:controller.signal});
   if(!response.ok)throw Error("Unable to load customer records. Please retry.");
   const result:Props=await response.json();
   if(version!==requestVersion.current)return;
   if(pageCache.current.size>=20)pageCache.current.delete(pageCache.current.keys().next().value!);
   pageCache.current.set(key,{data:result,at:Date.now()});setData(result);setSelectedSummary(result.summary);
   if(replace)window.history.replaceState(null,"",href);else window.history.pushState(null,"",href);
  }catch(e){if(version===requestVersion.current&&!controller.signal.aborted){setSelectedSummary(summary);setError(e instanceof Error?e.message:"Unable to load customers.");}}
  finally{if(version===requestVersion.current){filterRequest.current=null;setFilterPending(false);}}
 };
 useEffect(()=>{
  if(term.trim()===query)return;
  const timer=window.setTimeout(()=>void navigate({query:term.trim(),page:1},true),350);
  return ()=>window.clearTimeout(timer);
 },[term,query]);
 useEffect(()=>{
  const restore=()=>{const p=new URLSearchParams(window.location.search);setTerm(p.get("q")??"");void navigate({query:p.get("q")??"",page:Number(p.get("page")??1),campaign:p.get("campaign")??"all",dealer:p.get("dealer")??"all",summary:p.get("summary")??"all"},true);};
  window.addEventListener("popstate",restore);return()=>window.removeEventListener("popstate",restore);
 },[data,selectedSummary]);
 const exportSingle=(rows:CustomerRow[])=>{const csv=["Name,Phone Number,Dealership,Vehicle Model,Registration Number,Campaign,Contact Status,Consent Status,Do Not Call,Last Call Outcome,Call Attempts,Last Contacted,Next Follow-up,Service Due,Last Service,Remarks,Source,Created At",...rows.map(c=>[c.name,c.mobile??"",c.dealership??"",c.vehicleModel??"",c.registration??"",c.campaign??"",c.contactStatus??"",c.consent_status,c.do_not_call?"Yes":"No",c.lastOutcome??"",c.attempts??"",c.lastContacted??"",c.followup??"",c.serviceType??"",c.serviceDue??"",c.lastService??"",c.remarks??"",c.source,c.created_at].map(v=>csvEscape(String(v))).join(","))].join("\r\n");const file=new Blob([csv],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(file);const a=document.createElement("a");a.href=url;a.download="frontier-customers-page-"+page+".csv";a.click();URL.revokeObjectURL(url);};
 const [exporting,setExporting]=useState(false),[exportProgress,setExportProgress]=useState<number|undefined>(undefined);
 // Mount the details dialog at the document root, not inside the scrollable
 // Customers directory (whose containing blocks can shift a fixed overlay).
 useEffect(()=>{
  if(!details)return;
  const previousOverflow=document.body.style.overflow;
  document.body.style.overflow="hidden";
  modalBodyRef.current?.scrollTo({top:0,left:0});
  const closeOnEscape=(event:KeyboardEvent)=>{if(event.key==="Escape")setDetails(null);};
  document.addEventListener("keydown",closeOnEscape);
  return ()=>{document.body.style.overflow=previousOverflow;document.removeEventListener("keydown",closeOnEscape);};
 },[details?.id]);
 const exportRows=async()=>{setExporting(true);setExportProgress(undefined);setError("");try{const queryString=pathname({query:term.trim(),page:1,summary:selectedSummary}).split("?")[1]??"";const response=await fetch("/api/customers/export?"+queryString,{cache:"no-store"});if(!response.ok)throw Error("Unable to export customer records.");const file=await downloadWithProgress(response,setExportProgress);const url=URL.createObjectURL(file);const a=document.createElement("a");a.href=url;a.download="frontier-customers.csv";a.click();URL.revokeObjectURL(url);}catch(e){setError(e instanceof Error?e.message:"Export failed.");}finally{setExporting(false);setExportProgress(undefined);}};

 const dateTime=(v?:string|null)=>v?new Date(v).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"}):"—";
 const openQuick=(customer:CustomerRow,kind:"callback"|"remark")=>{setQuickError("");setQuick({customer,kind});};
 const submitQuick=(form:FormData)=>{setQuickError("");startTransition(async()=>{const result=await saveCustomerQuickAction(form);if(result.error)setQuickError(result.error);else{setSuccess(quick?.kind==="remark"?"Remark saved.":"Follow-up request saved. No call initiated.");setQuick(null);pageCache.current.clear();router.refresh();}});};
 const copyPhone=async(c:CustomerRow)=>{try{if(!c.mobile)return;await navigator.clipboard.writeText(c.mobile);setSuccess("Phone number copied.");}catch{setSuccess("Clipboard unavailable.");}};
 const saveCustomer=()=>{setError("");const cleaned=name.trim();const mobile=phone.trim().replace(/[(). -]/g,"");if(cleaned.length<2||cleaned.length>150){setError("Enter a customer name between 2 and 150 characters.");return;}if(!/^\+?[1-9]\d{7,14}$/.test(mobile)){setError("Enter a valid phone number including country code when needed.");return;}startTransition(async()=>{const db=createBrowserSupabase();const {data,error:e}=await db.rpc("import_dealership_customers",{p_dealership_id:dealershipId,p_filename:"manual-entry.csv",p_records:[{name:cleaned,mobile,source_fields:{entry_type:"Manual"}}]});if(e){setError(e.message);return;}setShowAdd(false);setName("");setPhone("");setSuccess(data.imported_rows===1?"Customer added. Calling consent remains unverified.":data.matched_rows===1?"That customer already exists; no duplicate was added.":"Customer import completed.");router.refresh();});};
 const cards=[{label:"Total Customers",value:metrics.total===null?"—":formatNumber(metrics.total),icon:"users",tone:"blue",note:"Dealership records"},{label:"Active Customers",value:metrics.active===null?"—":formatNumber(metrics.active),icon:"phone",tone:"green",note:"Verified consent, not DNC"},{label:"Contacted",value:formatNumber(metrics.contacted),icon:"check",tone:"purple",note:"Unique answered customers"},{label:"Pending Follow-up",value:metrics.followup===null?"—":formatNumber(metrics.followup),icon:"clock",tone:"orange",note:"Open callbacks"}];
 return <div className="customers-reference">
  <header className="customers-ref-header"><div className="customers-header-heading"><span className="customers-heading-icon customers-reference-heading-art"><span className="customers-original-heading-robot" aria-hidden="true"/></span><div><h1>Customers</h1><p>Manage your customer database and view complete details</p></div></div><div className="customers-heading-actions">{canManage&&<><button className="customers-button-outline" onClick={()=>{setShowUpload(true);setSuccess("");}} type="button"><Icon name="upload" size={15}/> Upload Customers</button><button className="customers-button-primary" onClick={()=>{setShowAdd(true);setError("");}} type="button"><Icon name="plus" size={17}/> Add Customer</button></>}</div></header>
  <div className="customers-stats">{cards.map((c,i)=>{const key=["all","active","contacted","followup"][i];const active=selectedSummary===key;return <button type="button" aria-pressed={active} aria-busy={filterPending&&active} aria-label={"Filter customers: "+c.label} onClick={()=>navigate({summary:key,page:1})} className={"customers-stat customers-tone-"+c.tone+" unified-summary-card"+(active?" unified-summary-selected":"")} key={c.label}><span className="customers-stat-icon"><CustomerReferenceArtwork index={i+1} fallback={<RobotSummaryIcon kind={key==="all"?"customers":key==="active"?"voice":key==="contacted"?"phone":"schedule"}/>}/></span><div><span>{c.label}</span><strong>{c.value}</strong>{filterPending&&active&&<small role="status">Loading…</small>}</div></button>;})}</div>
  {showUpload&&canManage&&<CustomerImport dealershipId={dealershipId} onClose={()=>setShowUpload(false)}/>}
  {success&&<p role="status" className="customers-ref-notice">{success}</p>}
  <section className="customers-list-panel"><header className="customers-table-header"><div className="customers-list-title"><h2><Icon name="users" size={18}/> Customer List</h2></div>
  <div className="customers-toolbar"><div role="search" className="customers-search"><Icon name="search" size={17}/><input type="search" value={term} onChange={e=>setTerm(e.target.value)} aria-label="Search customer name or phone number" placeholder="Search customers..." autoComplete="off"/></div>
   <div className="customers-table-actions"><button type="button" className="customers-export" onClick={exportRows} disabled={exporting||filterPending}><Icon name="download" size={15}/> {exporting?"Exporting…":"Export"}</button><select aria-label="Filter campaign" value={campaignFilter} onChange={e=>navigate({campaign:e.target.value,page:1})}><option value="all">All Campaigns</option>{campaigns.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><select aria-label="Filter dealership" value={dealerFilter} disabled={!it} onChange={e=>navigate({dealer:e.target.value,campaign:"all",page:1})}><option value="all">{it?"All Dealerships":dealerships[0]?.name??"Assigned Dealership"}</option>{it&&dealerships.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select><div className="customers-view-group"><button type="button" aria-label="List view" aria-pressed={!grid} className={!grid?"active":""} onClick={()=>setGrid(false)}><Icon name="list" size={16}/></button><button type="button" aria-label="Grid view" aria-pressed={grid} className={grid?"active":""} onClick={()=>setGrid(true)}><Icon name="grid" size={16}/></button></div></div>
  </div></header>
  {exporting&&<OperationProgress label="Preparing customer export" value={exportProgress}/>}
  {grid?<div className="customers-card-grid">{customers.map((c,i)=><article key={c.id} className="customers-mini-card customer-rich-card"><header className="customer-card-head"><span className={"customers-mini-avatar customers-list-avatar color-"+(i%5)}>{c.name[0]?.toUpperCase()??"?"}</span><div className="customer-card-identity"><strong>{c.name}</strong><small>{c.mobile??"Phone unavailable"}</small></div><button className="customer-card-view" type="button" aria-label={"View details for "+c.name} onClick={()=>setDetails(c)}><Icon name="eye" size={15}/> View</button><details className="customer-card-menu"><summary aria-label={"Quick actions for "+c.name}>⋮</summary><div>{[{label:"View Customer Details",fn:()=>setDetails(c)},{label:"Copy Phone Number",fn:()=>void copyPhone(c),disabled:!c.mobile},{label:"View Call History",fn:()=>{setDetails(c);window.setTimeout(()=>document.getElementById("customer-recent-calls")?.scrollIntoView({block:"start"}),100);}},{label:"Schedule Follow-up",fn:()=>openQuick(c,"callback"),disabled:!canManage||c.do_not_call||c.consent_status!=="verified"},{label:"Add Remarks",fn:()=>openQuick(c,"remark"),disabled:!canManage||!c.staffRemarksAvailable},{label:"Export Customer Details",fn:()=>exportSingle([c])}].map(a=><button key={a.label} type="button" disabled={a.disabled} onClick={e=>{e.currentTarget.closest("details")?.removeAttribute("open");a.fn();}}>{a.label}</button>)}</div></details></header><div className="customer-card-vehicle"><div className="customer-card-vehicle-heading"><small className="customer-card-label customer-card-label-vehicle"><Icon name="car" size={15}/> Vehicle</small><CustomerCallStatus customer={c}/></div><strong>{c.vehicleModel??"—"}</strong><small>{c.registration??"—"}</small></div><div className="customer-card-metrics"><div className={"customer-card-outcome tone-"+customerOutcomeTone(c.lastOutcome)}><small className="customer-card-label"><Icon name="phone" size={13}/> Last Outcome</small><strong>{outcomeLabel(c.lastOutcome)}</strong></div><div className="customer-card-attempts"><small className="customer-card-label"><Icon name="outgoing" size={13}/> Attempts</small><strong>{c.attempts??"—"}</strong></div><div className="customer-card-contacted"><small className="customer-card-label"><Icon name="calendar" size={13}/> Last Contacted (IST)</small><strong>{dateTime(c.lastContacted)}</strong></div><div className={"customer-card-due tone-"+serviceDueTone(c.serviceDue)}><small className="customer-card-label"><Icon name="wrench" size={13}/> Service Due</small><strong>{c.serviceDue??"—"}</strong></div></div><div className="customer-card-line customer-card-followup"><small className="customer-card-label"><Icon name="wrench" size={15}/> Service Type</small><strong>{c.serviceType||"—"}</strong></div></article>)}{!customers.length&&<CustomerEmpty action={canManage&&!query&&campaignFilter==="all"&&dealerFilter==="all"?<button type="button" onClick={()=>{setShowAdd(true);setError("");}}><Icon name="plus" size={17}/> Add Customer</button>:<button type="button" onClick={()=>{setTerm("");navigate({query:"",campaign:"all",dealer:"all",page:1});}}>{filterPending?"Clearing…":"Clear filters"}</button>}/>}</div>:
   <div className="tablewrap"><table className="customers-data-table customers-records-table"><thead><tr><th scope="col" className="customers-identity-heading"><span>Customer</span></th><th>Vehicle</th><th>Contact Status</th><th>Last Call Outcome</th><th>Attempts</th><th>Service Type</th><th>Campaign</th><th>Last Contacted</th><th>Actions</th></tr></thead><tbody>{customers.map((c,i)=><tr key={c.id}><td><div className="customers-name-cell"><span className={"customers-list-avatar color-"+(i%5)}>{c.name.trim().charAt(0).toUpperCase()}</span><div className="customer-cell-stack"><strong>{c.name}</strong><small>{c.mobile??"—"}</small></div></div></td><td><div className="customer-cell-stack"><strong>{c.vehicleModel??"—"}</strong><small>{c.registration??"—"}</small></div></td><td><CustomerCallStatus customer={c}/></td><td>{outcomeLabel(c.lastOutcome)}</td><td>{c.attempts??"—"}</td><td><span className="customer-optional-value" title={c.serviceType||"—"}>{c.serviceType||"—"}</span></td><td><span className="customer-optional-value" title={c.campaign||"—"}>{c.campaign||"—"}</span></td><td><span className="customer-optional-value" title={c.lastContacted?safeDate(c.lastContacted):"—"}>{c.lastContacted?safeDate(c.lastContacted):"—"}</span></td><td><div className="customers-row-actions"><button type="button" onClick={()=>setDetails(c)} title="View customer details" aria-label={"View "+c.name}><Icon name="eye" size={15}/></button><button type="button" disabled title="Editing will be enabled with secure customer update permissions" aria-label="Edit unavailable"><Icon name="edit" size={15}/></button><button type="button" className="delete" disabled title="Deletion requires a dedicated audited permission" aria-label="Delete unavailable"><Icon name="trash" size={15}/></button></div></td></tr>)}{!customers.length&&<tr><td colSpan={9} className="customers-ref-empty"><CustomerEmpty action={canManage&&!query&&campaignFilter==="all"&&dealerFilter==="all"?<button type="button" onClick={()=>{setShowAdd(true);setError("");}}><Icon name="plus" size={17}/> Add Customer</button>:<button type="button" onClick={()=>{setTerm("");navigate({query:"",campaign:"all",dealer:"all",page:1});}}>Clear filters</button>}/></td></tr>}</tbody></table></div>}
   <footer className="customers-pagination"><span>Showing {from}–{to} of {formatNumber(count)} customers</span><Pagination label="Customer pages" page={page} pages={pages} pending={filterPending} onChange={p=>navigate({page:p,query:term.trim()})}/></footer>
  </section>
  <AnimatePresence>{showAdd&&<AnimatedOverlay key="add-customer" className="customers-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowAdd(false);}}><section className="customers-modal" role="dialog" aria-modal="true" aria-label="Add customer"><div className="customers-modal-title"><h2>Add Customer</h2><button type="button" onClick={()=>setShowAdd(false)} aria-label="Close">×</button></div><form onSubmit={e=>{e.preventDefault();saveCustomer();}}><label>Customer Name *<input autoFocus required maxLength={150} value={name} onChange={e=>setName(e.target.value)} placeholder="Full customer name"/></label><label>Phone Number *<input required type="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+91 98765 43210"/></label><p>New customers are saved only to your dealership. Consent is unverified.</p>{error&&<p role="alert" className="customers-add-error">{error}</p>}<div className="customers-modal-buttons"><button type="button" onClick={()=>setShowAdd(false)}>Cancel</button><button type="submit" disabled={pending}>{pending?"Saving…":"Add Customer"}</button></div></form></section></AnimatedOverlay>}</AnimatePresence>
  <AnimatePresence>{quick&&<AnimatedOverlay key="quick-customer" className="customers-modal-backdrop"><section className="customers-modal" role="dialog" aria-modal="true" aria-label={quick.kind==="remark"?"Add remark":"Schedule follow-up"}><div className="customers-modal-title"><h2>{quick.kind==="remark"?"Add Remarks":"Schedule Follow-up"}</h2><button type="button" onClick={()=>setQuick(null)} aria-label="Close">×</button></div><p>{quick.customer.name}</p><form action={submitQuick}><input type="hidden" name="customer_id" value={quick.customer.id}/><input type="hidden" name="dealership_id" value={quick.customer.dealership_id??dealershipId}/><input type="hidden" name="kind" value={quick.kind}/>{quick.kind==="callback"&&<><label>Future date &amp; time (IST)<input required type="datetime-local" name="scheduled_at"/></label><label>Priority<select name="priority" defaultValue="medium"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label></>}<label>Remarks<textarea name="notes" required={quick.kind==="remark"} maxLength={2000} rows={4}/></label>{quickError&&<p role="alert">{quickError}</p>}<div className="customers-modal-buttons"><button type="button" onClick={()=>setQuick(null)}>Cancel</button><button type="submit" disabled={pending}>{pending?"Saving…":"Save"}</button></div></form></section></AnimatedOverlay>}</AnimatePresence>
  {details&&typeof document!=="undefined"&&createPortal(<div className="crm-app customer-profile-portal-root"><div className="customers-reference customer-profile-portal-scope"><div className="customers-modal-backdrop customer-profile-viewport" onMouseDown={e=>{if(e.target===e.currentTarget)setDetails(null);}}>
  <section key={details.id} className="customers-modal customer-profile-modal" role="dialog" aria-modal="true" aria-labelledby="customer-details-title">
    <header className="customers-modal-title customer-profile-header">
      <div className="customer-profile-heading"><span className="customer-profile-heading-icon"><Icon name="users" size={19}/></span><div><h2 id="customer-details-title">Customer Details</h2><p>Customer profile · Vehicle · Call activity</p></div></div>
      <button type="button" className="customer-profile-close" onClick={()=>setDetails(null)} aria-label="Close customer details">×</button>
    </header>
    <div className="customer-profile-body" ref={modalBodyRef}>
      <div className="customer-profile-identity">
        <span className="customer-profile-avatar" aria-hidden="true">{details.name?.trim().slice(0,1).toUpperCase()||"?"}</span>
        <div className="customer-profile-name"><strong>{details.name||"—"}</strong><span>{details.mobile||"—"} · {details.dealership||"—"}</span></div>
        <span className={"customer-profile-dnc"+(details.do_not_call?" is-dnc":"")}>Do Not Call: {details.do_not_call?"Yes":"No"}</span>
      </div>
      <div className="customer-profile-sections">
        {[{title:"Personal information",icon:"users",kind:"personal",rows:[["Customer",details.name],["Phone",details.mobile],["Dealership",details.dealership],["Address",details.address],["Consent",details.consent_status],["Do Not Call",details.do_not_call?"Yes":"No"],["Source",details.source],["Imported on",safeDate(details.created_at)]]},{title:"Vehicle & service",icon:"info",kind:"vehicle",rows:[["Vehicle model",details.vehicleModel],["Registration",details.registration],["Last reported mileage",details.mileage],["Warranty (reported)",details.warranty],["Service type",details.serviceType],["Last service",details.lastService],["Service due",details.serviceDue]]},{title:"Calling & follow-up",icon:"phone",kind:"followup",rows:[["Campaign",details.campaign],["Last contacted",details.lastContacted?safeDate(details.lastContacted):null],["Last outcome",outcomeLabel(details.lastOutcome)],["Recorded attempts",String(details.attempts??"—")],["Callback requested for",details.followup?safeDate(details.followup):null],["Callback status",details.followupStatus],["Latest remarks / summary",details.remarks]]}].map(group=>
          <section className={"customer-profile-group customer-profile-group-"+group.kind} key={group.title}>
            <h3><Icon name={group.icon} size={16}/>{group.title}</h3>
            <dl className="customers-detail-list">{group.rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd title={value||undefined}>{value||"—"}</dd></div>)}</dl>
          </section>)}
        <section className="customer-profile-group customer-profile-history">
          <h3><Icon name="clock" size={16}/>Recent call history <span className="customer-profile-history-count">{details.callHistory?.length??0} calls</span></h3>
          {details.callHistory?.length?<div className="tablewrap"><table className="customers-data-table"><thead><tr><th>Date</th><th>Status</th><th>Outcome</th><th>Duration</th></tr></thead><tbody>{details.callHistory.map((call,i)=><tr key={i}><td>{call.date?safeDate(call.date):"—"}</td><td>{outcomeLabel(call.status)}</td><td>{outcomeLabel(call.outcome)}</td><td>{call.duration===null?"—":call.duration+"s"}</td></tr>)}</tbody></table></div>:<p className="customer-profile-no-calls">No recorded calls.</p>}
          <p className="customer-cell-sub customer-profile-data-note">Vehicle and service details reflect stored import or call data, not independently verified vehicle records.</p>
        </section>
      </div>
    </div>
    <footer className="customer-profile-footer"><LoadingLink href="/call-logs" className="customer-profile-call-link"><Icon name="eye" size={15}/>Open Call Logs for recordings and transcripts</LoadingLink><button className="customers-modal-done" type="button" onClick={()=>setDetails(null)}>Close</button></footer>
  </section>
</div></div></div>,document.body)}
 </div>;
}

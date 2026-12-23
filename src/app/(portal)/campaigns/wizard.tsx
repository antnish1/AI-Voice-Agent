"use client";
import {LoadingLink} from "@/components/loading-link";
import {useState,useTransition,useEffect,useRef} from "react";
import {createPortal} from "react-dom";
import "./campaign-popup-white.css";
import {useRouter} from "next/navigation";

import {OperationProgress} from "@/components/motion/operation-progress";
import {excelToRows,makeRecipientTemplate,rowsToCsv} from "@/lib/campaign-excel";
import {PSF_REQUIRED_HEADERS,psfTemplateCsv,type CampaignType} from "@/lib/sarvam/psf-recipients";

type Dealer={id:string;name:string;configured:boolean};
type Preview={filename:string;csv:string;total:number;eligible:number;excluded:number;invalid:number;duplicate:number;sample:string[][];headers:string[];simple:boolean};
import {LEGACY_RECIPIENT_HEADERS,REQUIRED_FULL_RECIPIENT_HEADERS,normalizeRegistrationHeader} from "@/lib/sarvam/recipient-template";
const consentYes=new Set(["yes","true","1","opted_in","consented"]);
const dncNo=new Set(["no","false","0",""]);
const phone=(s:string)=>{const v=s.trim().replace(/[\s().-]/g,"");return /^[6-9]\d{9}$/.test(v)?"+91"+v:/^91[6-9]\d{9}$/.test(v)?"+"+v:/^\+[1-9]\d{7,14}$/.test(v)?v:null;};
function parseCsv(value:string):string[][] {
 const rows:string[][]=[];let row:string[]=[],cell="",quoted=false;const data=value.replace(/^\uFEFF/,"");
 for(let i=0;i<data.length;i++){const c=data[i];
  if(c==='"'){if(quoted&&data[i+1]==='"'){cell+='"';i++;}else if(quoted){quoted=false;}else if(!cell){quoted=true;}else throw Error("Malformed CSV quotation.");}
  else if(c===","&&!quoted){row.push(cell);cell="";}
  else if((c==="\n"||c==="\r")&&!quoted){if(c==="\r"&&data[i+1]==="\n")i++;row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell="";}
  else cell+=c;
 }
 if(quoted)throw Error("Unclosed CSV quotation.");
 row.push(cell);if(row.some(x=>x.trim()))rows.push(row);return rows;
}
function downloadBlob(blob:Blob,name:string) {
 const url=URL.createObjectURL(blob),anchor=document.createElement("a");anchor.href=url;anchor.download=name;anchor.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function CampaignWizard({dealerships,initialDealershipId,canOpenOutbound,onClose}:{dealerships:Dealer[];initialDealershipId:string;canOpenOutbound:boolean;onClose:(changed:boolean)=>void}){
 const router=useRouter();
 const uploadInputRef=useRef<HTMLInputElement>(null);
 const removeUploadedFile=()=>{if(busy||reading||existingDraft)return;setPreview(null);setScreening(null);setConsentCertified(false);setError("");if(uploadInputRef.current)uploadInputRef.current.value="";};
 const [modalHost,setModalHost]=useState<HTMLElement|null>(null);
 const submissionLock=useRef(false);
 const [stage,setStage]=useState("");
 useEffect(()=>{setModalHost(document.querySelector<HTMLElement>(".crm-app"));},[]);
 const [dealershipId,setDealershipId]=useState(initialDealershipId);
 const [campaignType,setCampaignType]=useState<CampaignType>("SMR");
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit"}).formatToParts(new Date());
 const currentYear=Number(today.find(p=>p.type==="year")?.value??"2026");
 const [month,setMonth]=useState(today.find(p=>p.type==="month")?.value??"01"),[year,setYear]=useState(String(currentYear));
 const [reference,setReference]=useState(""),[success,setSuccess]=useState(false),[copied,setCopied]=useState(false);
 const months=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
 const [preview,setPreview]=useState<Preview|null>(null),[busy,startTransition]=useTransition(),[reading,setReading]=useState(false);
 const [screening,setScreening]=useState<{eligible:number;excluded:number;unverified:number;dnc:number}|null>(null);
 const [consentCertified,setConsentCertified]=useState(false),[error,setError]=useState(""),[existingDraft,setExistingDraft]=useState("");
 const [retryCount,setRetryCount]=useState<0|1|2|3>(0),[retryMinutes,setRetryMinutes]=useState<5|30|60|120>(60);
 const dismiss=()=>{if(!submissionLock.current&&!busy)onClose(!!existingDraft);};
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!busy&&!submissionLock.current)onClose(!!existingDraft);};document.addEventListener("keydown",key);return ()=>document.removeEventListener("keydown",key);},[onClose,busy,existingDraft]);
 async function chooseFile(file:File|undefined){
  if(!file)return;setScreening(null);setPreview(null);setExistingDraft("");setConsentCertified(false);setError("");
  if(file.size>5*1024*1024||file.size<1||!/\.(xlsx|csv)$/i.test(file.name)){setError("Choose an Excel (.xlsx) or CSV file up to 5 MB.");return;}
  setReading(true);
  try{
   const rows=/\.xlsx$/i.test(file.name)?await excelToRows(file):parseCsv(await file.text());
   if(rows.length<2||rows.length>50001)throw Error("Upload 1–50,000 recipient rows per campaign.");
   // CRM-friendly SMR workbook: convert to the existing validated service recipient contract.
   // The dealership, consent screening and voice profile remain server-controlled.
   if(campaignType==="SMR"&&rows[0].includes("Mobile Number")&&rows[0].includes("Customer Name")){
    const source=rows[0].map(h=>h.trim());
    const mandatory=["Customer Name","Mobile Number","Vehicle Model","Followup Date","Service Type"];
    for(const key of mandatory)if(!source.includes(key))throw Error("Missing CRM column: "+key);
    const names=["phone_number","customer_name","vehicle_model","last_service_date","next_service_due_date","service_type","service_category","last_reported_mileage","complimentary_pickup_drop_available","active_offer_description","vehicle_registration_number","customer_followup_target_date","vin_chassis_number","customer_id","follow_up_id"];
    const date=(raw:string)=>{const v=(raw??"").trim();if(!v)return "";if(/^\d{4}-\d{2}-\d{2}$/.test(v))return v;if(/^\d+(?:\.\d+)?$/.test(v)){const n=Number(v);if(n>20000&&n<100000)return new Date(Date.UTC(1899,11,30)+Math.floor(n)*86400000).toISOString().slice(0,10);}const m=v.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);if(m){const d=new Date(Date.UTC(+m[3],+m[2]-1,+m[1]));if(d.getUTCFullYear()===+m[3]&&d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[1])return d.toISOString().slice(0,10);}throw Error("Invalid CRM date: "+v);};
    const get=(r:string[],key:string)=>r[source.indexOf(key)]?.trim()??"";
    const converted=rows.slice(1).map((r,i)=>{const follow=date(get(r,"Followup Date"));if(!follow)throw Error("Missing follow-up date at row "+(i+2));return [
      get(r,"Mobile Number"),get(r,"Customer Name"),get(r,"Vehicle Model"),date(get(r,"Last Service Date")),
      date(get(r,"Due Date")),get(r,"Service Type"),get(r,"Service Type"),get(r,"Last Service Mileage"),
      "FALSE",get(r,"Special Message"),get(r,"Registration Number"),follow,
      get(r,"VIN / Chassis Number"),get(r,"Customer ID"),get(r,"Follow Up ID")
    ];});
    rows.splice(0,rows.length,names,...converted);
   }
   const rawHeaders=rows[0].map(x=>x.trim());
   const headers=rawHeaders.includes("user_phone_number")||rawHeaders.includes("phone_number")?rawHeaders.map(normalizeRegistrationHeader):rawHeaders;
   rows[0]=headers;
   if(headers.some(x=>!x)||new Set(headers).size!==headers.length)throw Error("Excel headers must be unique and non-empty, including registration number aliases.");
   if(campaignType==="PSF"&&PSF_REQUIRED_HEADERS.some(h=>!headers.includes(h)))throw Error("Missing PSF template column. Download the PSF template.");
   const full=campaignType==="PSF"?false:headers.includes("user_phone_number");
   const simple=campaignType==="PSF"?false:full||headers.includes("phone_number");
   for(const required of campaignType==="PSF"?PSF_REQUIRED_HEADERS:simple?(full?REQUIRED_FULL_RECIPIENT_HEADERS:["phone_number","customer_name","vehicle_model"]):["Mobile","consent","do_not_call"])if(!headers.includes(required))throw Error("Missing required column: "+required+". Download the template.");
   if(simple&&/\.xlsx$/i.test(file.name))for(const row of rows.slice(1))while(row.length<headers.length)row.push("");
   if(rows.some((r,i)=>i>0&&r.length!==headers.length))throw Error("Some rows have a different column count.");
   const idx=headers.indexOf(simple?(full?"user_phone_number":"phone_number"):"Mobile"),ci=headers.indexOf("consent"),di=headers.indexOf("do_not_call");
   let eligible=0,invalid=0,duplicate=0;const seen=new Set<string>();
   for(const row of rows.slice(1)){
    const value=phone(row[idx]);if(!value){invalid++;continue;}
    if(seen.has(value)){duplicate++;continue;}
    if(!simple&&(!consentYes.has(row[ci].trim().toLowerCase())||!dncNo.has(row[di].trim().toLowerCase())))continue;
    seen.add(value);eligible++;
   }
   const csv=rowsToCsv(rows);
   if(new Blob([csv]).size>5*1024*1024)throw Error("Converted CSV exceeds 5 MB.");
   setPreview({filename:file.name,csv,total:rows.length-1,eligible,excluded:rows.length-1-eligible,invalid,duplicate,headers,simple,sample:rows.slice(1,4)});
  }catch(e){setError(e instanceof Error?e.message:"Unable to read customer Excel.");}
  finally{setReading(false);}
 }
 function submit(){
  if(!preview||!dealershipId||busy||submissionLock.current)return;
  if(!consentCertified){setError("Confirm consent and DNC screening before creating the campaign.");return;}
  if(!preview.eligible){setError("No eligible consented recipients. Check the Excel file.");return;}
  setError("");
  submissionLock.current=true;setStage("Validating and securely uploading recipients");
  startTransition(async()=>{
   try{
   const form=new FormData();
   form.set("createCampaign","yes");form.set("campaignType",campaignType);form.set("dealershipId",dealershipId);form.set("filename",preview.filename);form.set("period",year+"-"+month+"-01");
   form.set("file",new File([preview.csv],"recipients.csv",{type:"text/csv"}));
   form.set("cohortName",campaignType==="PSF"?"Post Service Feedback":"Service Reminders");form.set("phoneColumn",preview.simple?"phone_number":"Mobile");
   form.set("maxRetries",String(retryCount));form.set("retryIntervalMinutes",String(retryMinutes));
   if(preview.simple||campaignType==="PSF")form.set("serviceTemplate","yes");
   form.set("consentColumn","consent");form.set("dncColumn","do_not_call");
   form.set("variableMapping","{}");form.set("certifyConsent","yes");
   try{
    const response=await fetch("/api/sarvam/recipients",{method:"POST",body:form,cache:"no-store"});
    const data=await response.json();
    if(data.screening)setScreening(data.screening);
    if(!response.ok||!data.ok||!data.id){setError(data.error??"Could not create campaign from recipient file.");return;}
    setExistingDraft(data.id);setReference(data.reference??"");setSuccess(true);
   }catch{setError("Upload could not be confirmed. Check the campaign list before retrying.");}
   }catch{setError("Campaign request failed. Check the campaign list before retrying if creation may have succeeded.");}finally{submissionLock.current=false;setStage("");}
  });
 }
 if(!modalHost)return null;
 if(success)return createPortal(
  <div className="campaign-modal-overlay">
   <section className="campaign-modal fc-success-campaign fc-success-reference-modal" role="dialog" aria-modal="true" aria-labelledby="campaign-success-title" aria-describedby="campaign-success-description">
    <div className="fc-success-tick" aria-hidden="true">✓</div>
    <h2 id="campaign-success-title">Campaign Created Successfully</h2>
    <div className="fc-success-reference-status" id="campaign-success-description">
     <span>Your AI calling campaign is ready.</span>
     <span className="status-pill campaign-status-badge campaign-status-pending">Pending</span>
    </div>
    <div className="fc-success-reference-card">
     <div className="fc-success-reference-info"><span>UNIQUE CAMPAIGN ID</span><strong className="fc-success-reference">{reference}</strong></div>
     <button type="button" className="fc-success-copy-icon" aria-label={copied?"Campaign ID copied":"Copy campaign ID"} title={copied?"Copied":"Copy campaign ID"} onClick={async()=>{try{await navigator.clipboard.writeText(reference);setCopied(true);}catch{setCopied(false);}}}>
      {copied?<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg>:<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>}
     </button>
    </div>
    <div className="fc-success-actions">
     <button type="button" className="fc-success-cancel" onClick={dismiss}>Cancel</button>
     <LoadingLink className="fc-success-view" loadingLabel="Opening Campaign…" href={"/campaigns/"+existingDraft+"/outbound"}>View Campaign <span aria-hidden="true">→</span></LoadingLink>
    </div>
   </section>
  </div>,modalHost);
 return createPortal(<div className="campaign-modal-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)dismiss();}}>
  <section className="campaign-modal fc-compact-campaign fc-reference-create" role="dialog" aria-modal="true" aria-labelledby="campaign-dialog-title">
   <header className="campaign-modal-header fc-reference-create-header">
    <span className="fc-create-phone-icon" aria-hidden="true"><img src="/call-logs-total-3d.svg" width={76} height={76} alt=""/></span>
    <div className="fc-create-heading-copy"><h2 id="campaign-dialog-title">Create AI Calling Campaign</h2><p>Upload customer data to create a campaign.</p></div>
    <button type="button" className="fc-create-close" aria-label="Close Create Campaign" title="Close" disabled={busy} onClick={dismiss}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M5 5 19 19M19 5 5 19"/></svg></button>
   </header>
   <div className="campaign-modal-scroll fc-compact-scroll fc-reference-create-scroll">
    <fieldset className="fc-campaign-type-picker" disabled={busy||reading||!!existingDraft}>
     <legend>Campaign Type <span aria-hidden="true">*</span></legend>
     <div className="fc-campaign-type-options" role="group" aria-label="Select calling workflow">
      <label className={campaignType==="SMR"?"is-selected":""}><input type="radio" name="campaignType" value="SMR" checked={campaignType==="SMR"} onChange={()=>{setCampaignType("SMR");removeUploadedFile();}}/><strong>SMR Calling</strong><small>Kajal · Service reminders and bookings</small></label>
      <label className={campaignType==="PSF"?"is-selected":""}><input type="radio" name="campaignType" value="PSF" checked={campaignType==="PSF"} onChange={()=>{setCampaignType("PSF");removeUploadedFile();}}/><strong>PSF Calling</strong><small>Anjali · Post-service feedback and ratings</small></label>
     </div>
     <p className="fc-campaign-type-description">{campaignType==="PSF"?"PSF uses a separate service-completed template and Anjali voice profile.":"SMR preserves the existing Kajal reminder and appointment workflow."}</p>
    </fieldset>
    <div className="fc-compact-fields">
     {canOpenOutbound&&<label className="campaign-form-label">Dealership <span>*</span>
      <span className="fc-create-dealer-select"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 10h18l-2-6H5l-2 6Zm2 0v10h14V10M9 20v-6h6v6M2 10c0 2 3 3 5 1 2 2 4 2 5 0 2 2 4 2 5 0 2 2 5 1 5-1"/></svg>
      <select className="campaign-pill-input" value={dealershipId} disabled={busy||!!existingDraft||dealerships.length===1} onChange={e=>{setDealershipId(e.target.value);setScreening(null);setPreview(null);setExistingDraft("");}}>
       {dealerships.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
      </select></span>
     </label>}
     <div className="campaign-form-label fc-reference-period">Campaign Month &amp; Year <span>*</span><div className="fc-period-fields"><label>Month<select aria-label="Campaign month" className="campaign-pill-input" value={month} disabled={busy||!!existingDraft} onChange={e=>setMonth(e.target.value)}>{months.map((m,i)=><option key={m} value={String(i+1).padStart(2,"0")}>{m}</option>)}</select></label><label>Year<select aria-label="Campaign year" className="campaign-pill-input" value={year} disabled={busy||!!existingDraft} onChange={e=>setYear(e.target.value)}>{Array.from({length:currentYear-1899},(_,i)=>currentYear-i).map(y=><option key={y} value={y}>{y}</option>)}</select></label></div></div>
     
    </div>
    <fieldset className="fc-create-retry-fields">
     <legend>Automatic retries (optional)</legend>
     <div className="fc-create-retry-grid">
      <label className="campaign-form-label">Retry attempts
       <select aria-label="Automatic retry attempts" className="campaign-pill-input" value={retryCount} disabled={busy||!!existingDraft} onChange={e=>setRetryCount(Number(e.target.value) as 0|1|2|3)}>
        <option value={0}>Off — no retry</option><option value={1}>1 additional attempt</option><option value={2}>2 additional attempts</option><option value={3}>3 additional attempts</option>
       </select>
      </label>
      <label className="campaign-form-label">Delay between attempts
       <select aria-label="Retry delay" className="campaign-pill-input" value={retryMinutes} disabled={busy||!!existingDraft||retryCount===0} onChange={e=>setRetryMinutes(Number(e.target.value) as 5|30|60|120)}>
        <option value={5}>5 minutes</option><option value={30}>30 minutes</option><option value={60}>60 minutes</option><option value={120}>120 minutes</option>
       </select>
      </label>
     </div>
    </fieldset>
    <div className="fc-compact-excel-head">
     <strong>Customer Excel / CSV</strong>
     <button type="button" className="fc-template-icon fc-template-text" title="Download Excel template" aria-label="Download Excel template" onClick={()=>campaignType==="PSF"?downloadBlob(new Blob([psfTemplateCsv()],{type:"text/csv;charset=utf-8"}),"Frontier_PSF_Recipient_Template.csv"):downloadBlob(makeRecipientTemplate(),"Frontier_SMR_Recipient_Template.xlsx")}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg><span>Download Template</span>
     </button>
    </div>
    <input ref={uploadInputRef} id="fc-create-upload-input" className="fc-create-hidden-file" type="file" accept=".xlsx,.csv" disabled={busy||reading||!!existingDraft} onChange={e=>void chooseFile(e.target.files?.[0])}/>
    {(reading||busy)&&<OperationProgress label={reading?"Reading and validating recipient file":stage||"Creating campaign and securely staging recipients"}/>}
    {preview?<div className="fc-reference-upload-success"><span className="fc-reference-file-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M10 9v12M4 15h16"/></svg></span><div className="fc-reference-file-copy"><strong>{preview.filename}</strong><span>Successfully validated</span></div><button type="button" aria-label="Remove uploaded file" title={existingDraft?"Campaign draft already created":"Remove file"} disabled={busy||reading||!!existingDraft} onClick={removeUploadedFile}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v6m4-6v6"/></svg></button></div>:
    <label htmlFor="fc-create-upload-input" className="upload-zone fc-compact-upload"><strong>{reading?"Checking file…":"Upload Excel / CSV"}</strong><small>Up to 5 MB</small></label>}
    {preview&&<div className="fc-reference-readiness">
     <h3>Recipient Readiness</h3><p className="muted">{screening?`Backend screening: ${screening.unverified} explicit consent refusal, ${screening.dnc} DNC.`:"File checks only. Final consent and DNC screening runs on the server."}</p>
     <div className="fc-reference-metrics">
      <div className="fc-reference-metric"><strong>{preview.total}</strong><span>Total rows</span></div>
      <div className="fc-reference-metric fc-reference-eligible"><strong>{screening?.eligible??preview.eligible}</strong><span>{screening?"Eligible":"Format eligible"}</span></div>
      <div className="fc-reference-metric fc-reference-excluded"><strong>{screening?.excluded??preview.excluded}</strong><span>Excluded</span></div>
      <div className="fc-reference-metric fc-reference-invalid"><strong>{preview.invalid} / {preview.duplicate}</strong><span>Invalid / Duplicate</span></div>
     </div>
     <div className="fc-reference-sample"><table><thead><tr><th>Mobile</th><th>Customer</th><th>Model</th><th>Reg. No.</th></tr></thead><tbody>{preview.sample.map((row,i)=>{const get=(...names:string[])=>{const index=preview.headers.findIndex(h=>names.some(n=>h.trim().toLowerCase()===n.toLowerCase()));return index<0?"—":row[index]||"—";};const mobile=get("Mobile","phone_number","user_phone_number");return <tr key={i}><td>{mobile==="—"?"—":"••••••"+mobile.replace(/\D/g,"").slice(-4)}</td><td>{get("Customer Name","Customer","Name","customer_name")}</td><td>{get("Model","Vehicle Model","vehicle_model")}</td><td>{get("vehicle_registration_number","registration_number","Reg. Number","Registration Number","Reg No.","Reg. No.","Vehicle Number")}</td></tr>;})}</tbody></table></div>
    </div>}
    <label className="fc-compact-consent fc-reference-consent"><input type="checkbox" checked={consentCertified} disabled={busy} onChange={e=>setConsentCertified(e.target.checked)}/>I confirm customer consent and DNC/suppression screening.</label>
    {error&&<p role="alert" className="form-error">{error}</p>}
   </div>
   <footer className="campaign-modal-footer fc-reference-create-footer"><div className="fc-reference-eligible-footer">{preview&&<><span aria-hidden="true">♧</span> {screening?.eligible??preview.eligible} {screening?"eligible":"format eligible"} {(screening?.eligible??preview.eligible)===1?"recipient":"recipients"}</>}</div><div className="fc-reference-footer-buttons"><button type="button" className="campaign-modal-back" disabled={busy} onClick={dismiss}>Cancel</button><button type="button" disabled={busy||reading||!preview||!preview.eligible||!consentCertified} onClick={submit} className="campaign-modal-next"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5.2 3.2h3.5l1.5 5-2.3 2a17 17 0 0 0 6.2 6.2l2-2.3 4.7 1.5v3.5c0 1.6-1.1 2.2-2.6 2C10.8 20 4 13.3 3.3 5.6c-.1-1.1.5-2.4 1.9-2.4Z"/><path d="M14 4a6 6 0 0 1 6 6m-6-3a3 3 0 0 1 3 3"/></svg>{busy?"Creating…":existingDraft?"Retry Screening":"Create Campaign"}</button></div></footer>
  </section>
 </div>,modalHost);
}

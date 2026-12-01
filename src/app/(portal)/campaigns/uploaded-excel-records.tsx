"use client";
import {normalizePhone} from "@/lib/sarvam/recipient-validation";
import {useState} from "react";
import {EmptyState} from "@/components/empty-state";
import {Pagination} from "@/components/pagination";
import {ReviewArtwork} from "./review-artwork";
import {makeServiceReport} from "@/lib/campaign-excel";
import "./campaign-review.css";
type Props={campaign:{id:string;name:string};batch:{eligible_records:number}|null;columns:string[];rows:string[][];recordError:string;visibleRows?:string[][];recipientStatuses?:Record<string,{label:string;color:string}>;phoneColumn?:string};
export function UploadedExcelRecords({campaign,batch,columns,rows,recordError,visibleRows,recipientStatuses,phoneColumn}:Props){
 const [query,setQuery]=useState(""),[page,setPage]=useState(1);
 const [exportError,setExportError]=useState("");
 const canDownloadRecords=!!batch&&!recordError&&columns.length>0&&rows.length>0&&rows.length===batch.eligible_records;
 function downloadRecords(){
  if(!canDownloadRecords)return;
  setExportError("");
  try{
   const file=makeServiceReport(rows,columns);
   const url=URL.createObjectURL(file);
   const a=document.createElement("a");
   a.href=url;a.download=(campaign.name.trim().replace(/[^a-zA-Z0-9_-]+/g,"_").slice(0,120)||campaign.id)+"_Records.xlsx";
   try{document.body.appendChild(a);a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  }catch{setExportError("Unable to download campaign records. Please try again.");}
 }
 const phoneIndex=columns.indexOf(phoneColumn??"");
 const statusFor=(row:string[])=>recipientStatuses?.[normalizePhone(row[phoneIndex]??"")??""]??{label:"Pending",color:"#596579"};
 const registrationIndex=columns.findIndex(h=>["vehicle_registration_number","registration_number"].includes(h));
 const modelIndex=columns.indexOf("vehicle_model");
 const displayIndexes=columns.map((_,i)=>i).filter(i=>i!==registrationIndex);
 if(registrationIndex>=0)displayIndexes.splice(modelIndex>=0?displayIndexes.indexOf(modelIndex)+1:displayIndexes.length,0,registrationIndex);
 const filtered=(visibleRows??rows).filter(r=>[...r,...(recipientStatuses?[statusFor(r).label]:[])].some(v=>v.toLowerCase().includes(query.trim().toLowerCase()))),pages=Math.max(1,Math.ceil(filtered.length/15)),current=Math.min(page,pages);
 return <section className="crm-panel review-panel"><div className="panel-title review-record-head"><h2><ReviewArtwork kind="excel"/>Uploaded Excel Records</h2><div className="review-search"><input type="search" placeholder="Search customer records…" aria-label="Search customer records" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/></div><button type="button" className="review-download-records" disabled={!canDownloadRecords} onClick={downloadRecords} title="Download Excel" aria-label="Download Excel"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg></button></div>{exportError&&<p role="alert" className="review-note">{exportError}</p>}{recordError?<p role="alert">{recordError}</p>:<div className="tablewrap review-table" tabIndex={0} role="region" aria-label="Uploaded Excel records, scroll horizontally to view all columns"><table className="crm-table"><thead><tr><th>#</th>{recipientStatuses&&<th>Call Status</th>}{displayIndexes.map(i=><th key={i}>{i===registrationIndex?"REG. NO.":columns[i]}</th>)}</tr></thead><tbody>{filtered.slice((current-1)*15,current*15).map((r,i)=><tr key={(current-1)*15+i}><td>{(current-1)*15+i+1}</td>{recipientStatuses&&<td><span style={{display:"inline-block",padding:"4px 8px",borderRadius:6,color:"#fff",background:statusFor(r).color}}>{statusFor(r).label}</span></td>}{displayIndexes.map(j=><td key={j}>{r[j]||"—"}</td>)}</tr>)}{!filtered.length&&<tr><td colSpan={columns.length+1+(recipientStatuses?1:0)}><EmptyState kind="documents" title="No eligible records" description="No uploaded records match the current search." action={query?<button type="button" onClick={()=>{setQuery("");setPage(1);}}>Clear search</button>:undefined}/></td></tr>}</tbody></table></div>}<div className="review-pagination"><span>{filtered.length} matching records</span><Pagination label="Uploaded record pages" page={current} pages={pages} onChange={setPage}/></div></section>;
}

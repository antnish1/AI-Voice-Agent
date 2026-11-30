"use client";
import {useEffect,useRef} from "react";

type Props={name:string;dealership:string;status:string;created:string;approved:string;autoOpen?:boolean};

export function CampaignDetailsPopup({name,status,created,autoOpen=false}:Props){
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(autoOpen&&!dialog.current?.open)dialog.current?.showModal();},[autoOpen]);
 const close=()=>dialog.current?.close();
 const tone="campaign-status-"+status.toLowerCase();
 return <>
  <button type="button" className="small fc-dealership-view" onClick={()=>dialog.current?.showModal()}>View</button>
  <dialog ref={dialog} aria-labelledby="fc-campaign-details-title" className="fc-campaign-details-dialog fc-compact-details-dialog" onClick={e=>{if(e.target===e.currentTarget)close();}}>
   <section className="fc-details-surface">
    <header className="fc-details-heading">
     <span className="fc-details-emblem" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 11V7l9-4v18l-9-4v-6ZM13 7l6-2v14l-6-2M4 11H2v6h3l2 4"/></svg></span>
     <div className="fc-details-title"><h2 id="fc-campaign-details-title">Campaign Details</h2><p>Campaign overview</p></div>
     <button type="button" className="fc-details-close" aria-label="Close campaign details" onClick={close}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
    </header>
    <dl className="fc-details-grid">
     <div className="fc-details-identity"><dt>Campaign ID</dt><dd><span className="fc-details-name">{name}</span><span aria-label={"Campaign status: "+status.replaceAll("_"," ")} className={`status-pill campaign-status-badge ${tone}`}>{status.replaceAll("_"," ")}</span></dd></div>
     <div className="fc-details-created"><dt>Created On</dt><dd><span>{created}</span></dd></div>
    </dl>
    <footer className="fc-details-footer"><button type="button" className="fc-details-ok" onClick={close}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>OK</button></footer>
   </section>
  </dialog>
 </>;
}

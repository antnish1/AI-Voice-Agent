"use client";
import {useRef,useState} from "react";
import {useRouter} from "next/navigation";
type Action="pause"|"cancel";
export function ActiveCampaignControls({campaignId,campaignName}:{campaignId:string;campaignName:string}){
 const router=useRouter(),dialog=useRef<HTMLDialogElement>(null),running=useRef(false);
 const [action,setAction]=useState<Action>("pause"),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const open=(next:Action)=>{if(running.current)return;setAction(next);setError("");dialog.current?.showModal();};
 async function confirm(){if(running.current)return;running.current=true;setBusy(true);setError("");
  try{const response=await fetch("/api/sarvam/campaign-status",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({campaignId,action,confirm:action==="pause"?"PAUSE CAMPAIGN":"CANCEL CAMPAIGN"})});
   const result=await response.json();if(!response.ok||!result.ok)throw Error(result.error??"Campaign status could not be confirmed.");
   dialog.current?.close();router.refresh();
  }catch(e){setError(e instanceof Error?e.message:"Campaign status unavailable. Verify before retrying.");router.refresh();}finally{running.current=false;setBusy(false);}
 }
 return <><div className="fc-active-controls"><button type="button" className="fc-active-pause" disabled={busy} onClick={()=>open("pause")}>Pause Campaign</button><button type="button" className="fc-active-cancel" disabled={busy} onClick={()=>open("cancel")}>Cancel Campaign</button></div><dialog ref={dialog} className="fc-active-action-dialog" aria-label={action==="pause"?"Pause Campaign":"Cancel Campaign"} onCancel={e=>{if(busy)e.preventDefault();}}><h2>{action==="pause"?"Pause Campaign?":"Cancel Campaign?"}</h2><p>{campaignName}</p><p>{action==="pause"?"New calls will pause after Sarvam confirms. Calls in progress may finish.":"Cancellation is permanent. This campaign cannot be resumed. Existing call history is retained; calls in progress may finish."}</p>{error&&<p role="alert" className="error">{error}</p>}<div className="fc-active-confirm-actions"><button type="button" className="btn-outline" disabled={busy} onClick={()=>dialog.current?.close()}>Back</button><button type="button" className={action==="pause"?"fc-active-pause":"fc-active-cancel"} disabled={busy} onClick={()=>void confirm()}>{busy?"Processing…":action==="pause"?"Confirm Pause":"Confirm Cancellation"}</button></div></dialog></>;
}

"use client";
import {useState} from "react";
import {usePortalRouter as useRouter} from "@/components/portal-data";
import {parseCSV} from "@/lib/sarvam/recipient-validation";

type Props={campaignId:string;expectedRecipients?:number;};
export function CampaignCohortUpload({campaignId,expectedRecipients}:Props){
 const router=useRouter();
 const [file,setFile]=useState<File|null>(null);
 const [certified,setCertified]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");

 async function upload(){
  if(busy)return;
  setError("");setNotice("");
  if(!file||!file.name.toLowerCase().endsWith(".csv")||file.size===0||file.size>5*1024*1024){
   setError("Select your existing 34-column KIA CSV file (up to 5 MB).");return;
  }
  if(!certified){setError("Confirm dealership-authorized contact records and DNC screening before uploading.");return;}
  try{
   const rows=parseCSV(await file.text());
   if(rows.length<2||!rows[0].includes("user_phone_number")){
    setError("Use the full Kajal recipient CSV with a user_phone_number header.");return;
   }
   if(expectedRecipients&&rows.length-1!==expectedRecipients){
    setError("This draft expects exactly "+expectedRecipients+" recipients. Choose the reviewed cohort file.");return;
   }
   setBusy(true);
   const form=new FormData();
   form.set("campaignId",campaignId);
   form.set("file",file);
   form.set("cohortName","Service Reminders");
   form.set("serviceTemplate","yes");
   form.set("phoneColumn","user_phone_number");
   form.set("consentColumn","consent");
   form.set("dncColumn","do_not_call");
   form.set("variableMapping","{}");
   form.set("certifyConsent","yes");
   const response=await fetch("/api/sarvam/recipients",{method:"POST",body:form,cache:"no-store"});
   const result=await response.json();
   if(!response.ok||!result.ok||result.id!==campaignId||!result.staged)
    throw Error(result.error??"Recipient upload could not be verified.");
   setFile(null);setCertified(false);
   setNotice("Securely staged "+result.eligible+" eligible contacts; campaign is pending review.");
   router.refresh();
  }catch(e){setError(e instanceof Error?e.message:"Could not stage recipients. No calls were made.");}
  finally{setBusy(false);}
 }
 return <section className="crm-panel review-panel" aria-labelledby="stage-existing-title">
  <div className="panel-title"><h2 id="stage-existing-title">Upload recipients to this campaign</h2></div>
  <div style={{display:"grid",gap:12,padding:16,maxWidth:620}}>
   <p style={{margin:0,fontSize:13,color:"var(--muted,#566579)"}}>
    This draft has no attached customers. Upload the previously reviewed CSV here rather than creating another campaign.
    Uploading and screening do not initiate calls.
   </p>
   <label style={{display:"grid",gap:6,fontSize:13,fontWeight:600}}>
    Customer CSV
    <input type="file" accept=".csv,text/csv" disabled={busy} onChange={e=>{setFile(e.currentTarget.files?.[0]??null);setError("");setNotice("");}}/>
   </label>
   <label style={{display:"flex",alignItems:"start",gap:8,fontSize:13}}>
    <input type="checkbox" checked={certified} disabled={busy} onChange={e=>setCertified(e.currentTarget.checked)}/>
    <span>I confirm these dealership contacts are authorized for the service campaign and current opt-outs must be excluded.</span>
   </label>
   {error&&<p role="alert" className="error" style={{margin:0}}>{error}</p>}
   {notice&&<p role="status" style={{margin:0}}>{notice}</p>}
   <div><button type="button" className="btn-primary small" disabled={busy||!file||!certified} onClick={()=>void upload()}>{busy?"Screening and uploading…":"Upload to existing campaign"}</button></div>
  </div>
 </section>;
}

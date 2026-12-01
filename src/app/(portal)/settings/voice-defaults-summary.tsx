"use client";
import {ProfileEditor} from "./voice-profiles/profile-editor";
import "./voice-profiles/voice-defaults-reference.css";
import {useState} from "react";
import {AgentTestCall} from "../agents/agent-test-call";
import "./voice-defaults-summary.css";
type VoiceDefaults={agent_id:string;app_version:number;connection_id:string;caller_number:string;active:boolean};
export type VoiceDefaultsSummaryProps={profile:VoiceDefaults|null;loadError:boolean;testEnabled:boolean};
export function VoiceDefaultsSummary({profile,loadError,testEnabled}:VoiceDefaultsSummaryProps){
 const [notice,setNotice]=useState("");
 const [editorOpen,setEditorOpen]=useState(false);
 const fields=[{label:"Sarvam Agent ID",value:profile?.agent_id??"",copy:true,icon:"M12 2 21 6v7c0 5-4 8-9 10C7 21 3 18 3 13V6zM9 12l2 2 4-5"},{label:"Committed Agent Version",value:profile?String(profile.app_version):"",copy:false,icon:"M7 7h10v10H7zM9 2v5m6-5v5M9 17v5m6-5v5M2 9h5m-5 6h5m10-6h5m-5 6h5"},{label:"Telephony Connection ID / Name",value:profile?.connection_id??"",copy:true,icon:"M12 3v6M5 15v-3h14v3M9 3h6v6H9zM2 15h6v6H2zM16 15h6v6h-6z"},{label:"Connected Caller Number",value:profile?.caller_number??"",copy:true,icon:"M5 3h4l1 5-2 2a15 15 0 0 0 6 6l2-2 5 1v4c0 2-2 3-4 2C9 19 5 15 3 7c-1-2 0-4 2-4Z"}];
 return <section className="settings-ref-card settings-voice-summary" aria-label="Global AI Calling Defaults">
 <div className="settings-voice-actions"><h2 className="settings-voice-defaults-heading"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M2 12h2m3-5v10m3-13v16m4-18v20m3-15v10m3-7v4m2-2h1"/></svg>Voice Agent Defaults</h2><div className="settings-voice-controls"><AgentTestCall dealerships={[]} profiles={[]} campaigns={[]} enabled={testEnabled} loadError={loadError} globalProfile={profile?.active?profile:null} compactTrigger/><button type="button" className="settings-voice-edit" aria-label="Edit global voice defaults" title="Edit global voice defaults" disabled={loadError} onClick={()=>setEditorOpen(true)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 16 12-12 4 4-12 12-5 1zM14 6l4 4"/></svg></button></div></div>
 <div className="settings-voice-fields">{fields.map(f=><div className="settings-voice-field" key={f.label}><div className="settings-voice-label"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={f.icon}/></svg><span title={f.label}>{f.label}</span></div><div className="settings-voice-value"><span title={f.value||"Not configured"}>{f.value||"Not configured"}</span>{f.copy&&<button type="button" disabled={!f.value} title={"Copy "+f.label} aria-label={"Copy "+f.label} onClick={async()=>{try{await navigator.clipboard.writeText(f.value);setNotice(f.label+" copied.");}catch{setNotice("Unable to copy. Please try again.");}}}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg></button>}</div></div>)}</div>
 {loadError?<p role="alert">Unable to load voice defaults.</p>:!profile?.active?<p role="status">Global voice defaults are inactive or not configured.</p>:null}{notice&&<p role="status" className="settings-voice-notice">{notice}</p>}
 {editorOpen&&<ProfileEditor profile={profile} onDismiss={()=>setEditorOpen(false)} onSaved={()=>{setEditorOpen(false);setNotice("Global voice defaults saved.");}}/>}
 </section>;
}

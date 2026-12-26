"use client";
import {VoiceWaveform} from "./motion/voice-waveform";
import {useRef,useState} from "react";
const time=(seconds:number)=>{const n=Math.max(0,Math.floor(seconds));return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");};
export function CallRecordingPlayer({callId,duration}:{callId:string;duration:string|number|null|undefined}){
 const mediaRef=useRef<HTMLAudioElement>(null);
 const fileRef=useRef<HTMLInputElement>(null);
 const [revision,setRevision]=useState(0),[uploading,setUploading]=useState(false),[message,setMessage]=useState("");
 async function replaceRecording(file:File){
  if(!window.confirm("Replace the audio played for this call? Transcript, summary, ratings and other call data will remain unchanged."))return;
  setUploading(true);setMessage("");
  try{const body=new FormData();body.set("id",callId);body.set("file",file);
   const response=await fetch("/api/reports/recording/upload",{method:"POST",body});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Upload failed");
   mediaRef.current?.pause();setCurrent(0);setMediaDuration(null);setError(false);setRevision(n=>n+1);setMessage("Recording replaced. All call details remain unchanged.");
  }catch(e){setMessage(e instanceof Error?e.message:"Upload failed");}finally{setUploading(false);if(fileRef.current)fileRef.current.value="";}
 }

 const [current,setCurrent]=useState(0),[mediaDuration,setMediaDuration]=useState<number|null>(null),[error,setError]=useState(false);
 const stored=duration!==null&&duration!==undefined&&duration!==""&&Number.isFinite(Number(duration))&&Number(duration)>=0?Number(duration):null;
 const total=mediaDuration??stored;
 return <div style={{maxWidth:440}}><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:6,fontVariantNumeric:"tabular-nums"}}><strong>{time(current)} / {total===null?"—":time(total)}</strong><small className="muted">{mediaDuration===null?"Call duration":"Recording duration"}</small></div><VoiceWaveform mediaRef={mediaRef}/><audio ref={mediaRef} controls preload="metadata" style={{width:"100%"}} src={"/api/reports/recording?id="+encodeURIComponent(callId)+"&revision="+revision} onLoadedMetadata={e=>{const d=e.currentTarget.duration;if(Number.isFinite(d)&&d>=0)setMediaDuration(d);setError(false);}} onDurationChange={e=>{const d=e.currentTarget.duration;if(Number.isFinite(d)&&d>=0)setMediaDuration(d);}} onTimeUpdate={e=>setCurrent(e.currentTarget.currentTime)} onError={()=>setError(true)}/><div style={{marginTop:8,display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}><input ref={fileRef} type="file" accept=".wav,.mp3,.m4a,audio/wav,audio/mpeg,audio/mp4" aria-label="Choose replacement call recording" style={{display:"none"}} onChange={e=>{const file=e.target.files?.[0];if(file)void replaceRecording(file);}}/><button type="button" disabled={uploading} onClick={()=>fileRef.current?.click()} aria-label={uploading?"Uploading replacement recording":"Replace recording"} title={uploading?"Uploading replacement recording…":"Replace recording · WAV, MP3 or M4A · max 25 MB"} style={{width:28,height:28,padding:0,display:"inline-flex",alignItems:"center",justifyContent:"center",border:"1px solid #d1d5db",borderRadius:7,background:"transparent",color:"#64748b",boxShadow:"none",cursor:uploading?"wait":"pointer",opacity:uploading?.5:1}}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.8-4M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.8 4M20 20v-4h-4"/></svg></button></div>{message&&<p role="status" className="muted">{message}</p>}{error&&<p role="alert" className="muted">Recording could not be loaded from Sarvam. The duration above is the stored call duration, not verified audio length.</p>}</div>;
}

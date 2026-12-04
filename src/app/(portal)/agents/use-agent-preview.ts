"use client";
import {useEffect,useRef,useState} from "react";
export function useAgentPreview(){
 const audio=useRef<HTMLAudioElement|null>(null),urls=useRef(new Map<string,string>()),request=useRef<AbortController|null>(null),token=useRef(0);
 const [state,setState]=useState<{id:string;status:"loading"|"playing"|"paused"|"error";message?:string}|null>(null);
 function stop(){++token.current;request.current?.abort();request.current=null;if(audio.current){audio.current.onended=null;audio.current.onerror=null;audio.current.pause();audio.current=null;}setState(null);}
 useEffect(()=>{const cached=urls.current;return()=>{++token.current;request.current?.abort();audio.current?.pause();audio.current=null;for(const url of cached.values())URL.revokeObjectURL(url);cached.clear();};},[]);
 async function toggle(id:string,version:number){
  const key=id+":"+version;
  if(state?.id===key&&state.status==="loading"){stop();return;}
  if(state?.id===key&&audio.current&&state.status==="playing"){audio.current.pause();setState({id:key,status:"paused"});return;}
  if(state?.id===key&&audio.current&&state.status==="paused"){try{await audio.current.play();}catch{setState({id:key,status:"paused",message:"Tap Play again to resume."});}return;}
  stop();const current=token.current;setState({id:key,status:"loading"});
  try{
   let url=urls.current.get(key);
   if(!url){const ctrl=new AbortController();request.current=ctrl;const r=await fetch("/api/sarvam/voice-preview",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({agent:id,version}),signal:ctrl.signal});if(!r.ok){const d=await r.json();throw Error(d.error??"Voice sample unavailable.");}if(!r.headers.get("content-type")?.startsWith("audio/wav"))throw Error("Invalid audio response.");const blob=await r.blob();if(current!==token.current)return;url=URL.createObjectURL(blob);urls.current.set(key,url);}
   if(current!==token.current)return;
   const player=new Audio(url);audio.current=player;
   player.onplaying=()=>{if(current===token.current)setState({id:key,status:"playing"});};
   player.onended=()=>{if(current===token.current){audio.current=null;setState(null);}};
   player.onerror=()=>{if(current===token.current){audio.current=null;setState({id:key,status:"error",message:"Audio playback failed."});}};
   try{await player.play();}catch{if(current===token.current)setState({id:key,status:"paused",message:"Sample ready. Tap Play to listen."});}
  }catch(e){if(current===token.current)setState({id:key,status:"error",message:e instanceof Error?e.message:"Voice sample unavailable."});}
 }
 return {state,toggle,stop};
}

"use client";
import {useEffect,useState,useCallback,useMemo,type ReactNode} from "react";
import {useParams,useSearchParams,useRouter} from "next/navigation";
import {PortalSkeleton} from "./portal-skeleton";
export const PORTAL_REFRESH_EVENT="frontier:portal-data-refresh";
export function refreshPortalData(){window.dispatchEvent(new Event(PORTAL_REFRESH_EVENT));}
export function usePortalRouter(){const router=useRouter();return useMemo(()=>({...router,refresh:()=>{refreshPortalData();router.refresh();}}),[router]);}
export function PortalData<T>({module,title,query=false,campaignId=false,endpoint,children}:{module:string;title:string;query?:boolean;campaignId?:boolean;endpoint?:string;children:(data:T)=>ReactNode}){
 const params=useParams(),search=useSearchParams();
 const qs=new URLSearchParams(query?search.toString():"");
 if(campaignId&&typeof params.id==="string")qs.set("id",params.id);
 const url=(endpoint??"/api/portal/page-data/"+module)+(qs.size?"?"+qs.toString():"");
 const [revision,setRevision]=useState(0),[result,setResult]=useState<{scope:string;data:T}|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const scope=module+(campaignId?":"+String(params.id??""):"");
 const data=result?.scope===scope?result.data:null;
 const reload=useCallback(()=>setRevision(v=>v+1),[]);
 useEffect(()=>{window.addEventListener(PORTAL_REFRESH_EVENT,reload);return()=>window.removeEventListener(PORTAL_REFRESH_EVENT,reload);},[reload]);
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError("");
  async function load(){
   try{
    const response=await fetch(url,{cache:"no-store",signal:controller.signal});
    if(response.redirected){const target=new URL(response.url);if(target.origin===window.location.origin){window.location.assign(target.pathname+target.search);return;}}
    if(!response.ok)throw Error("Page data unavailable");
    const next:T=await response.json();if(!controller.signal.aborted)setResult({scope,data:next});
   }catch{if(!controller.signal.aborted)setError("Could not load "+title+". Please retry.");}
   finally{if(!controller.signal.aborted)setLoading(false);}
  }
  void load();return()=>controller.abort();
 },[url,revision,title,scope]);
 return <>{!data&&(error?<section className="crm-panel"><h1>{title}</h1></section>:<PortalSkeleton module={module} title={title}/>)}{error&&<p role="alert">{error} <button type="button" className="btn-outline" onClick={reload}>Retry</button></p>}{data&&<>{loading&&<span className="sr-only" role="status">Refreshing {title}…</span>}{children(data)}</>}</>;
}

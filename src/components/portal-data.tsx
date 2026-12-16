"use client";
import {createContext,useContext,useEffect,useState,useCallback,useMemo,type ReactNode} from "react";
import {useParams,useSearchParams,useRouter} from "next/navigation";
import {PortalSkeleton} from "./portal-skeleton";
import {createPortalPageCache} from "@/lib/portal-page-cache";
export const PORTAL_REFRESH_EVENT="frontier:portal-data-refresh";
export function refreshPortalData(){window.dispatchEvent(new Event(PORTAL_REFRESH_EVENT));}
export function usePortalRouter(){const router=useRouter();return useMemo(()=>({...router,refresh:()=>{refreshPortalData();router.refresh();}}),[router]);}
const CacheContext=createContext<ReturnType<typeof createPortalPageCache>|null>(null);
// Cache summary views only; never cache customer records or operational forms.
export function PortalCacheProvider({children}:{children:ReactNode}){
 const [cache]=useState(createPortalPageCache);
 useEffect(()=>{
  const clear=()=>cache.clear();
  const onVisibility=()=>{if(document.visibilityState==="hidden")clear();};
  window.addEventListener(PORTAL_REFRESH_EVENT,clear);
  window.addEventListener("pagehide",clear);
  document.addEventListener("visibilitychange",onVisibility);
  return ()=>{clear();window.removeEventListener(PORTAL_REFRESH_EVENT,clear);window.removeEventListener("pagehide",clear);document.removeEventListener("visibilitychange",onVisibility);};
 },[cache]);
 return <CacheContext.Provider value={cache}>{children}</CacheContext.Provider>;
}
export function PortalData<T>({module,title,query=false,campaignId=false,endpoint,children}:{module:string;title:string;query?:boolean;campaignId?:boolean;endpoint?:string;children:(data:T)=>ReactNode}){
 const params=useParams(),search=useSearchParams(),cache=useContext(CacheContext);
 const qs=new URLSearchParams(query?search.toString():"");
 if(campaignId&&typeof params.id==="string")qs.set("id",params.id);
 const url=(endpoint??"/api/portal/page-data/"+module)+(qs.size?"?"+qs.toString():"");
 const canCache=!!cache&&(module==="dashboard"||(module==="campaigns"&&!qs.has("create")))&&!campaignId&&!endpoint;
 const [revision,setRevision]=useState(0),[result,setResult]=useState<{scope:string;data:T}|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const scope=module+":"+url;
 const data=result?.scope===scope?result.data:(!error&&canCache?cache?.read<T>(scope)??null:null);
 const reload=useCallback(()=>{cache?.clear();if(canCache)setResult(null);setRevision(v=>v+1);},[cache,canCache]);
 useEffect(()=>{window.addEventListener(PORTAL_REFRESH_EVENT,reload);return()=>window.removeEventListener(PORTAL_REFRESH_EVENT,reload);},[reload]);
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError("");
  let active=true;
  async function request(signal:AbortSignal){
   const response=await fetch(url,{cache:"no-store",signal});
   if(response.redirected){const target=new URL(response.url);if(target.origin===window.location.origin){cache?.clear();window.location.assign(target.pathname+target.search);}throw Error("Page redirected");}
   if(!response.ok)throw Error("Page data unavailable");
   return await response.json() as T;
  }
  async function load(){
   try{
    const next=canCache&&cache?await cache.load(scope,request):await request(controller.signal);
    if(active)setResult({scope,data:next});
   }catch{if(active){if(canCache)setResult(null);setError("Could not load "+title+". Please retry.");}}
   finally{if(active)setLoading(false);}
  }
  void load();return()=>{active=false;controller.abort();};
 },[url,revision,title,scope,canCache,cache]);
 return <>{!data&&(error?<section className="crm-panel"><h1>{title}</h1></section>:<PortalSkeleton module={module} title={title}/>)}{error&&<p role="alert">{error} <button type="button" className="btn-outline" onClick={reload}>Retry</button></p>}{data&&<>{loading&&<span className="sr-only" role="status">Refreshing {title}…</span>}{children(data)}</>}</>;
}

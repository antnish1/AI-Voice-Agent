"use client";
import {createContext,useContext,useEffect,useState,useCallback,useMemo,type ReactNode} from "react";
import {useParams,useSearchParams,useRouter} from "next/navigation";
import {PortalSkeleton} from "./portal-skeleton";
import {createPortalPageCache} from "@/lib/portal-page-cache";
export const PORTAL_REFRESH_EVENT="frontier:portal-data-refresh";
export function refreshPortalData(){window.dispatchEvent(new Event(PORTAL_REFRESH_EVENT));}
export function usePortalRouter(){const router=useRouter();return useMemo(()=>({...router,refresh:()=>{refreshPortalData();router.refresh();}}),[router]);}
const CacheContext=createContext<ReturnType<typeof createPortalPageCache>|null>(null);
// Short-lived, account/dealership-scoped memory for directory views only.
// No persistent storage, background prefetch of customer data, or caching of privileged settings/forms.
const CACHEABLE_MODULES=new Set(["dashboard","campaigns","customers","call-logs","appointments","callbacks","driver-assignments","pickup-drop","reports"]);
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
export function PortalData<T>({module,title,query=false,campaignId=false,endpoint,children}:{module:string;title:string;query?:boolean;campaignId?:boolean;endpoint?:string;children:(data:T,refresh:()=>void)=>ReactNode}){
 const params=useParams(),search=useSearchParams(),cache=useContext(CacheContext);
 const qs=new URLSearchParams(query?search.toString():"");
 if(campaignId&&typeof params.id==="string")qs.set("id",params.id);
 const base=endpoint??"/api/portal/page-data/"+module;
 const url=base+(qs.size?(base.includes("?")?"&":"?")+qs.toString():"");
 const canCache=!!cache&&CACHEABLE_MODULES.has(module)&&!qs.has("create")&&!campaignId&&(!endpoint||endpoint==="/api/customers/page-data"||endpoint==="/api/reports/data?mode=summary");
 const [revision,setRevision]=useState(0),[result,setResult]=useState<{scope:string;data:T}|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const scope=module+":"+url;
 const data=result?.scope===scope?result.data:(!error&&canCache?cache?.read<T>(scope)??null:null);
 const reload=useCallback(()=>{cache?.clear();setRevision(v=>v+1);},[cache]);
 useEffect(()=>{
  const onVisibility=()=>{if(document.visibilityState==="visible"&&canCache){setResult(null);reload();}};
  window.addEventListener(PORTAL_REFRESH_EVENT,reload);
  document.addEventListener("visibilitychange",onVisibility);
  return()=>{window.removeEventListener(PORTAL_REFRESH_EVENT,reload);document.removeEventListener("visibilitychange",onVisibility);};
 },[reload,canCache]);
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError("");
  let active=true;
  async function request(signal:AbortSignal){
   const timeoutController=new AbortController();
   const abort=()=>timeoutController.abort();
   signal.addEventListener("abort",abort,{once:true});if(signal.aborted)abort();
   const timer=window.setTimeout(abort,45000);
   try{
   const response=await fetch(url,{cache:"no-store",signal:timeoutController.signal});
   if(response.redirected){const target=new URL(response.url);if(target.origin===window.location.origin){cache?.clear();window.location.assign(target.pathname+target.search);}throw Error("Page redirected");}
   if(response.status===401||response.status===403)cache?.clear();
   if(!response.ok)throw Error("Page data unavailable");
   return await response.json() as T;
   }finally{window.clearTimeout(timer);signal.removeEventListener("abort",abort);}
  }
  async function load(){
   try{
    const cached=canCache&&cache?.isFresh(scope)?cache.read<T>(scope):undefined;
    const next=cached!==undefined?cached:canCache&&cache?await cache.load(scope,request):await request(controller.signal);
    if(active)setResult({scope,data:next});
   }catch{if(active){setResult(null);setError("Could not load "+title+". Please retry.");}}
   finally{if(active)setLoading(false);}
  }
  void load();return()=>{active=false;controller.abort();};
 },[url,revision,title,scope,canCache,cache]);
 return <>{!data&&(error?<section className="crm-panel"><h1>{title}</h1></section>:<PortalSkeleton module={module} title={title}/>)}{error&&<p role="alert">{error} <button type="button" className="btn-outline" onClick={reload}>Retry</button></p>}{data&&<>{loading&&<span className="sr-only" role="status">Refreshing {title}…</span>}{children(data,refreshPortalData)}</>}</>;
}

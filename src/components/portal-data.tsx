"use client";
import {createContext,useContext,useEffect,useState,useCallback,useMemo,type ReactNode} from "react";
import {useParams,useSearchParams,useRouter} from "next/navigation";
import {PortalSkeleton} from "./portal-skeleton";
import {createPortalPageCache} from "@/lib/portal-page-cache";
export const PORTAL_REFRESH_EVENT="frontier:portal-data-refresh";
export function refreshPortalData(){window.dispatchEvent(new Event(PORTAL_REFRESH_EVENT));}
export function usePortalRouter(){const router=useRouter();return useMemo(()=>({...router,refresh:()=>{refreshPortalData();router.refresh();}}),[router]);}
const CacheContext=createContext<ReturnType<typeof createPortalPageCache>|null>(null);
// Short-lived, account/dealership-scoped memory for read-only portal views.
// No persistent storage, background prefetch of customer data, or caching of privileged settings/forms.
const CACHEABLE_MODULES=new Set(["dashboard","campaigns","customers","call-logs","appointments","callbacks","driver-assignments","pickup-drop","reports","campaign-outbound","campaign-progress"]);
export function PortalCacheProvider({children}:{children:ReactNode}){
 const [cache]=useState(createPortalPageCache);
 useEffect(()=>{
  const clear=()=>cache.clear();
  window.addEventListener(PORTAL_REFRESH_EVENT,clear);
  window.addEventListener("pagehide",clear);
  return ()=>{clear();window.removeEventListener(PORTAL_REFRESH_EVENT,clear);window.removeEventListener("pagehide",clear);};
 },[cache]);
 return <CacheContext.Provider value={cache}>{children}</CacheContext.Provider>;
}
export function PortalData<T>({module,title,query=false,campaignId=false,endpoint,children}:{module:string;title:string;query?:boolean;campaignId?:boolean;endpoint?:string;children:(data:T,refresh:()=>void)=>ReactNode}){
 const params=useParams(),search=useSearchParams(),cache=useContext(CacheContext);
 const qs=new URLSearchParams(query?search.toString():"");
 if(campaignId&&typeof params.id==="string")qs.set("id",params.id);
 const base=endpoint??"/api/portal/page-data/"+module;
 const url=base+(qs.size?(base.includes("?")?"&":"?")+qs.toString():"");
 const canCache=!!cache&&CACHEABLE_MODULES.has(module)&&!qs.has("create")&&(!campaignId||module==="campaign-outbound"||module==="campaign-progress")&&(!endpoint||endpoint==="/api/customers/page-data"||endpoint==="/api/reports/data?mode=summary");
 const [revision,setRevision]=useState(0),[result,setResult]=useState<{scope:string;data:T}|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[accessDenied,setAccessDenied]=useState(false);
 const scope=module+":"+url;
 const data=accessDenied?null:result?.scope===scope?result.data:(!error&&canCache?cache?.read<T>(scope)??null:null);
 const reload=useCallback(()=>{cache?.clear();setAccessDenied(false);setRevision(v=>v+1);},[cache]);
 useEffect(()=>{
  window.addEventListener(PORTAL_REFRESH_EVENT,reload);
  return()=>{window.removeEventListener(PORTAL_REFRESH_EVENT,reload);};
 },[reload]);
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError("");
  let active=true;
  async function request(signal:AbortSignal){
   const timeoutController=new AbortController();
   const abort=()=>timeoutController.abort();
   signal.addEventListener("abort",abort,{once:true});if(signal.aborted)abort();
   const timer=window.setTimeout(abort,45000);
   try{
   // Campaigns can briefly fail while lifecycle and call summaries are being fetched.
   // Retry transient failures only; never retry authorization failures or redirects.
   const campaigns=module==="campaigns";
   for(let attempt=0;;attempt++){
    try{
     const response=await fetch(url,{cache:"no-store",signal:timeoutController.signal});
     if(response.redirected){const target=new URL(response.url);if(target.origin===window.location.origin){cache?.clear();window.location.assign(target.pathname+target.search);}throw Error("Page redirected");}
     if(response.status===401||response.status===403){cache?.clear();throw Error("Unauthorized");}
     if(!response.ok){
      if(!campaigns||attempt>=2||![429,500,502,503,504].includes(response.status))throw Error("Page data unavailable");
     }else return await response.json() as T;
    }catch(error){
     if(!campaigns||attempt>=2||timeoutController.signal.aborted||error instanceof Error&&["Unauthorized","Page redirected","Page data unavailable"].includes(error.message))throw error;
    }
    await new Promise<void>((resolve,reject)=>{
     const timer=window.setTimeout(()=>{timeoutController.signal.removeEventListener("abort",onAbort);resolve();},attempt===0?700:1500);
     const onAbort=()=>{window.clearTimeout(timer);reject(new DOMException("Aborted","AbortError"));};
     if(timeoutController.signal.aborted)onAbort();
     else timeoutController.signal.addEventListener("abort",onAbort,{once:true});
    });
   }
   }finally{window.clearTimeout(timer);signal.removeEventListener("abort",abort);}
  }
  async function load(){
   try{
    const cached=canCache?cache?.read<T>(scope):undefined;
    // Keep previously visited pages visible immediately. Revalidate stale
    // data in the background without replacing the UI with a skeleton.
    if(cached!==undefined&&active)setResult({scope,data:cached});
    const next=cached!==undefined&&cache?.isFresh(scope)?cached:canCache&&cache?await cache.load(scope,request):await request(controller.signal);
    if(module==="campaign-outbound"&&next&&typeof next==="object"&&"navigateTo" in next){
     const destination=next.navigateTo,requestedId=qs.get("id");
     // Allow only the same, already authorized campaign's Progress page.
     if(typeof destination!=="string"||!requestedId||destination!=="/campaigns/"+requestedId+"/progress")throw Error("Invalid campaign navigation");
     window.location.replace(destination);
     return;
    }
    if(active)setResult({scope,data:next});
   }catch(cause){if(active){
     if(cause instanceof Error&&cause.message==="Unauthorized"){
      cache?.clear();setResult(null);setAccessDenied(true);setError("Your session or access has changed. Please sign in again.");
     }else if(cached===undefined){
      setResult(previous=>module==="campaigns"&&previous?.scope===scope?previous:null);
      setError("Could not load "+title+". Please retry.");
     }
    }}
   finally{if(active)setLoading(false);}
  }
  void load();return()=>{active=false;controller.abort();};
 },[url,revision,title,scope,canCache,cache]);
 return <>{!data&&(error?(module==="campaigns"?<section className="ps-campaign-unavailable" role="alert" aria-label="Campaigns unavailable"><div><strong>Campaigns are temporarily unavailable</strong><span>We couldn't retrieve the current records. Your campaigns have not been changed.</span></div><button type="button" className="btn-outline" onClick={reload}>Try again</button></section>:module==="campaign-outbound"?<section className="ps-campaign-unavailable" role="alert" aria-label="Campaign Review unavailable"><div><strong>Campaign Review is unavailable</strong><span>We couldn't load the review. Please retry; no campaign data was changed.</span></div><button type="button" className="btn-outline" onClick={reload}>Try again</button></section>:<section className="crm-panel"><h1>{title}</h1></section>):<PortalSkeleton module={module} title={title}/>)}{error&&!data&&module!=="campaigns"&&module!=="campaign-outbound"&&<p role="alert">{error} <button type="button" className="btn-outline" onClick={reload}>Retry</button></p>}{data&&<>{loading&&<span className="sr-only" role="status">Refreshing {title}…</span>}{children(data,refreshPortalData)}</>}</>;
}

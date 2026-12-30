"use client";
import Link from "next/link";
import {prefetchPortalRoute} from "@/components/portal-data";
import {useState,useEffect,useRef,type ComponentProps} from "react";
import {usePathname,useSearchParams,useRouter} from "next/navigation";
export function LoadingLink({children,loadingLabel="Opening…",onClick,onMouseEnter,onFocus,intentPrefetch=false,...props}:ComponentProps<typeof Link>&{loadingLabel?:string;intentPrefetch?:boolean}){
 const [pending,setPending]=useState(false),locked=useRef(false);
 const pathname=usePathname(),search=useSearchParams().toString(),router=useRouter();
 const prefetched=useRef("");
 function prepare(href:string){if(prefetched.current===href)return;const destination=new URL(href,window.location.href);if(destination.origin!==window.location.origin||destination.pathname===pathname)return;prefetched.current=href;prefetchPortalRoute(destination.pathname);if(intentPrefetch)router.prefetch(destination.pathname+destination.search);}
 useEffect(()=>{prefetched.current="";},[pathname]);
 useEffect(()=>{locked.current=false;setPending(false);},[pathname,search]);
 useEffect(()=>{if(!pending)return;const reset=()=>{locked.current=false;setPending(false);};const t=window.setTimeout(reset,30000);window.addEventListener("pageshow",reset);return()=>{window.clearTimeout(t);window.removeEventListener("pageshow",reset);};},[pending]);
 return <Link {...props} prefetch={intentPrefetch?false:props.prefetch} onMouseEnter={e=>{onMouseEnter?.(e);prepare(e.currentTarget.href);}} onFocus={e=>{onFocus?.(e);prepare(e.currentTarget.href);}} aria-busy={pending} aria-disabled={pending} onClick={e=>{
  if(e.button!==0||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||props.target==="_blank"){onClick?.(e);return;}
  if(locked.current){e.preventDefault();return;}
  onClick?.(e);if(e.defaultPrevented)return;
  const dest=new URL(e.currentTarget.href,window.location.href);
  if(dest.pathname===window.location.pathname&&dest.search===window.location.search)return;
  locked.current=true;setPending(true);
 }}>{pending?<span className="global-action-feedback"><span className="global-action-spinner" aria-hidden="true"/>{loadingLabel}</span>:children}</Link>;
}

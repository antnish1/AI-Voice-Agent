"use client";
import Link from "next/link";
import {useState,useEffect,useRef,type ComponentProps} from "react";
import {usePathname,useSearchParams} from "next/navigation";
import {flushSync} from "react-dom";
export function LoadingLink({children,loadingLabel="Opening…",onClick,...props}:ComponentProps<typeof Link>&{loadingLabel?:string}){
 const [pending,setPending]=useState(false),locked=useRef(false);
 const pathname=usePathname(),search=useSearchParams().toString();
 useEffect(()=>{locked.current=false;setPending(false);},[pathname,search]);
 useEffect(()=>{if(!pending)return;const reset=()=>{locked.current=false;setPending(false);};const t=window.setTimeout(reset,30000);window.addEventListener("pageshow",reset);return()=>{window.clearTimeout(t);window.removeEventListener("pageshow",reset);};},[pending]);
 return <Link {...props} aria-busy={pending} aria-disabled={pending} onClick={e=>{
  if(e.button!==0||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||props.target==="_blank"){onClick?.(e);return;}
  if(locked.current){e.preventDefault();return;}
  onClick?.(e);if(e.defaultPrevented)return;
  const dest=new URL(e.currentTarget.href,window.location.href);
  if(dest.pathname===window.location.pathname&&dest.search===window.location.search)return;
  locked.current=true;flushSync(()=>setPending(true));
 }}>{pending?<span className="global-action-feedback"><span className="global-action-spinner" aria-hidden="true"/>{loadingLabel}</span>:children}</Link>;
}

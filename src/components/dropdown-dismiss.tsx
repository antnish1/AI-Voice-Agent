"use client";
import {useEffect} from "react";

// Dismiss floating native disclosures across routes, not inline accordions.
const floatingDetails="details.fc-date-details,details.cp-config,details[data-dismiss-outside]";
export function DropdownDismiss(){
 useEffect(()=>{
  function outside(event:PointerEvent){
   const path=event.composedPath();
   for(const panel of document.querySelectorAll<HTMLDetailsElement>(floatingDetails)){
    if(panel.open&&!path.includes(panel))panel.open=false;
   }
  }
  function escape(event:KeyboardEvent){
   if(event.key!=="Escape"||event.defaultPrevented)return;
   const panels=Array.from(document.querySelectorAll<HTMLDetailsElement>(floatingDetails)).filter(p=>p.open);
   if(!panels.length)return;
   const focused=panels.find(p=>p.contains(document.activeElement));
   for(const panel of panels)panel.open=false;
   if(focused){focused.querySelector("summary")?.focus();event.preventDefault();}
  }
  document.addEventListener("pointerdown",outside,true);
  document.addEventListener("keydown",escape);
  return()=>{document.removeEventListener("pointerdown",outside,true);document.removeEventListener("keydown",escape);};
 },[]);
 return null;
}

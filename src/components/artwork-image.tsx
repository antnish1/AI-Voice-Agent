"use client";
import {useState,type ReactNode} from "react";
/** Retain a meaningful illustration if an optional dedicated artwork is not in the supplied pack. */
export function ArtworkImage({name,fallback,className=""}:{name:string;fallback:ReactNode;className?:string}){
 const [failed,setFailed]=useState(false);
 const source=name.includes("empty")?"/assets/artwork/Glossy%20Clipboard%20with%20Megaphone%20and%20Checkmark.png":"/assets/artwork/"+name+".webp";
 return failed?<>{fallback}</>:<img className={"original-artwork "+className} src={source} alt="" decoding="async" onError={()=>setFailed(true)} />;
}

import type {ReactNode} from "react";
import "./empty-state.css";
type Kind="customers"|"campaigns"|"calls"|"reports"|"agents"|"users"|"documents"|"activity"|"appointments"|"approvals"|"pickup";
export function EmptyState({kind,title,description,action,compact=false}:{kind:Kind;title:string;description?:string;action?:ReactNode;compact?:boolean}){
 return <div className={"crm-empty-state"+(compact?" crm-empty-compact":"")}>
 <img className="crm-empty-art" src="/assets/artwork/Glossy%20Clipboard%20with%20Megaphone%20and%20Checkmark.png" alt="" decoding="async" /><h3>{title}</h3>{description&&<p>{description}</p>}{action&&<div className="crm-empty-action">{action}</div>}</div>;
}

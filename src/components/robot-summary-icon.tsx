"use client";
import Image from "next/image";
export type RobotSummaryKind="customers"|"campaigns"|"voice"|"schedule"|"phone";
const assets:Record<RobotSummaryKind,string>={customers:"contacts",campaigns:"campaign",voice:"voice-active",schedule:"calendar",phone:"telephone"};
export function RobotSummaryIcon({kind}:{kind:RobotSummaryKind}){
 return <Image aria-hidden="true" alt="" className="reference-robot-summary-icon" src={"/assets/robot-icons/"+assets[kind]+".png"} width={420} height={420} unoptimized style={{display:"block",width:"100%",height:"100%",minWidth:0,objectFit:"contain"}}/>;
}

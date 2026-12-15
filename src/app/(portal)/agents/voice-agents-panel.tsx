"use client";
import {PortalData} from "@/components/portal-data";
import type {loadPageData} from "./page-data";

import {AgentsDirectory} from "./agents-directory";
import {AgentTestCall} from "./agent-test-call";
type Data=NonNullable<Awaited<ReturnType<typeof loadPageData>>>;
export function VoiceAgentsPanel(){return <PortalData<Data> module="agents" title="AI Voice Agents" query >{data=><PageView data={data}/>}</PortalData>;}
function PageView({data}:{data:Data}){
 const {header,...props}=data;
 return <AgentsDirectory {...props} headerAction={<AgentTestCall {...header}/>}/>;
}

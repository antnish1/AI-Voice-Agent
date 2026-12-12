"use client";
import {PortalData} from "@/components/portal-data";
import type {loadPageData} from "./page-data";

import {CallLogsDirectory} from "./call-logs-directory";
type Data=NonNullable<Awaited<ReturnType<typeof loadPageData>>>;
export default function Page(){return <PortalData<Data> module="call-logs" title="Call Logs" query >{data=><PageView data={data}/>}</PortalData>;}
function PageView({data}:{data:Data}){
 return <CallLogsDirectory key={data.initialSearch} {...data}/>;
}

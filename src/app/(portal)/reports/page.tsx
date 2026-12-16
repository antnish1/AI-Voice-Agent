"use client";
import type {ComponentProps} from "react";
import {PortalData} from "@/components/portal-data";
import {ReportsDirectory} from "./reports-directory";

type ReportsData=Omit<ComponentProps<typeof ReportsDirectory>,"onRefresh">;
export default function Reports(){
 return <PortalData<ReportsData> module="reports" title="Reports" endpoint="/api/reports/data?mode=summary">{(data,refresh)=><ReportsDirectory {...data} onRefresh={refresh}/>}</PortalData>;
}

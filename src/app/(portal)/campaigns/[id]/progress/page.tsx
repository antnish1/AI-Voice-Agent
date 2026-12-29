"use client";
import {PortalData} from "@/components/portal-data";
import type {loadPageData} from "./page-data";

import {CampaignProgress} from "../../campaign-progress";
import "../../campaign-progress-layout-fix.css";
type Data=NonNullable<Awaited<ReturnType<typeof loadPageData>>>;
export default function Page(){return <PortalData<Data> module="campaign-progress" title="Campaign Progress" campaignId >{data=><PageView data={data}/>}</PortalData>;}
function PageView({data}:{data:Data}){
 return <CampaignProgress {...data}/>;
}

"use client";
import {PortalData} from "@/components/portal-data";
import type {loadPageData} from "./page-data";
import "./campaigns-reference.css";
import {CampaignList} from "./campaign-list";
type Data=NonNullable<Awaited<ReturnType<typeof loadPageData>>>;
export default function Page(){return <PortalData<Data> module="campaigns" title="Campaigns" query >{data=><PageView data={data}/>}</PortalData>;}
function PageView({data}:{data:Data}){
 return <CampaignList {...data}/>;
}

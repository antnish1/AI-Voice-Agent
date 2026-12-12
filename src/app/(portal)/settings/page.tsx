"use client";
import {PortalData} from "@/components/portal-data";
import type {loadPageData} from "./page-data";
import "./dealership-layout.css";
import "./settings-toast.css";
import {SettingsDirectory} from "./settings-directory";
type Data=NonNullable<Awaited<ReturnType<typeof loadPageData>>>;
export default function Page(){return <PortalData<Data> module="settings" title="Settings" >{data=><PageView data={data}/>}</PortalData>;}
function PageView({data}:{data:Data}){
 return <SettingsDirectory {...data}/>;
}

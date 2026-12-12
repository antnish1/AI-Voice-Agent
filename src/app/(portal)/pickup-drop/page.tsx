"use client";
import {PortalData} from "@/components/portal-data";
import type {loadPageData} from "./page-data";

import {SarvamRequestQueue} from "../sarvam-request-queue";
import {WorkflowManager} from "../workflow-manager";
import {PickupDropDirectory} from "./pickup-drop-directory";
type Data=NonNullable<Awaited<ReturnType<typeof loadPageData>>>;
export default function Page(){return <PortalData<Data> module="pickup-drop" title="Pickup & Drop" >{data=><PageView data={data}/>}</PortalData>;}
function PageView({data}:{data:Data}){
 const {requests,...props}=data;
 return <PickupDropDirectory><SarvamRequestQueue requests={requests}/><WorkflowManager kind="pickup-drop" {...props}/></PickupDropDirectory>;
}

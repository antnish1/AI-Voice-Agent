"use client";
import {PortalData} from "@/components/portal-data";
import type {loadPageData} from "./page-data";

import {DocumentsClient} from "./documents-client";
type Data=NonNullable<Awaited<ReturnType<typeof loadPageData>>>;
export default function Page(){return <PortalData<Data> module="documents" title="Documents" >{data=><PageView data={data}/>}</PortalData>;}
function PageView({data}:{data:Data}){
 return <DocumentsClient {...data}/>;
}

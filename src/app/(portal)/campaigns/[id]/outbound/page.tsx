"use client";
import {PortalData} from "@/components/portal-data";
import type {loadPageData} from "./page-data";

import {CampaignReview} from "../../campaign-review";
type Data=NonNullable<Awaited<ReturnType<typeof loadPageData>>>;
export default function Page(){return <PortalData<Data> module="campaign-outbound" title="Campaign Review" campaignId >{data=><PageView data={data}/>}</PortalData>;}
function PageView({data}:{data:Data}){
 // PortalData navigates before rendering this API-only response.
 if("navigateTo" in data)return null;
 return <main className="review-reference-page"><CampaignReview {...data}/></main>;
}

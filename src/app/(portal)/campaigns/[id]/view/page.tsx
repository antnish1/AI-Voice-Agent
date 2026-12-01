import {redirect} from "next/navigation";
import {requireCampaignDetail} from "@/lib/campaign-detail-access";
export default async function ViewCampaign({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const {campaign}=await requireCampaignDetail(id);
 redirect("/campaigns/"+campaign.id+"/outbound");
}

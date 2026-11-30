import {NextResponse} from "next/server";
import {requireItSuperUser} from "@/lib/it-access";
import {syncCampaignStatuses} from "@/lib/sarvam/sync-campaign-status";
export const runtime="nodejs";
export const maxDuration=60;
export async function POST(){
 try{const {supabase}=await requireItSuperUser();const result=await syncCampaignStatuses(supabase);return NextResponse.json(result,{status:result.failed||result.incomplete?503:200,headers:{"Cache-Control":"no-store"}});}catch{return NextResponse.json({error:"Unable to refresh campaign statuses"},{status:403});}
}

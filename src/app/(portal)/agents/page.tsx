import {redirect} from "next/navigation";
import {requireItSuperUser} from "@/lib/it-access";
export default async function Page({searchParams}:{searchParams:Promise<{campaign?:string}>}){
 await requireItSuperUser();
 const {campaign}=await searchParams;
 const params=new URLSearchParams({tab:"voice"});
 if(campaign)params.set("campaign",campaign);
 redirect("/settings?"+params.toString());
}

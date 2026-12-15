"use client";
import {useCallback} from "react";
import {useRouter} from "next/navigation";
import {CampaignWizard} from "../wizard";
import "../campaigns-reference.css";
type Props=Omit<React.ComponentProps<typeof CampaignWizard>,"onClose">;
export function DirectCampaignWizard(props:Props){
 const router=useRouter();
 const close=useCallback((_changed:boolean)=>{router.replace("/campaigns");},[router]);
 return <CampaignWizard {...props} onClose={close}/>;
}

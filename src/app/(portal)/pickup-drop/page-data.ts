import "server-only";

import {requireMembership,canPrepare} from "@/lib/auth";
import {type WorkflowRecord} from "../workflow-manager";

export async function loadPageData(){
 const {supabase,membership}=await requireMembership();
 if(!membership)return null;
 const {data,error}=await supabase.from("crm_pickup_drop").select("*").eq("dealership_id",membership.dealership_id).order("requested_at",{ascending:false}).limit(200);
 if(error)throw new Error("Unable to load pickup-drop records.");
 return {records:(data??[]) as WorkflowRecord[],dealershipId:membership.dealership_id,canManage:canPrepare(membership.role)};
}

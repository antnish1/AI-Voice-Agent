import "server-only";
import {loadSarvamRequests} from "../sarvam-request-data";

import {requireMembership,canPrepare} from "@/lib/auth";
import {isItSuperUser} from "@/lib/it-access";
import {type WorkflowRecord} from "../workflow-manager";

export async function loadPageData(){
 const {supabase,membership,user,memberships}=await requireMembership();
 if(!membership)return null;
 const itUser=isItSuperUser(user.id,user.email??"",memberships.some(m=>m.role==="super_admin")?"super_admin":"");
 let query=supabase.from("crm_pickup_drop").select("*");
 if(!itUser)query=query.eq("dealership_id",membership.dealership_id);
 const {data,error}=await query.order("requested_at",{ascending:false}).limit(500);
 if(error)throw new Error("Unable to load pickup-drop records.");
 let dealershipNames:Record<string,string>={};
 if(itUser){
  const {data:dealers,error:dealerError}=await supabase.from("dealerships").select("id,name").limit(500);
  if(dealerError)throw new Error("Unable to load dealership names.");
  dealershipNames=Object.fromEntries((dealers??[]).map(d=>[d.id,d.name]));
 }else dealershipNames[membership.dealership_id]=membership.dealerships?.name??"Your dealership";
 const requests=await loadSarvamRequests("pickup-drop");
 return {requests,records:(data??[]) as WorkflowRecord[],dealershipId:membership.dealership_id,canManage:canPrepare(membership.role),dealershipNames};
}

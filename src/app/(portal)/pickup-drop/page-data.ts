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
 const recordsPromise=query.order("requested_at",{ascending:false}).limit(500);
 const dealerNamesPromise=itUser?supabase.from("dealerships").select("id,name").limit(500):Promise.resolve({data:null,error:null});
 const [recordResult,dealerResult,requests]=await Promise.all([recordsPromise,dealerNamesPromise,loadSarvamRequests("pickup-drop")]);
 const {data,error}=recordResult;
 if(error)throw new Error("Unable to load pickup-drop records.");
 if(dealerResult.error)throw new Error("Unable to load dealership names.");
 const dealershipNames:Record<string,string>=itUser
  ?Object.fromEntries((dealerResult.data??[]).map(d=>[d.id,d.name]))
  :{[membership.dealership_id]:membership.dealerships?.name??"Your dealership"};
 return {requests,records:(data??[]) as WorkflowRecord[],dealershipId:membership.dealership_id,canManage:canPrepare(membership.role),dealershipNames};
}

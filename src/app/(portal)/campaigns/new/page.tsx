import {requireMembership,canCreateCampaign} from "@/lib/auth";
import {isItSuperUser} from "@/lib/it-access";
import {DirectCampaignWizard} from "./direct-campaign-wizard";

// This route intentionally does not load campaign list data or progress.
export default async function NewCampaign(){
 const {supabase,membership,user,memberships}=await requireMembership();
 if(!membership||!canCreateCampaign(membership.role))return <section className="crm-panel"><h1>Create Campaign</h1><p role="alert">You do not have permission to create campaigns.</p></section>;
 const itUser=isItSuperUser(user.id,user.email??"",memberships.some(m=>m.role==="super_admin")?"super_admin":"");
 const dealerships:{id:string;name:string;configured:boolean}[]=[];
 if(itUser){
  for(let offset=0;;offset+=500){
   const {data,error}=await supabase.from("dealerships").select("id,name").order("id").range(offset,offset+499);
   if(error)throw Error("Could not load dealerships.");
   dealerships.push(...(data??[]).map(d=>({...d,configured:false})));
   if((data??[]).length<500)break;
  }
  dealerships.sort((a,b)=>a.name.localeCompare(b.name));
 }else dealerships.push({id:membership.dealership_id,name:membership.dealerships?.name??"Assigned dealership",configured:false});
 if(!dealerships.length)return <section className="crm-panel"><h1>Create Campaign</h1><p role="alert">No authorized dealerships available.</p></section>;
 const initialDealershipId=dealerships.some(d=>d.id===membership.dealership_id)?membership.dealership_id:dealerships[0].id;
 return <DirectCampaignWizard dealerships={dealerships} initialDealershipId={initialDealershipId} canOpenOutbound={itUser}/>;
}

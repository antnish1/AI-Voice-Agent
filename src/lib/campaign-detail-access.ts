import "server-only";
import {notFound} from "next/navigation";
import {requireMembership} from "@/lib/auth";
import {isItSuperUser} from "@/lib/it-access";
/** Authorize the exact campaign before selecting related records. */
export async function requireCampaignDetail(id:string){
 if(!/^[a-f0-9-]{36}$/i.test(id))notFound();
 const context=await requireMembership();
 const {supabase,user,memberships}=context;
 const itUser=isItSuperUser(user.id,user.email??"",memberships.some(m=>m.role==="super_admin")?"super_admin":"");
 const dealerIds=[...new Set(memberships.filter(m=>m.role!=="super_admin").map(m=>m.dealership_id))];
 if(!itUser&&!dealerIds.length)notFound();
 let query=supabase.from("campaigns").select("id,name,status,dealership_id,created_by").eq("id",id);
 if(!itUser)query=query.in("dealership_id",dealerIds);
 const {data:campaign,error}=await query.maybeSingle();
 if(error||!campaign||(!itUser&&!dealerIds.includes(campaign.dealership_id)))notFound();
 return {...context,campaign,itUser,readOnly:!itUser};
}

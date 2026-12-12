import "server-only";
import {requireItSuperUser} from "@/lib/it-access";

export async function loadPageData(){
 const {supabase}=await requireItSuperUser();
 const {data:profile,error}=await supabase.from("global_voice_defaults").select("agent_id,app_version,connection_id,caller_number,active").eq("singleton",true).maybeSingle();
 if(error)throw Error("Unable to load global voice defaults.");
 return {profile};
}

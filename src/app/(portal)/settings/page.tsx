import {requireMembership} from "@/lib/auth";
import {isItSuperUser} from "@/lib/it-access";
import {SettingsDirectory} from "./settings-directory";
import "./dealership-layout.css";
import "./settings-toast.css";
export default async function Settings(){
 const {membership,user,memberships,supabase}=await requireMembership();if(!membership)return null;
 const it=isItSuperUser(user.id,user.email??"",memberships.some(m=>m.role==="super_admin")?"super_admin":"");
 const result=it?await supabase.from("global_voice_defaults").select("agent_id,app_version,connection_id,caller_number,active").eq("singleton",true).maybeSingle():null;
 return <SettingsDirectory voiceDefaults={it?{profile:result?.data??null,loadError:!!result?.error,testEnabled:process.env.ENABLE_TEST_CALLS==="true"}:undefined} userId={user.id} email={user.email??""} role={membership.role} dealership={membership.dealerships?.name??"Assigned dealership"} displayName={typeof user.user_metadata?.display_name==="string"?user.user_metadata.display_name:""} phone={typeof user.user_metadata?.profile_phone==="string"?user.user_metadata.profile_phone:""} avatarPath={typeof user.user_metadata?.avatar_path==="string"?user.user_metadata.avatar_path:""}/>;
}
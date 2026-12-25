import {NextResponse} from "next/server";
import {requireMembership} from "@/lib/auth";
import {isItSuperUser} from "@/lib/it-access";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const fail=(status:number,error:string)=>NextResponse.json({error},{status,headers});
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const types=new Set(["audio/wav","audio/x-wav","audio/mpeg","audio/mp4","audio/x-m4a"]);
export async function POST(request:Request){
 const {supabase,membership,user,memberships}=await requireMembership();
 if(!membership)return fail(403,"Not authorized");
 if(!["super_admin","dealership_manager","crm_executive"].includes(membership.role))return fail(403,"Recording replacement requires an editor role");
 const form=await request.formData().catch(()=>null);
 const id=form?.get("id"),file=form?.get("file");
 if(typeof id!=="string"||!uuid.test(id))return fail(400,"Invalid call record");
 if(!(file instanceof File)||!types.has(file.type)||file.size===0||file.size>25*1024*1024)return fail(400,"Upload a WAV, MP3 or M4A audio file (maximum 25 MB)");
 const bytes=new Uint8Array(await file.arrayBuffer());
 const ascii=(start:number,length:number)=>String.fromCharCode(...bytes.slice(start,start+length));
 const wav=ascii(0,4)==="RIFF"&&ascii(8,4)==="WAVE";
 const mp3=ascii(0,3)==="ID3"||(bytes[0]===255&&(bytes[1]&224)===224);
 const m4a=ascii(4,4)==="ftyp";
 if(!(wav||mp3||m4a))return fail(400,"File contents are not recognized as supported audio");
 let query=supabase.from("voice_call_records").select("id,dealership_id").eq("id",id);
 const it=isItSuperUser(user.id,user.email??"",memberships.some(m=>m.role==="super_admin")?"super_admin":"");
 if(!it)query=query.eq("dealership_id",membership.dealership_id);
 const {data,error}=await query.maybeSingle();
 if(error||!data)return fail(404,"Call record unavailable");
 // An IT superuser must still select a dealership membership before uploading.
 if(!it&&data.dealership_id!==membership.dealership_id)return fail(403,"Recording belongs to another dealership");
 const path=data.dealership_id+"/"+id;
 const {error:uploadError}=await supabase.storage.from("voice-call-overrides").upload(path,new Blob([bytes],{type:file.type}),{contentType:file.type,upsert:true,cacheControl:"0"});
 if(uploadError)return fail(500,"Unable to save recording replacement");
 return NextResponse.json({ok:true},{headers});
}

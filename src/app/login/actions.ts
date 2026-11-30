"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signIn(form: FormData) {
 const email=String(form.get("email")??"").trim(); const password=String(form.get("password")??"");
 if (!email || !password) redirect("/login?error=missing");
 const supabase=await createClient(); const {error}=await supabase.auth.signInWithPassword({email,password});
 if (error) redirect("/login?error=invalid");
 redirect("/dashboard");
}
export async function signOutSession():Promise<{error:string|null}> {
 try{
  const supabase=await createClient();
  const {error}=await supabase.auth.signOut();
  if(error)return {error:"Unable to sign out. Check your connection and try again."};
 }catch{
  return {error:"Unable to sign out. Check your connection and try again."};
 }
 return {error:null};
}

// Retain the redirecting action for any existing server-form callers.
export async function signOut():Promise<{error:string}|never> {
 const result=await signOutSession();
 if(result.error)return {error:result.error};
 redirect("/login");
}

import {createClient} from "@supabase/supabase-js";
import {NextResponse} from "next/server";
import {createValidatedCampaignDraft} from "@/lib/sarvam/create-validated-campaign";
import {requireMembership,canCreateCampaign} from "@/lib/auth";
import {isItSuperUser} from "@/lib/it-access";
import {enrichServiceRecipients} from "@/lib/sarvam/service-recipients";
import {enrichPsfRecipients,campaignType as parseCampaignType} from "@/lib/sarvam/psf-recipients";
import {prepareRecipients,parseCSV,normalizePhone} from "@/lib/sarvam/recipient-validation";
import {sha256} from "@/lib/sarvam/outbound-provider";
import {campaignRetryPolicy} from "@/lib/sarvam/campaign-retry-policy";
export const runtime="nodejs";
export async function POST(request:Request){
 let cleanup: (()=>Promise<void>)|undefined;
 try{
  const form=await request.formData();
  const creating=form.get("createCampaign")==="yes";
  const requestedDealer=String(form.get("dealershipId")??"");
  let workflow=parseCampaignType(form.get("campaignType")??"SMR");
  if(!workflow)return NextResponse.json({error:"Select SMR or PSF campaign type."},{status:400});
  const {supabase,user,membership,memberships}=await requireMembership(creating?requestedDealer:undefined);
  if(!membership)return NextResponse.json({error:"Assigned dealership access required."},{status:403});
  const it=isItSuperUser(user.id,user.email??"",memberships.some(m=>m.role==="super_admin")?"super_admin":"");
  let campaignId=String(form.get("campaignId")??"");
  let campaign:{id:string;dealership_id:string;status:string;created_by:string};
  if(creating){
   if(!canCreateCampaign(membership.role)||membership.dealership_id!==requestedDealer)return NextResponse.json({error:"Unauthorized dealership."},{status:403});
   campaign={id:"",dealership_id:requestedDealer,status:"DRAFT",created_by:user.id};
  }else{
  if(!/^[0-9a-f-]{36}$/i.test(campaignId))return NextResponse.json({error:"Invalid campaign ID"},{status:400});
  // Keep the authenticated RLS client. Only the verified IT Super User may query drafts across dealerships.
  let campaignQuery=supabase.from("campaigns").select("id,dealership_id,status,created_by").eq("id",campaignId);
  if(!it)campaignQuery=campaignQuery.eq("dealership_id",membership.dealership_id);
  const {data:existing,error:campaignError}=await campaignQuery.maybeSingle();
  if(campaignError||!existing||(!it&&(existing.dealership_id!==membership.dealership_id||existing.created_by!==user.id)))return NextResponse.json({error:"You may upload recipients only to authorized dealership drafts."},{status:403});
  if(existing.status!=="DRAFT")return NextResponse.json({error:"This campaign is no longer a draft. Open the existing campaign instead of retrying recipient screening."},{status:409});
   campaign=existing;
  }
  if(!creating){
   const {data:settings,error:settingsError}=await supabase.from("campaign_draft_configs").select("configuration").eq("campaign_id",campaignId).eq("dealership_id",campaign.dealership_id).maybeSingle();
   if(settingsError||!settings)return NextResponse.json({error:"Campaign workflow configuration unavailable."},{status:409});
   workflow=parseCampaignType((settings.configuration as {campaign_type?:string})?.campaign_type??"SMR");
   if(!workflow)return NextResponse.json({error:"Unknown saved campaign type."},{status:409});
  }
  const file=form.get("file");
  if(!(file instanceof File)||file.size>5*1024*1024||!file.size||!/\.csv$/i.test(file.name))
   return NextResponse.json({error:"Upload one CSV file (1 byte–5 MB)."},{status:400});
  const cohortName=String(form.get("cohortName")??"").trim();
  if(!/^[\w\- ]{1,50}$/.test(cohortName))return NextResponse.json({error:"Cohort name must be 1–50 letters, numbers, spaces or hyphens."},{status:400});
  let mapping:Record<string,string>;
  try{const v=JSON.parse(String(form.get("variableMapping")||"{}"));if(!v||typeof v!=="object"||Array.isArray(v))throw Error();mapping=v;}catch{return NextResponse.json({error:"Invalid agent variable mapping JSON."},{status:400});}
  const options={phoneColumn:String(form.get("phoneColumn")??""),consentColumn:String(form.get("consentColumn")??""),dncColumn:String(form.get("dncColumn")??""),variableMapping:mapping};
  if(form.get("certifyConsent")!=="yes")return NextResponse.json({error:"Confirm customer consent and DNC screening before staging."},{status:400});
  let csv=await file.text();
  let screening:{eligible:number;excluded:number;unverified:number;dnc:number}|undefined;
  if(form.get("serviceTemplate")==="yes"||workflow==="PSF"){
   const {data:dealer,error:dealerError}=await supabase.from("dealerships").select("name,contact,mobile").eq("id",campaign.dealership_id).single();
   if(dealerError||!dealer)throw Error("Recipient dealership configuration unavailable.");
   if(workflow==="SMR"&&!normalizePhone(dealer.contact||dealer.mobile||""))throw Error("Set a valid official contact or mobile number in the selected dealership settings before importing SMR recipients.");
   // The authorized uploader has certified consent for this batch above. Missing or unverified master consent is not an additional veto; explicit negative consent and DNC are.
   const blocked=new Set<string>(),unverified=new Set<string>(),dnc=new Set<string>();
   for(let offset=0;;offset+=500){
    const {data:customers,error:customerError}=await supabase.from("customers").select("mobile,consent_status,do_not_call").eq("dealership_id",campaign.dealership_id).order("id").range(offset,offset+499);
    if(customerError||!customers)throw Error("Recipient DNC screening unavailable.");
    for(const customer of customers){
    const number=normalizePhone(customer.mobile??"");
    if(number){if(customer.do_not_call){dnc.add(number);blocked.add(number);}else if(["declined","denied","revoked","withdrawn","opted_out","no","false","0","rejected"].includes(String(customer.consent_status??"").trim().toLowerCase())){unverified.add(number);blocked.add(number);}}
    }
    if(customers.length<500)break;
   }
   // Signed customer opt-outs apply even if the customer-master record is absent.
   for(let offset=0;;offset+=500){
    const {data:optouts,error:e}=await supabase.from("crm_contact_suppressions")
     .select("mobile").eq("dealership_id",campaign.dealership_id).order("id").range(offset,offset+499);
    if(e||!optouts)throw Error("CRM contact suppression verification unavailable.");
    for(const x of optouts){const n=normalizePhone(x.mobile);if(n){blocked.add(n);dnc.add(n);}}
    if(optouts.length<500)break;
   }
   const soldVehicles=new Set<string>();
   for(let offset=0;;offset+=500){
    const {data:sold,error:e}=await supabase.from("crm_vehicle_outreach_suppressions")
     .select("mobile,registration_number").eq("dealership_id",campaign.dealership_id).order("id").range(offset,offset+499);
    if(e||!sold)throw Error("CRM vehicle suppression verification unavailable.");
    for(const x of sold){const n=normalizePhone(x.mobile);if(n)soldVehicles.add(n+"|"+String(x.registration_number).replace(/[^a-zA-Z0-9]/g,"").toUpperCase());}
    if(sold.length<500)break;
   }
   const rows=parseCSV(csv);
   const result=workflow==="PSF"?enrichPsfRecipients(rows,dealer.name,blocked):enrichServiceRecipients(rows,dealer.name,blocked,soldVehicles,dealer.contact||dealer.mobile||"");
   const idx=rows[0].map(h=>h.trim()).findIndex(h=>h==="user_phone_number"||h==="phone_number");
   const seen=new Set<string>();let eligible=0,unverifiedCount=0,dncCount=0;
   const regIndex=rows[0].findIndex(h=>/^(?:vehicle_registration_number|registration_number|Reg. Number)$/i.test(h.trim()));
   for(const row of rows.slice(1)){const number=normalizePhone(row[idx]??"");if(!number||seen.has(number))continue;seen.add(number);
    const reg=regIndex>=0?String(row[regIndex]??"").replace(/[^a-zA-Z0-9]/g,"").toUpperCase():"";
    if(dnc.has(number)||(workflow==="SMR"&&soldVehicles.has(number+"|"+reg)))dncCount++;else if(unverified.has(number))unverifiedCount++;else eligible++;
   }
   // PSF consent and suppression status is computed by the dedicated enricher.
   // Do not mistakenly count an explicitly non-consenting row as eligible.
   if(workflow==="PSF"){
    const psf=parseCSV(result.csv),h=psf[0];
    const consentIndex=h.indexOf("consent"),dncIndex=h.indexOf("do_not_call");
    const count=psf.slice(1).filter(row=>row[consentIndex]==="TRUE"&&row[dncIndex]==="FALSE").length;
    eligible=count;
   }
   screening={eligible,excluded:rows.length-1-eligible,unverified:unverifiedCount,dnc:dncCount};
   if(!eligible)return NextResponse.json({error:unverifiedCount||dncCount?`No eligible recipients: ${unverifiedCount} with explicitly negative consent, ${dncCount} on the DNC list. Explicit refusal and DNC restrictions remain enforced.`:"No valid unique recipients remain.",screening},{status:400,headers:{"Cache-Control":"no-store"}});
   csv=result.csv;mapping=result.mapping;
   options.phoneColumn="phone_number";options.consentColumn="consent";options.dncColumn="do_not_call";options.variableMapping=mapping;
  }
  const prepared=prepareRecipients(csv,options);
  const digest=sha256(prepared.csv);
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)return NextResponse.json({error:"Customer synchronization is not configured."},{status:503});
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  let reference:string|undefined;
  if(creating){
   const count=parseCSV(await file.text()).length-1;
   if(count<1||count>50000)return NextResponse.json({error:"Select 1–50,000 customer records per campaign."},{status:400});
   const requestedRetry=campaignRetryPolicy({max_retries:Number(form.get("maxRetries")??0),retry_interval_minutes:Number(form.get("retryIntervalMinutes")??60)});
   const created=await createValidatedCampaignDraft(requestedDealer,String(form.get("filename")??file.name),count,"",String(form.get("period")??""),requestedRetry,workflow);
   if(!created.id)return NextResponse.json({error:created.error??"Could not allocate campaign."},{status:400});
   campaignId=created.id;campaign.id=created.id;reference=created.reference;
   cleanup=async()=>{
    const {data,error}=await admin.from("campaigns").delete().eq("id",campaign.id).eq("dealership_id",requestedDealer).eq("created_by",user.id).eq("status","DRAFT").select("id");
    if(error||!data?.length){console.error("Unfinalized campaign cleanup failed",campaign.id);return;}
    await admin.storage.from("frontvox-campaign-cohorts").remove([requestedDealer+"/"+campaign.id+"/"+digest+".csv"]);
   };
  }
  const objectPath=campaign.dealership_id+"/"+campaign.id+"/"+digest+".csv";
  const {error:storeError}=await supabase.storage.from("frontvox-campaign-cohorts")
   .upload(objectPath,new Blob([prepared.csv],{type:"text/csv"}),{contentType:"text/csv",upsert:false});
  if(storeError&&!/already exists|duplicate/i.test(storeError.message))
   return NextResponse.json({error:"Private recipient storage is not configured or upload failed."},{status:503});
  const {error:dbError}=await supabase.from("campaign_recipient_batches").upsert({
   campaign_id:campaign.id,dealership_id:campaign.dealership_id,object_path:objectPath,csv_sha256:digest,
   phone_column:options.phoneColumn,consent_column:options.consentColumn,dnc_column:options.dncColumn,
   variable_mapping:mapping,cohort_name:cohortName,total_records:prepared.total,
   eligible_records:prepared.eligible,uploaded_by:user.id
  },{onConflict:"campaign_id"});
  if(dbError)return NextResponse.json({error:"Could not lock the staged cohort. Check the campaign and migration."},{status:409});

  const customerRows=prepared.users.map(u=>({mobile:u.user_phone_number,name:u.app_variables.customer_name??"",source_fields:{entry_type:"Campaign",...Object.fromEntries(Object.entries(u.app_variables).filter(([k])=>["customer_name","vehicle_model","registration_number","vehicle_registration_number","service_type","service_due_km","service_category","last_service_date","next_service_due_date","last_reported_mileage","customer_address","warranty_active","vehicle_registration_last4","service_date","service_advisor","work_type","workshop_name"].includes(k)).map(([k,v])=>[k==="vehicle_registration_number"?"registration_number":k,v.slice(0,200)]))}}));
  const {error:syncError}=await admin.rpc("sync_verified_campaign_customers",{p_campaign:campaign.id,p_dealership:campaign.dealership_id,p_rows:customerRows});
  if(syncError)return NextResponse.json({error:"Customer synchronization failed. The campaign remains a draft; retry the upload before launching."},{status:503});
  const {data:finalized,error:finalizeError}=await supabase.from("campaigns").update({status:"PENDING"}).eq("id",campaignId).eq("dealership_id",campaign.dealership_id).eq("status","DRAFT").select("id");
  if(finalizeError||!finalized?.length)return NextResponse.json({error:"Recipient file staged but campaign could not be marked pending."},{status:409});
  cleanup=undefined;
  return NextResponse.json({ok:true,id:campaign.id,reference,eligible:prepared.eligible,excluded:prepared.excluded,screening,sha256:digest,staged:true},{headers:{"Cache-Control":"no-store"}});
 }catch(e){return NextResponse.json({error:e instanceof Error&&/recipient|CSV|column|Row|mapping|consent|DNC|phone/i.test(e.message)?e.message:"Recipient staging failed."},{status:400});}finally{if(cleanup)try{await cleanup();}catch{console.error("Unfinalized campaign cleanup failed");}}
}

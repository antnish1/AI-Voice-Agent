// Fail closed before creating a chargeable Sarvam campaign when the verified
// Kajal service inputs conflict. These checks never infer an OEM schedule.
export function validateKajalInputs(
 users:Array<{user_phone_number:string;app_variables:Record<string,string>}>,
 agentId:string,
 version:number,
 expectedFirst:string,
 expectedSecond:string
):string[]{
 if(agentId!=="Conversatio-95f7d6e8-61a2"||version<61)return [];
 const errors:string[]=[];
 const iso=/^\d{4}-\d{2}-\d{2}$/;
 if(!iso.test(expectedFirst)||!iso.test(expectedSecond)||expectedFirst>=expectedSecond)errors.push("Invalid campaign appointment date inputs.");
 for(const [index,user] of users.entries()){
  const v=user.app_variables;
  const prefix="Recipient "+(index+1)+": ";
  if(!v.customer_name?.trim()||v.customer_name==="NO_NAME_ON_FILE")errors.push(prefix+"customer_name is required.");
  if(!v.vehicle_model?.trim())errors.push(prefix+"vehicle_model is required.");
  if(!v.service_type?.trim())errors.push(prefix+"service_type is required.");
  // A current Kajal cohort must resemble a real CRM input row, not an
  // unverified demo assembled from generic agent defaults.
  if(version>=74){
   for(const key of ["customer_phone","dealership_brand","dealership_location","vehicle_manufacturer","dealership_official_phone","authorized_contact_for_crm","warranty_active","warranty_terms_verified","free_service_eligible","free_service_terms_verified","complimentary_pickup_drop_available","callback_is_followup"]){
    if(!v[key]?.trim())errors.push(prefix+key+" must be explicitly supplied for current Kajal campaigns.");
   }
   if(v.callback_is_followup!=="TRUE"&&v.callback_is_followup!=="FALSE")errors.push(prefix+"callback_is_followup must be TRUE or FALSE.");
   for(const key of ["warranty_active","warranty_terms_verified","free_service_eligible","free_service_terms_verified","complimentary_pickup_drop_available"]){
    if(!["TRUE","FALSE"].includes(v[key]??""))errors.push(prefix+key+" must be TRUE or FALSE.");
   }
   if(v.dealership_official_phone&&v.dealership_official_phone===user.user_phone_number)
    errors.push(prefix+"dealership_official_phone cannot reuse the dialed customer phone.");
   for(const key of ["last_service_date","next_service_due_date","warranty_expiry_date","free_service_expiry_date"]){
    const value=v[key]?.trim()??"";
    if(value&&!/^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(value))
     errors.push(prefix+key+" must be a real ISO date or blank (unverified).");
    if(value&&(!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))errors.push(prefix+key+" is not a calendar date.");
   }
   if(v.free_service_eligible==="TRUE"&&v.free_service_terms_verified==="TRUE"&&!v.free_service_expiry_date?.trim())
    errors.push(prefix+"verified free-service entitlement needs its actual expiry date.");
  }
  // KIA campaign schedule and the source Excel's approved follow-up day are
  // distinct from the service due date and from any customer-agreed callback.
  const plannedFollowup=v.customer_followup_target_date?.trim()??"";
  if(plannedFollowup&&(!iso.test(plannedFollowup)||
      !Number.isFinite(Date.parse(plannedFollowup))||
      new Date(plannedFollowup).toISOString().slice(0,10)!==plannedFollowup))
   errors.push(prefix+"customer_followup_target_date must be an actual YYYY-MM-DD date.");
  if(v.vehicle_manufacturer?.trim().toUpperCase()==="KIA"&&v.service_schedule_verified!=="TRUE")
   errors.push(prefix+"KIA verified service reminder schedule flag must be TRUE per dealership configuration. Do not invent OEM kilometre policy.");
  const due=v.service_due_km?.trim()??"";
  if(due&&!/^[1-9]\d{2,6}$/.test(due))errors.push(prefix+"service_due_km must be a positive kilometre threshold.");
  const code=v.service_type?.trim().match(/^(\d{1,3})K(?:[-_][A-Z]+)?$/i);
  if(code){
   if(!due)errors.push(prefix+"service_due_km is missing for a kilometre-coded service.");
   else if(Number(due)!==Number(code[1])*1000)errors.push(prefix+"service_due_km conflicts with service_type. Verify the approved CRM service record.");
  }
  const last=v.last_reported_mileage?.trim()??"";
  if(last&&!/^\d{1,7}$/.test(last))errors.push(prefix+"last_reported_mileage must be numeric.");
  if(v.call_plus_3_date!==expectedFirst||v.call_plus_7_date!==expectedSecond)errors.push(prefix+"appointment dates are inconsistent with the original IST campaign start.");
  if(version>=71){
   if(!/^\+[1-9]\d{7,14}$/.test(v.customer_phone??"")||v.customer_phone!==user.user_phone_number)
    errors.push(prefix+"customer_phone must match the authorized dial number.");
   if(!v.dealership_brand?.trim()||!v.dealership_location?.trim()||!v.vehicle_manufacturer?.trim())
    errors.push(prefix+"dealership identity inputs are required.");
   if(!/^\+[1-9]\d{7,14}$/.test(v.dealership_official_phone??""))
    errors.push(prefix+"dealership_official_phone must be a verified contact number.");
   if(v.warranty_active==="TRUE"&&v.warranty_terms_verified==="TRUE"&&
      !iso.test(v.warranty_expiry_date??""))
    errors.push(prefix+"warranty_expiry_date must be supplied when warranty validity and terms are marked verified.");
   if(v.authorized_contact_for_crm!=="TRUE")
    errors.push(prefix+"CRM authorization must be certified for this service-reminder campaign.");
  }
 }
 return errors.slice(0,30);
}

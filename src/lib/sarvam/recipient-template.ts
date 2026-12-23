// Kajal V58: recipient dial number plus 27 configured input variables. V57 uploads remain accepted.
export const RECIPIENT_TEMPLATE_HEADERS=["user_phone_number","customer_name","customer_address","dealership_brand","dealership_location","vehicle_manufacturer","vehicle_model","vehicle_registration_number","last_service_date","next_service_due_date","last_reported_mileage","service_type","service_category","service_due_km","service_schedule_verified","time_due_verified","warranty_active","warranty_terms_verified","free_service_eligible","free_service_expiry_date","free_service_terms_verified","free_expiry_wording_approved","complimentary_pickup_drop_available","active_offer_description","approved_price_range","authorized_contact_for_crm","call_plus_3_date","call_plus_7_date","customer_followup_target_date","customer_phone","warranty_expiry_date","dealership_official_phone","callback_is_followup","callback_context"] as const;
export const LEGACY_RECIPIENT_HEADERS=["phone_number","customer_name","vehicle_model","last_service_date","next_service_due_date","service_type","service_category","last_reported_mileage","complimentary_pickup_drop_available","active_offer_description"] as const;

export const RECIPIENT_BOOLEAN_HEADERS=["service_schedule_verified","time_due_verified","warranty_active","warranty_terms_verified","free_service_eligible","free_service_terms_verified","free_expiry_wording_approved","complimentary_pickup_drop_available","authorized_contact_for_crm","callback_is_followup"] as const;

// Older complete service templates are accepted, but V71+ validates the additional essential fields at launch.
export const REQUIRED_FULL_RECIPIENT_HEADERS=RECIPIENT_TEMPLATE_HEADERS.filter(h=>!["vehicle_registration_number","customer_phone","warranty_expiry_date","dealership_official_phone","callback_is_followup","callback_context","customer_followup_target_date"].includes(h));

// Normalize registration aliases only; other template fields retain their existing contract.
export function normalizeRegistrationHeader(value:string):string {
 const trimmed=value.trim();
 const key=trimmed.toLowerCase().replace(/[^a-z0-9]/g,"");
 return ["vehicleregistrationnumber","vehicleregistrationno","registrationnumber","registrationno","regnumber","regno","vehiclenumber","vehicleno","rcnumber","rcno"].includes(key)?"vehicle_registration_number":trimmed;
}

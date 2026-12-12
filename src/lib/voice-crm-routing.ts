/**
 * The only purpose of this classifier is to select the conversational entry path.
 * Do NOT replace or rewrite Kajal's protected first-time customer script.
 * Exact dealership + phone + vehicle identity is checked by the calling endpoint.
 */
export type CrmCallRoute=
 "NEW_CUSTOMER"|"EXISTING_BOOKING"|"OPEN_COMPLAINT"|"PENDING_CALLBACK"|"RECENT_CANCELLATION"|
 "RETURNING_CUSTOMER"|"HISTORY_UNVERIFIED";
export type RouteEvidence={
 confirmedVehicleBookings:number;
 verifiedVehicleComplaints:number;
 verifiedVehicleCallbacks:number;
 verifiedVehiclePreviousCalls:number;
 verifiedVehicleCancellations?:number;
 unverifiedPhoneBookings:number;
};
export function classifyCrmCall(e:RouteEvidence):CrmCallRoute{
 if(e.verifiedVehicleComplaints>0)return "OPEN_COMPLAINT";
 if(e.confirmedVehicleBookings>0)return "EXISTING_BOOKING";
 if(e.verifiedVehicleCallbacks>0)return "PENDING_CALLBACK";
 if((e.verifiedVehicleCancellations??0)>0)return "RECENT_CANCELLATION";
 if(e.verifiedVehiclePreviousCalls>0)return "RETURNING_CUSTOMER";
 if(e.unverifiedPhoneBookings>0)return "HISTORY_UNVERIFIED";
 return "NEW_CUSTOMER";
}
export function openingPolicy(route:CrmCallRoute){
 switch(route){
  case "NEW_CUSTOMER":
   return "PROTECTED FIRST-TIME BASELINE: Continue the existing first-time customer greeting, service-due explanation, objection handling, consent, pickup process and closing UNCHANGED. Do not mention CRM, history, memory or a special routing check. Normal tool validations still apply.";
  case "OPEN_COMPLAINT":
   return "OPEN COMPLAINT for this verified vehicle: acknowledge the unresolved complaint before any new service pitch. A complaint may coexist with an existing CONFIRMED booking: if verified CRM lists it, state its reference/date when relevant. Do not suggest finding a new date, invent a resolution, duplicate a callback or cancel the booking.";
  case "EXISTING_BOOKING":
   return "EXISTING CONFIRMED VEHICLE BOOKING: after the normal greeting/identity check, state the existing reference/date and ask if the current appointment should be kept or changed; do not solicit another booking.";
  case "PENDING_CALLBACK":
   return "VERIFIED VEHICLE-RELATED HUMAN CALLBACK pending: acknowledge the already recorded request; do not promise a guaranteed callback time or create a duplicate.";
  case "RECENT_CANCELLATION":
   return "RECENT VERIFIED CANCELLATION for this exact phone and vehicle: the prior booking is CANCELLED and must not be described as active. If asked, state its reference/status. Never say cancellation just happened unless a fresh cancellation tool confirmed it. Do not offer new booking until customer explicitly requests one.";
  case "RETURNING_CUSTOMER":
   return "VERIFIED VEHICLE HISTORY: continue a normal professional conversation, mention relevant prior discussion naturally only when useful, and do not invent prior commitments.";
  default:
   return "PHONE-ONLY LEGACY RECORDS have UNKNOWN vehicle ownership. Keep the normal conversational greeting and ask one vehicle-specific clarification if needed; never attribute a legacy booking to this vehicle or confirm a new booking without the backend conflict checks.";
 }
}

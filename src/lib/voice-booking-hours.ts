// Frontier MG Noida voice-booking operating hours, all times Asia/Kolkata.
// Booking capacity remains unlimited within these service windows.
export const VOICE_BOOKING_TIMEZONE="Asia/Kolkata";
export const WORKSHOP_OPEN="09:00";
export const WORKSHOP_CLOSE="18:00";
export const PICKUP_OPEN="08:00";
export const PICKUP_CLOSE="18:00";
export const openTime=(kind:string)=>kind==="pickup"?PICKUP_OPEN:WORKSHOP_OPEN;
export function withinBusinessHours(kind:string,time:string){
 if(kind!=="pickup"&&kind!=="service")return false;
 return /^([01]\d|2[0-3]):[0-5]\d$/.test(time)&&time>=openTime(kind)&&time<=WORKSHOP_CLOSE;
}
export function weekdayIST(date:string){
 const d=new Date(date+"T12:00:00+05:30");
 if(!Number.isFinite(d.getTime()))return "";
 const parts=new Intl.DateTimeFormat("en-US",{weekday:"long",timeZone:VOICE_BOOKING_TIMEZONE}).format(d);
 return parts;
}
export const BOOKING_HOURS_DESCRIPTION=
 "Frontier MG Noida: pickup booking 08:00 to 18:00 IST inclusive; workshop service arrivals 09:00 to 18:00 IST inclusive. " +
 "Pickup at 08:00 can happen before the workshop opens at 09:00. Pickup at 18:00 is the latest accepted pickup time; "+
 "do not promise the workshop will finish service that evening. There is no capacity restriction inside hours. "+
 "Validate caller-stated weekdays against the calendar internally, but never include the weekday when speaking a date to the customer.";

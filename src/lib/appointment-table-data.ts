// Pure appointment-table enrichment. Never infer a vehicle from phone alone.
export type AppointmentVehicleSource={
 mobile:string|null;customer_name:string|null;registration_number:string|null;
 vehicle_model:string|null;service_type:string|null;
};
export type AppointmentVehicleTarget={
 mobile:string;customer_name:string;vehicle_registration_number?:string|null;
};
const clean=(v:string|null|undefined)=>String(v??"").trim();
export const normalizedPhone=(v:string|null|undefined)=>{
 const digits=clean(v).replace(/\D/g,"");
 return digits.length>=10?digits.slice(-10):"";
};
const normalizedReg=(v:string|null|undefined)=>clean(v).toUpperCase().replace(/[^A-Z0-9]/g,"");
const normalizedName=(v:string|null|undefined)=>clean(v).toLowerCase().replace(/\s+/g," ");
const unique=(values:(string|null|undefined)[])=>[...new Set(values.map(clean).filter(Boolean))];
export function appointmentVehicleData(appointment:AppointmentVehicleTarget,prospects:AppointmentVehicleSource[]){
 const reg=normalizedReg(appointment.vehicle_registration_number);
 const phone=normalizedPhone(appointment.mobile),name=normalizedName(appointment.customer_name);
 const matching=prospects.filter(p=>reg
  ? normalizedReg(p.registration_number)===reg
  : !!phone&&!!name&&normalizedPhone(p.mobile)===phone&&normalizedName(p.customer_name)===name);
 // With no explicit registration, use only one distinct matched vehicle.
 const regs=unique(matching.map(p=>normalizedReg(p.registration_number)));
 const vehicleRows=reg?matching:regs.length===1?matching.filter(p=>normalizedReg(p.registration_number)===regs[0]):[];
 const registration=clean(appointment.vehicle_registration_number)||(vehicleRows.length?clean(vehicleRows[0].registration_number):"");
 const models=unique(vehicleRows.map(p=>p.vehicle_model));
 const services=unique(vehicleRows.map(p=>p.service_type));
 return {vehicle_number:registration||"—",vehicle_model:models.length===1?models[0]:"—",service_type:services.length===1?services[0]:"—"};
}
export function reminderLabel(reminders:{status:string;due_at:string}[]){
 if(!reminders.length)return "—";
 const newest=[...reminders].sort((a,b)=>new Date(b.due_at).getTime()-new Date(a.due_at).getTime())[0];
 return clean(newest.status).replaceAll("_"," ")||"—";
}
export function driverLabel(appointmentType:"pickup"|"service",assignments:{assignment_status:string}[]){
 if(appointmentType!=="pickup")return "N/A";
 const active=assignments.filter(a=>a.assignment_status!=="cancelled");
 return active.length?"Assigned":"Unassigned";
}

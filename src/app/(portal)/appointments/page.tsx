"use client";
import {PortalData} from "@/components/portal-data";
import type {loadPageData} from "./page-data";
import "./appointments-workspace.css";
import "./appointment-ledger.css";
import "../booking-operations.css";
import {ReminderDashboard} from "../booking-operations";
import {WorkflowManager} from "../workflow-manager";
import {BookingConsole} from "./booking-console";
type Data=NonNullable<Awaited<ReturnType<typeof loadPageData>>>;
export default function Page(){return <PortalData<Data> module="appointments" title="Appointments" >{data=><PageView data={data}/>}</PortalData>;}
function PageView({data}:{data:Data}){
 const {dealer,manage,records,appointmentTable,callSummaries,appointmentCampaignNumbers,vehicleOptions,appointmentDrivers}=data;
 return <BookingConsole
  dealershipId={dealer}
  dealershipName={data.dealershipName}
  dealershipNames={data.dealershipNames}
  isGlobalView={data.itUser}
  canManage={manage}
  records={records}
  appointmentTable={appointmentTable}
  callSummaries={callSummaries}
  appointmentCampaignNumbers={appointmentCampaignNumbers}
  vehicleOptions={vehicleOptions}
  reminders={<ReminderDashboard items={data.reminders} dealer={dealer}/>}>
  <WorkflowManager kind="appointments" records={records} dealershipId={dealer} canManage={data.canPrepare} appearance="appointments" appointmentDrivers={appointmentDrivers}/>
 </BookingConsole>;

}

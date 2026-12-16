"use client";
import {PortalData} from "@/components/portal-data";
import type {loadPageData} from "./page-data";
import "../booking-operations.css";
import {DriverDashboard} from "../booking-operations";
type Data=NonNullable<Awaited<ReturnType<typeof loadPageData>>>;
export default function Page(){return <PortalData<Data> module="driver-assignments" title="Driver Assignments" >{data=><PageView data={data}/>}</PortalData>;}
function PageView({data}:{data:Data}){
 const {items,bookings,dealer,vehicleByAppointment}=data;
 return <DriverDashboard items={items} bookings={bookings} dealer={dealer} vehicleByAppointment={vehicleByAppointment} dealershipNames={data.dealershipNames} isGlobalView={data.itUser}/>;
}

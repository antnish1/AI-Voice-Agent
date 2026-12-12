"use client";
import {PortalData} from "@/components/portal-data";
import {CustomersDirectory} from "./customers-directory";
import type {loadCustomers} from "./customer-data";
type Data=NonNullable<Awaited<ReturnType<typeof loadCustomers>>>;
export default function Customers(){return <PortalData<Data> module="customers" title="Customers" query endpoint="/api/customers/page-data">{data=><CustomersDirectory {...data}/>}</PortalData>;}

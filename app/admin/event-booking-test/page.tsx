import { notFound } from "next/navigation";
import { eventSandboxEnabled } from "@/lib/event-booking-sandbox";
import { BookingAdminTest } from "./booking-admin-test";
export const dynamic="force-dynamic";
export default function BookingAdminTestPage(){
  if(!eventSandboxEnabled())notFound();
  return <BookingAdminTest/>;
}

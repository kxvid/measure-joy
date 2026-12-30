import { notFound } from "next/navigation";
import { eventSandboxEnabled } from "@/lib/event-booking-sandbox";
import { BookingTest } from "./booking-test";

export const metadata = { title:"Event booking sandbox",robots:{index:false,follow:false},referrer:"no-referrer" } as const;
export const dynamic = "force-dynamic";
export default function BookingTestPage(){
  if(!eventSandboxEnabled())notFound();
  return <BookingTest/>;
}

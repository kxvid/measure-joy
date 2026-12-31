import "server-only";
import { Resend } from "resend";
import type { Intent } from "./event-booking-dispatch";

/** Provider simulation only: address is hardcoded to Resend's documented
 * non-personal test receiver, and a separate key must be explicitly enabled. */
export async function sendBookingTestEmail(intent: {bookingId:string;purpose:Intent["purpose"]|"settlement_notice"},key:string,text:string) {
  if(process.env.EVENT_BOOKING_TEST_EMAIL_TRANSPORT!=="resend")
    return {accepted:true,providerId:"simulated:"+key,test:true};
  if(process.env.VERCEL_ENV==="production"||process.env.EVENT_BOOKING_SANDBOX!=="true"||
     process.env.EVENT_BOOKING_TEST_DISPATCH!=="true"||!process.env.EVENT_BOOKING_TEST_RESEND_KEY||
     process.env.EVENT_BOOKING_TEST_RESEND_KEY===process.env.RESEND_API_KEY)throw Error("Test email provider is not configured.");
  const subjects={confirmation:"Test event booking confirmation",balance_reminder:"Test event balance reminder",hold_placed:"Test camera hold notification",settlement_notice:"Test event settlement notification"};
  if(intent.purpose!=="confirmation"&&intent.purpose!=="balance_reminder"&&intent.purpose!=="hold_placed"&&intent.purpose!=="settlement_notice")throw Error("Invalid test notice.");
  const resend=new Resend(process.env.EVENT_BOOKING_TEST_RESEND_KEY);
  const {data,error}=await resend.emails.send({from:"onboarding@resend.dev",to:"delivered@resend.dev",
    subject:subjects[intent.purpose],text}, {idempotencyKey:key});
  if(error||!data?.id)throw Error("Test email provider did not accept the notice.");
  return {accepted:true,providerId:"resend-test:"+data.id,test:true};
}

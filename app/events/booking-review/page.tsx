import {notFound} from "next/navigation";
import {bookingReviewEnabled,sampleBookingReview} from "@/lib/event-booking-review";
import {BookingTest} from "../booking-test/booking-test";
export const dynamic="force-dynamic";
export const metadata={title:"Measure Joy booking review (simulation)",robots:{index:false,follow:false},referrer:"no-referrer"} as const;
export default function BookingReviewPage(){
  if(!bookingReviewEnabled(process.env.VERCEL_ENV))notFound();
  return <BookingTest demo={sampleBookingReview()}/>;
}

import {agreementVersion,agreementText,localDate,priceBooking} from "./event-booking";
export function bookingReviewEnabled(env: string|undefined){return env==="preview"||env==="development";}
export function sampleBookingReview(at=new Date()){
  const eventDate=new Date(at.getTime()+45*86400000).toISOString().slice(0,10);
  const quote={eventDate,package:"wedding" as const,extraHours:0,extraCameras:2,prints:true,waiver:true,approvedTravelCents:0,clientLabel:"Example Client",phone:"555-0100",venue:"Example Event Hall, Test City",startTime:"17:00",countContact:"Example Host"};
  return {quote:{...quote,...priceBooking(quote,at)},terms:[...agreementText],version:agreementVersion,today:localDate(at)};
}

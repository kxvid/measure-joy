import { eventRates, extraHour, extraCamera, printFee, damageWaiverFee, eventCameraHold, type EventRate } from "./camera-rates";

export const agreementVersion = "2026-12-30-confirmed-v2";
export const agreementText = [
  "This agreement is between Measure Joy LLC and the named client. Your approved quote specifies the date, package, coverage, location and price. Packages include five guest cameras, a host and a backup camera. Signature includes up to eight hours, on-site prints, a 20-photo same-night teaser and photo book; Nationwide also includes full event coverage, a second host, recap reel, travel and lodging. Extra hours are $125, extra cameras beyond five $75 each, up to 100 optional prints $150. Travel past 30 miles is quoted before booking.",
  "A 50% deposit books the date; the balance is due 14 days before the event. Bookings less than 14 days out are paid in full at booking. For bookings 14–16 days out, the balance reminder is sent at booking before the balance charge. If the balance is unpaid seven days before the event, Measure Joy may cancel and retain the deposit.",
  "Your card on file is charged the balance 14 days before your event, and a refundable $250 camera hold is placed the day before. Nothing is due on the day. If a card cannot accept an authorization, a refundable $250 payment is collected instead on the same terms.",
  "Cameras remain at the venue. The client names a contact for the end-of-event count and is responsible for all cameras, including those with guests. The hold is released within three business days after the cameras are counted back, or earlier if its authorization expires first. The charge is $250 per missing camera; damage beyond normal wear is $250 or the repair cost when lower. Further amounts beyond the hold may be charged to the saved card. Normal wear and small drops are covered. An itemized note is provided within 48 hours; damage found during inspection within seven days may be charged with an itemized note that day.",
  "The optional $25 damage waiver covers accidental damage to any camera during the event and does not cover a camera that is not returned.",
  "Cancellation: 30 or more days out, every payment refunded; 14–29 days out, half the deposit and all other payments refunded; under 14 days, deposit retained and all other payments refunded. One free date move at 14 or more days out; deposit carries forward. If Measure Joy cancels, every payment is refunded. If the event runs, service runs; venue postponements follow the date-move terms.",
  "Full gallery delivered by link the next day; automatic $50 refund to the original payment method for each late day, capped at the booking deposit. Refunds are initiated within seven business days; bank posting timing varies.",
  "Measure Joy may use photos to promote the rental service unless the client opts out in writing before the event. This does not override individual photo-sharing permissions.",
  "If Measure Joy cannot provide the service, all payments are refunded. Measure Joy LLC’s total liability for a booking is limited to the amount paid for that booking.",
  "The printed name, electronic signature, date, separate saved-card consent and initial payment are required; paying the initial amount signifies acceptance. The booking confirmation includes the signed agreement.",
] as const;

const dateParts = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
export function localDate(d: Date) {
  const p = Object.fromEntries(dateParts(d).map(x => [x.type,x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
function dateNumber(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Invalid calendar date");
  const d = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(d.valueOf()) || d.toISOString().slice(0,10) !== value) throw new Error("Invalid calendar date");
  return d.valueOf() / 86400000;
}
const dateAt = (days: number) => new Date(days * 86400000).toISOString().slice(0,10);

export type BookingDetails = {clientLabel:string;phone:string;venue:string;startTime:string;countContact:string};
export type BookingQuote = {
  eventDate: string; package: EventRate; extraHours: number; extraCameras: number;
  prints: boolean; waiver: boolean; approvedTravelCents: number;
};
export function priceBooking(input: BookingQuote, at = new Date()) {
  if (!Object.hasOwn(eventRates,input.package)) throw new Error("Unknown event package");
  const plan = eventRates[input.package];
  if (![input.extraHours,input.extraCameras,input.approvedTravelCents].every(Number.isSafeInteger) ||
    input.extraHours < 0 || input.extraHours > 24 || input.extraCameras < 0 || input.extraCameras > 100 ||
    input.approvedTravelCents < 0 || input.approvedTravelCents > 1_000_000 ||
    typeof input.prints !== "boolean" || typeof input.waiver !== "boolean" ||
    (input.package === "nationwide" && input.approvedTravelCents !== 0)) throw new Error("Invalid quote");
  if (plan.printStation && input.prints) throw new Error("Print station already included");
  const today = dateNumber(localDate(at));
  const event = dateNumber(input.eventDate);
  // Same-day bookings cannot meet the day-before hold terms.
  if (event <= today) throw new Error("Same-day or past booking needs manual review");
  const totalCents = (plan.price + input.extraHours * extraHour + input.extraCameras * extraCamera +
    (input.prints ? printFee : 0) + (input.waiver ? damageWaiverFee : 0)) * 100 + input.approvedTravelCents;
  const contractDepositCents = Math.ceil(totalCents / 2);
  const depositCents = event - today < 14 ? totalCents : contractDepositCents;
  return { totalCents, contractDepositCents, depositCents, balanceCents: totalCents - depositCents, holdCents: eventCameraHold * 100,
    balanceDate: dateAt(event - 14), balanceReminderDate: depositCents === totalCents ? null : dateAt(Math.max(today,event - 17)), holdDate: dateAt(event - 1) };
}

export type AgreementSignature = {
  printedName: string; signature: string; signedDate: string; agreed: boolean;
  cardConsent: boolean; version: string; photoOptOut?:boolean;
};
export function validateAgreement(input: AgreementSignature, at = new Date()) {
  if (input.version !== agreementVersion || input.agreed !== true || input.cardConsent !== true ||
      (input.photoOptOut!==undefined&&typeof input.photoOptOut!=="boolean") ||
      typeof input.printedName !== "string" || typeof input.signature !== "string" ||
      input.printedName.trim().length < 2 || input.printedName.trim().length > 120 ||
      input.signature.trim().length < 2 || input.signature.trim().length > 120 ||
      input.signedDate !== localDate(at)) throw new Error("Printed name, electronic signature, today’s date, agreement and card consent are required");
  // The exact snapshot and acceptance timestamp are server generated and never
  // supplied by the client. Explicitly identify typed signature; no image/HTML.
  return { printedName: input.printedName.trim(), signature: input.signature.trim(), signedDate: input.signedDate,
    version: agreementVersion, terms: [...agreementText], acceptedAt: at.toISOString(), cardConsent: true as const, photoOptOut:input.photoOptOut===true };
}
export type PaidEvent = { id: string; sessionId: string; purpose: string; bookingId: string; currency: string; amountCents: number; paid: boolean; live: boolean };
export function verifyEventDeposit(
  event: PaidEvent, expected: {bookingId: string; sessionId: string; depositCents: number},
) {
  return event.purpose === "event_deposit" && !event.live && event.paid && event.currency === "usd" &&
    event.bookingId === expected.bookingId && event.sessionId === expected.sessionId && event.amountCents === expected.depositCents;
}
export function bookingNotice(kind: "balance_reminder" | "hold_placed", quote: ReturnType<typeof priceBooking>, holdPlaced: boolean) {
  if (kind === "balance_reminder") { if (!quote.balanceCents) throw new Error("No balance due"); return `Your balance of $${(quote.balanceCents / 100).toFixed(2)} is charged on ${quote.balanceDate}.`; }
  if (!holdPlaced) throw new Error("No verified camera authorization");
  return "The refundable $250 camera hold was placed today. We release it within 3 business days after the cameras are counted back, less any agreed deduction. Your card issuer controls when the released funds become available.";
}

export function confirmationCopy(quote: BookingQuote & Partial<BookingDetails> & ReturnType<typeof priceBooking>, signature: ReturnType<typeof validateAgreement>) {
  const money=(cents:number)=> "$"+(cents/100).toFixed(2);
  return [
    "Measure Joy booking confirmation (sandbox only)",
    `Event: ${quote.eventDate} · ${eventRates[quote.package].label}`,
    ...(quote.venue ? [`Client: ${quote.clientLabel} · phone: ${quote.phone}`,`Venue: ${quote.venue} · starts: ${quote.startTime} · coverage: ${eventRates[quote.package].hours+quote.extraHours} hours`,`Camera count contact: ${quote.countContact}`] : []),
    `Total: ${money(quote.totalCents)} · ${quote.balanceCents ? "Deposit paid" : "Paid in full"}: ${money(quote.depositCents)}`,
    quote.balanceCents ? `Balance: ${money(quote.balanceCents)} due ${quote.balanceDate}` : "No remaining balance.",
    `Separate refundable camera hold: ${money(quote.holdCents)} on ${quote.holdDate}`,
    "",
    `Rental agreement version ${signature.version}`,
    ...signature.terms,
    "",
    `Printed name: ${signature.printedName}`,
    `Electronic signature: ${signature.signature}`,
    `Date signed: ${signature.signedDate}`,
    `Photo-use opt out: ${signature.photoOptOut?"Yes":"No"}`,
  ].join("\n");
}

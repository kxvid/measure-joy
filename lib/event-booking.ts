import { eventRates, extraHour, extraCamera, printFee, damageWaiverFee, eventCameraHold, type EventRate } from "./camera-rates";

export const agreementVersion = "2026-12-30-email-v1";
export const agreementText = [
  "A 50% deposit books the date; the balance is due 14 days before the event.",
  "Your card on file is charged the balance 14 days before your event, and a refundable $250 camera hold is placed the day before. Nothing is due on the day.",
  "A refundable $250 camera hold is placed the day before the event and released within 3 business days after the cameras are counted back. A camera not returned or damaged beyond normal wear is $250, or the repair cost when lower. Normal wear and small drops are covered.",
  "The optional $25 damage waiver covers accidental damage to any camera during the event and does not cover a camera that is not returned.",
  "Cancellation: full refund 30 or more days out; half the deposit refunded 14–29 days out; the deposit is kept under 14 days. One free date move at 14 or more days out. If Measure Joy cancels, everything is refunded.",
  "Gallery delivered the next day; $50 back for each late day, up to the deposit.",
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
  // No automatic short-notice charges until those boundary terms are approved.
  if (event - today < 17) throw new Error("Short-notice booking needs manual review");
  const totalCents = (plan.price + input.extraHours * extraHour + input.extraCameras * extraCamera +
    (input.prints ? printFee : 0) + (input.waiver ? damageWaiverFee : 0)) * 100 + input.approvedTravelCents;
  const depositCents = Math.ceil(totalCents / 2);
  return { totalCents, depositCents, balanceCents: totalCents - depositCents, holdCents: eventCameraHold * 100,
    balanceDate: dateAt(event - 14), balanceReminderDate: dateAt(event - 17), holdDate: dateAt(event - 1) };
}

export type AgreementSignature = {
  printedName: string; signature: string; signedDate: string; agreed: boolean;
  cardConsent: boolean; version: string;
};
export function validateAgreement(input: AgreementSignature, at = new Date()) {
  if (input.version !== agreementVersion || input.agreed !== true || input.cardConsent !== true ||
      typeof input.printedName !== "string" || typeof input.signature !== "string" ||
      input.printedName.trim().length < 2 || input.printedName.trim().length > 120 ||
      input.signature.trim().length < 2 || input.signature.trim().length > 120 ||
      input.signedDate !== localDate(at)) throw new Error("Printed name, electronic signature, today’s date, agreement and card consent are required");
  // The exact snapshot and acceptance timestamp are server generated and never
  // supplied by the client. Explicitly identify typed signature; no image/HTML.
  return { printedName: input.printedName.trim(), signature: input.signature.trim(), signedDate: input.signedDate,
    version: agreementVersion, terms: [...agreementText], acceptedAt: at.toISOString(), cardConsent: true as const };
}
export type PaidEvent = { id: string; sessionId: string; purpose: string; bookingId: string; currency: string; amountCents: number; paid: boolean; live: boolean };
export function verifyEventDeposit(
  event: PaidEvent, expected: {bookingId: string; sessionId: string; depositCents: number},
) {
  return event.purpose === "event_deposit" && !event.live && event.paid && event.currency === "usd" &&
    event.bookingId === expected.bookingId && event.sessionId === expected.sessionId && event.amountCents === expected.depositCents;
}
export function bookingNotice(kind: "balance_reminder" | "hold_placed", quote: ReturnType<typeof priceBooking>, holdPlaced: boolean) {
  if (kind === "balance_reminder") return `Your balance of $${(quote.balanceCents / 100).toFixed(2)} is charged on ${quote.balanceDate}.`;
  if (!holdPlaced) throw new Error("No verified camera authorization");
  return "The refundable $250 camera hold was placed today. We release it within 3 business days after the cameras are counted back, less any agreed deduction. Your card issuer controls when the released funds become available.";
}

export function confirmationCopy(quote: BookingQuote & ReturnType<typeof priceBooking>, signature: ReturnType<typeof validateAgreement>) {
  const money=(cents:number)=> "$"+(cents/100).toFixed(2);
  return [
    "Measure Joy booking confirmation (sandbox only)",
    `Event: ${quote.eventDate} · ${eventRates[quote.package].label}`,
    `Total: ${money(quote.totalCents)} · Deposit paid: ${money(quote.depositCents)}`,
    `Balance: ${money(quote.balanceCents)} due ${quote.balanceDate}`,
    `Separate refundable camera hold: ${money(quote.holdCents)} on ${quote.holdDate}`,
    "",
    `Rental agreement version ${signature.version}`,
    ...signature.terms,
    "",
    `Printed name: ${signature.printedName}`,
    `Electronic signature: ${signature.signature}`,
    `Date signed: ${signature.signedDate}`,
  ].join("\n");
}

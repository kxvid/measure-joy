export const eventRates = {
  standard: { label: "Budgeted events", price: 495, hours: 4, printStation: false },
  wedding: { label: "Weddings and quinceañeras", price: 695, hours: 4, printStation: false },
  signature: { label: "Signature", price: 1995, hours: 8, printStation: true },
  nationwide: { label: "Nationwide", price: 10000, hours: 10, printStation: true },
} as const;
export const cameraRates = {
  vacation: { label: "Vacation", price: 20, minimum: 4 },
  day: { label: "Single day or event", price: 40, minimum: 1 },
} as const;
export const extraHour = 125;
export const printFee = 150;
export const extraCamera = 75;
export const damageWaiverFee = 25;
export const eventCameraHold = 250;
export const depositHold = 200;
export const bookingEmail = "christian@measurejoy.org";
export type EventRate = keyof typeof eventRates;
export type CameraRate = keyof typeof cameraRates;

export function eventEstimate(rate: EventRate, extraHours: number, addPrints = false, extraCameras = 0, damageWaiver = false) {
  const plan = eventRates[rate];
  const prints = addPrints && !plan.printStation;
  const total = plan.price + extraHour * extraHours + (prints ? printFee : 0) + extraCamera * extraCameras + (damageWaiver ? damageWaiverFee : 0);
  const deposit = total / 2;
  const duration = `Up to ${plan.hours + extraHours} hours`;
  const travel = rate === "nationwide"
    ? "Flight and lodging included."
    : "Travel is included up to about 30 miles from Covina. Past that, we quote it before you book.";
  const link = bookingLink("Book cameras for my event", [
    "I’d like five guest cameras and on-site help for my event.",
    `Package: ${plan.label} (${dollars(plan.price)})`,
    `Coverage: ${duration}`,
    ...(extraHours ? [`Extra hours: ${extraHours} at ${dollars(extraHour)} each`] : []),
    ...(prints ? [`On site prints: ${dollars(printFee)} for up to 100 prints`] : []),
    ...(extraCameras ? [`Extra cameras: ${extraCameras} at ${dollars(extraCamera)} each`] : []),
    ...(damageWaiver ? [`Damage waiver: ${dollars(damageWaiverFee)} (accidental damage only; not missing cameras)`] : []),
    `Estimated event fee: ${dollars(total)}`,
    `50% deposit: ${dollars(deposit)}. Balance due 14 days before the event: ${dollars(total - deposit)}.`,
    "Bookings less than 14 days out are paid in full at booking; confirm availability with Christian.",
    `Separate refundable camera hold: ${dollars(eventCameraHold)} the day before the event.`,
    travel,
    "", "Event date and start time: ", "Venue and city: ", "Event type and guest count: ",
    "Other requests: ",
  ]);
  return { total, deposit, balance: total - deposit, duration, travel, link };
}

export function rentalPrice(rate: CameraRate, days: number) {
  return Math.max(cameraRates[rate].minimum, days) * cameraRates[rate].price;
}

export function bookingLink(subject: string, details: string[]) {
  const body = ["Hi Christian,", "", ...details, "", "Can you confirm availability and the final price?", "", "Thanks!"].join("\r\n");
  return `mailto:${bookingEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function dollars(amount: number) {
  return "$" + amount.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 });
}

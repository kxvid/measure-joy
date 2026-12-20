export const eventRates = {
  standard: { label: "Event night", price: 495, hours: 4, printStation: false },
  wedding: { label: "Weddings and corporate", price: 695, hours: 4, printStation: false },
  signature: { label: "Signature", price: 1995, hours: 8, printStation: true },
  nationwide: { label: "Nationwide", price: 10000, hours: 10, printStation: true },
} as const;
export const cameraRates = {
  vacation: { label: "Vacation", price: 20, minimum: 4 },
  day: { label: "Single day or event", price: 40, minimum: 1 },
} as const;
export const extraHour = 125;
export const printFee = 150;
export const depositHold = 200;
export const bookingEmail = "christian@measurejoy.org";
export type EventRate = keyof typeof eventRates;
export type CameraRate = keyof typeof cameraRates;

export function eventEstimate(rate: EventRate, extraHours: number, addPrints = false) {
  const plan = eventRates[rate];
  const prints = addPrints && !plan.printStation;
  const total = plan.price + extraHour * extraHours + (prints ? printFee : 0);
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
    `Estimated event fee: ${dollars(total)}`,
    `50% deposit: ${dollars(deposit)}. Due on the day of the event: ${dollars(total - deposit)}.`,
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

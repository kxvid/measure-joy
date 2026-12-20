export const eventRates = {
  standard: { label: "Event night", price: 495 },
  wedding: { label: "Wedding or corporate event", price: 695 },
  first: { label: "First night", price: 395 },
} as const;
export const cameraRates = {
  vacation: { label: "Vacation", price: 20, minimum: 4 },
  day: { label: "Single day or event", price: 40, minimum: 1 },
} as const;
export const includedHours = 4;
export const extraHour = 125;
export const depositHold = 200;
export const bookingEmail = "christian@measurejoy.org";
export type EventRate = keyof typeof eventRates;
export type CameraRate = keyof typeof cameraRates;

export function eventPrice(rate: EventRate, extraHours: number) {
  return eventRates[rate].price + extraHour * extraHours;
}

export function rentalPrice(rate: CameraRate, days: number) {
  return Math.max(cameraRates[rate].minimum, days) * cameraRates[rate].price;
}

export function bookingLink(subject: string, details: string[]) {
  const body = ["Hi Christian,", "", ...details, "", "Can you confirm availability and the final price?", "", "Thanks!"].join("\r\n");
  return `mailto:${bookingEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function dollars(amount: number) {
  return "$" + amount.toLocaleString("en-US");
}

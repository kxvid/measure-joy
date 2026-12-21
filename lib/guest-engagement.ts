// Stable keys join the public components to the read-only GA4 report.
// Keep each video code attached to its original recording, even if reordered.
export const testimonialLabels = {
  robert: "Robert · SÜPAFIT",
  riza: "Riza · SÜPAFIT",
  mindy: "Mindy · SÜPAFIT",
  "club-night": "Pretty Boy DJ Club guests",
  engagement: "Bride and groom · Yucca Valley",
} as const;
export type TestimonialId = keyof typeof testimonialLabels;
const videoCodes: Record<TestimonialId, string> = {
  robert: "01",
  riza: "02",
  mindy: "03",
  "club-night": "04",
  engagement: "05",
};

export const faqLabels = {
  cameras: "How many cameras do we get?",
  hours: "How long do you stay?",
  photos: "When do we get our photos?",
  booking: "How do we book?",
  damage: "What if a camera breaks or gets lost?",
  prints: "Can we get prints?",
  travel: "Do you travel?",
  late: "What if the gallery is late?",
} as const;
export type FaqId = keyof typeof faqLabels;

// Fixed names work with GA4's built-in eventName dimension. Names, quotes
// and arbitrary DOM text never become event data.
export function videoEvent(id: TestimonialId, action: "start" | "complete") {
  return `mj_video_${videoCodes[id]}_${action}`;
}

export function faqEvent(id: FaqId) {
  return `mj_faq_${id}_open`;
}

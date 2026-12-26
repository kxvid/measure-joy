/** Editable presentation copy. Catalog details and prices always come from Stripe. */
export const storefrontDefaults = {
  announcement: "Free standard shipping over $75 in the continental US · 90-day camera warranty",
  hero_badge: "GOOD CAMERAS. GREAT STORIES.",
  hero_line1: "Little camera.",
  hero_line2: "Big",
  hero_accent: "feeling.",
  hero_description:
    "For the blurry nights, the sun-drenched days,\nand everything you’ll want to remember.",
  hero_button: "Find your camera",
  story_paragraph1:
    "The dinner that became a dance floor. The road trip with no real plan. The people who make an ordinary Tuesday feel like something.",
  story_paragraph2:
    "We find vintage cameras for moments like these. Put your phone away, pass the camera around and see what your friends notice.",
  about_paragraph1:
    "A good camera doesn’t stop being a good camera just because something newer comes along. Its quirks, colors, and character are part of what make it special.",
  about_paragraph2:
    "Here in Covina, California, we choose early digital and film cameras for people who love taking pictures.",
  footer_location: "CURATED IN COVINA, CALIFORNIA. MADE FOR EVERYWHERE.",
};
export type StorefrontCopy = typeof storefrontDefaults;
export function resolveStorefrontCopy(
  value: Record<string, unknown>,
): StorefrontCopy {
  return Object.fromEntries(
    Object.entries(storefrontDefaults).map(([key, fallback]) => [
      key,
      typeof value[key] === "string" && value[key].trim()
        ? value[key]
        : fallback,
    ]),
  ) as StorefrontCopy;
}

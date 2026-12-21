import {
  analyticsConfig,
  currentConsent,
  safePageLocation,
  safeReferrer,
  type TrackingWindow,
} from "./analytics";
import {
  faqEvent,
  faqLabels,
  testimonialLabels,
  videoEvent,
  type FaqId,
  type TestimonialId,
} from "./guest-engagement";

type Interaction =
  | { type: "video"; id: TestimonialId; action: "start" | "complete" }
  | { type: "faq"; id: FaqId };

export function trackGuestInteraction(interaction: Interaction): boolean {
  if (typeof window === "undefined") return false;
  try {
    const { ga4 } = analyticsConfig();
    const target = window as unknown as TrackingWindow;
    if (
      !ga4 || !target.gtag || target[`ga-disable-${ga4}`] === true ||
      !currentConsent().analytics ||
      !["www.measurejoy.org", "measurejoy.org"].includes(location.hostname)
    ) return false;

    const path = location.pathname.replace(/\/$/, "");
    let name: string;
    if (interaction.type === "video") {
      if (
        (path !== "/events" && path !== "/rentals") ||
        !Object.hasOwn(testimonialLabels, interaction.id) ||
        !["start", "complete"].includes(interaction.action)
      ) return false;
      name = videoEvent(interaction.id, interaction.action);
    } else {
      if (interaction.type !== "faq" || path !== "/events" ||
        !Object.hasOwn(faqLabels, interaction.id)) return false;
      name = faqEvent(interaction.id);
    }

    target.gtag("event", name, {
      send_to: ga4,
      page_location: safePageLocation(location.href),
      page_referrer: safeReferrer(document.referrer),
      page_title: "Measure Joy",
    });
    return true;
  } catch {
    // A blocked tag must never interrupt playback or disclosure controls.
    return false;
  }
}

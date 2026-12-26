import { CameraServices } from "@/components/storefront/camera-services";
import { EventQuote } from "@/components/storefront/camera-quote";
import { EventTerms } from "./event-terms";

const title = "Guest cameras for weddings, parties and events";
const description = "Five guest cameras, Christian on site and a full gallery the next day. Compare packages starting at $495 in Covina, California, and explore the Nationwide option.";
const image = "/editorial/event-night.webp";

export const metadata = {
  title, description, alternates: { canonical: "/events" },
  openGraph: { title, description, url: "/events", images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export default function EventsPage() {
  return (
    <CameraServices event
      title={<>Your night,<br /><em>their photos.</em></>}
      description="Pass five digital cameras around the party. Christian brings a backup, stays on site to help, and sends you a gallery of everyone’s photos the next day."
      photo={image} alt="Two friends laughing with a silver digital camera at an outdoor party."
      caption="Pass it around."
      rateSummary="A 50% deposit holds your date. The rest is due on the day of the event."
      afterRates={<EventTerms />}>
      <EventQuote />
    </CameraServices>
  );
}

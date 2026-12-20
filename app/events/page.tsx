import { CameraServices } from "@/components/storefront/camera-services";
import { EventQuote } from "@/components/storefront/camera-quote";

const title = "Guest cameras for weddings, parties and events";
const description = "Rent five digital cameras for your guests, with Christian on site and a shared gallery the next day. Based in Covina, California.";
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
      rateSummary="Every package includes up to 4 hours, 5 guest cameras, a backup and a next-day gallery.">
      <EventQuote />
    </CameraServices>
  );
}

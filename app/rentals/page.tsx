import { CameraServices } from "@/components/storefront/camera-services";
import { RentalQuote } from "@/components/storefront/camera-quote";

const title = "Digital camera rentals for vacations and events";
const description = "Rent one camera for $20 a day on trips of four days or more, or $40 a day for a single day or event. A $200 refundable deposit hold applies.";
const image = "/editorial/lifestyle.webp";

export const metadata = {
  title, description, alternates: { canonical: "/rentals" },
  openGraph: { title, description, url: "/rentals", images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export default function RentalsPage() {
  return (
    <CameraServices event={false}
      title={<>Take a camera<br /><em>along for the ride.</em></>}
      description="Rent a digital camera for a day out, a party or a whole vacation. For trips of four days or more, it’s $20 a day. Christian sends your photos after the trip."
      photo={image} alt="A silver point-and-shoot camera in front of three friends at the beach."
      caption="Wish you were here."
      rateSummary="Vacation rentals include a battery, charger and memory card. The refundable hold is separate from your rental fee.">
      <RentalQuote />
    </CameraServices>
  );
}

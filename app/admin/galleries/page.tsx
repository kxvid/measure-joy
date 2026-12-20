import { GalleryManager } from "./gallery-manager";

export const metadata = {
  title: "Event galleries",
  robots: { index: false, follow: false },
};

export default function GalleriesPage() {
  // No private data is embedded in the page. The admin layout and each
  // gallery endpoint independently check the current Clerk account.
  return <GalleryManager />;
}

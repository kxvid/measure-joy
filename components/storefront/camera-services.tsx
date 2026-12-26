import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, Images } from "lucide-react";
import { SiteFooter, SiteHeader } from "./site-chrome";
import { GuestStories } from "./guest-stories";
import { dollars, eventRates } from "@/lib/camera-rates";
import styles from "./camera-services.module.css";

export function CameraServices({ event, title, description, photo, alt, caption, rateSummary, children, afterRates }: {
  event: boolean;
  title: ReactNode;
  description: ReactNode;
  photo: string;
  alt: string;
  caption: string;
  rateSummary: string;
  children: ReactNode;
  afterRates?: ReactNode;
}) {
  return (
    <>
      <SiteHeader />
      <main id="main-content" className={styles.services}>
        <section className={styles.hero}>
          <div className={styles.copy}>
            <nav aria-label="Camera services">
              <Link href="/events" aria-current={event ? "page" : undefined}>Events</Link>
              <Link href="/rentals" aria-current={!event ? "page" : undefined}>Camera rentals</Link>
            </nav>
            <h1>{title}</h1>
            <p>{description}</p>
            <div className={styles.actions}>
              <a className="button button-dark" href="#rates">
                {event ? "See event rates" : "Calculate rental cost"} <ArrowDown size={17} />
              </a>
              {event ? <a className="text-link" href="/event"><Images size={17} /> Guest gallery</a>
                : <Link href="/events#rates" className="text-link">Event packages <ArrowUpRight size={17} /></Link>}
            </div>
          </div>
          <figure className={styles.print}>
            <Image src={photo} alt={alt} width={event ? 1448 : 1100} height={event ? 1086 : 1414}
              sizes="(max-width: 760px) 90vw, (max-width: 1540px) 44vw, 670px" preload />
            <figcaption>
              <span>{caption}</span>
              <Image src="/brand/logos/measure-joy-icon-ink.svg" width={35} height={35} alt="" />
            </figcaption>
            <svg aria-hidden="true" viewBox="0 0 100 100" className={styles.flash}>
              <path fill="currentColor" d="M46 1h9l-1 33L73 8l8 5-21 27 32-12 3 9-33 10 35 6-2 10-34-8 25 24-7 7-24-25 8 34-10 2-6-35-10 33-9-3 12-32-27 21-5-8 26-19-33 1v-9l33 1L7 28l6-8 26 20-13-31 10-4 11 31Z" />
            </svg>
          </figure>
        </section>
        <GuestStories />
        <section className={styles.rates} id="rates" aria-labelledby="rates-title">
          <div className={styles.rateHeading}>
            <h2 id="rates-title">{event ? "Event rates" : "Rental rates"}</h2>
            <p>{rateSummary}</p>
          </div>
          {children}
        </section>
        {afterRates}
        <aside className={styles.other}>
          <div>
            <p>{event ? "Just need one camera?" : "Planning a party?"}</p>
            {!event && <span>Five guest cameras, on-site help from Christian and a next-day gallery from {dollars(eventRates.standard.price)}.</span>}
          </div>
          <Link href={event ? "/rentals" : "/events#rates"} className="text-link">
            {event ? "Explore individual rentals" : "Compare all four event packages"} <ArrowUpRight size={18} />
          </Link>
        </aside>
      </main>
      <SiteFooter />
    </>
  );
}

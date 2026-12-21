import { ChevronDown } from "lucide-react";
import { dollars, eventRates, extraHour, printFee } from "@/lib/camera-rates";
import styles from "./event-terms.module.css";

export function EventTerms() {
  return (
    <section className={styles.terms} id="faq" aria-labelledby="terms-title">
      <div>
        <h2 id="terms-title">Event FAQs</h2>
        <p>Christian stays on site to help guests check out and return cameras.</p>
        <details>
          <summary>Signature and Nationwide <ChevronDown aria-hidden="true" /></summary>
          <h3>Signature · {dollars(eventRates.signature.price)}</h3>
          <ul>
            <li>Full day coverage, up to {eventRates.signature.hours} hours</li>
            <li>5 cameras plus backup</li>
            <li>On site print station</li>
            <li>Same night teaser gallery of 20 photos</li>
            <li>Printed photo book for the host</li>
            <li>Full gallery the next day</li>
          </ul>
          <h3>Nationwide · {dollars(eventRates.nationwide.price)}</h3>
          <ul>
            <li>Flight and lodging included ($1,400 value)</li>
            <li>Full day coverage, up to {eventRates.nationwide.hours} hours ($3,500 value)</li>
            <li>Second host on site for the full day ($1,400 value)</li>
            <li>5 cameras plus backup, with an on site print station ($3,300 value)</li>
            <li>Same night teaser gallery, full gallery next day ($1,400 value)</li>
            <li>Printed photo book and a recap reel for the host ($1,200 value)</li>
          </ul>
          <p>Over $12,000 in total value. Full list on request.</p>
        </details>
      </div>
      <div>
        <details open>
          <summary>How many cameras do we get? <ChevronDown aria-hidden="true" /></summary>
          <p>Five guest cameras, plus a backup. Your guests pass them around all night.</p>
          <p>We need one small table or a small tent space for camera pickup and return.</p>
        </details>
        <details>
          <summary>How long do you stay? <ChevronDown aria-hidden="true" /></summary>
          <p>Up to {eventRates.standard.hours} hours. An extra hour is {dollars(extraHour)}.</p>
          <p>That’s for event nights, weddings and corporate events. Signature includes up to {eventRates.signature.hours} hours and Nationwide up to {eventRates.nationwide.hours} hours.</p>
        </details>
        <details>
          <summary>When do we get our photos? <ChevronDown aria-hidden="true" /></summary>
          <p>The full gallery is ready the next day.</p>
          <p>Guests can use the gallery link to view and download their photos.</p>
        </details>
        <details>
          <summary>How do we book? <ChevronDown aria-hidden="true" /></summary>
          <p>A 50% deposit holds your date. The rest is due the day of the event.</p>
          <p>We send a short contract before you book. Pay by Stripe, Zelle, Venmo, PayPal, or card.</p>
        </details>
        <details>
          <summary>What if a camera breaks or gets lost? <ChevronDown aria-hidden="true" /></summary>
          <p>Normal wear and small drops are covered. A lost camera is $250.</p>
          <p>The fee in your contract is per lost camera. Insurance and coverage details on request.</p>
        </details>
        <details>
          <summary>Can we get prints? <ChevronDown aria-hidden="true" /></summary>
          <p>Yes. {dollars(printFee)} for up to 100 prints.</p>
          <p>That’s the add-on price for event nights, weddings and corporate events. Signature and Nationwide include an on-site print station.</p>
          <p>Ask Christian about adding a photo book or a teaser gallery to an event night, wedding or corporate event.</p>
        </details>
        <details>
          <summary>Do you travel? <ChevronDown aria-hidden="true" /></summary>
          <p>Yes. Travel past 30 miles is quoted per event.</p>
          <p>Travel within 30 miles of Covina is included. We quote longer trips before you book. Nationwide includes flight and lodging.</p>
        </details>
        <details>
          <summary>What if the gallery is late? <ChevronDown aria-hidden="true" /></summary>
          <p>You get $50 back for each day late, up to the deposit.</p>
        </details>
      </div>
    </section>
  );
}

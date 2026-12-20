import { ChevronDown } from "lucide-react";
import { dollars, eventRates, extraHour, printFee } from "@/lib/camera-rates";
import styles from "./event-terms.module.css";

export function EventTerms() {
  return (
    <section className={styles.terms} aria-labelledby="terms-title">
      <div>
        <h2 id="terms-title">Good to know</h2>
        <p>Our promise is 5 working cameras, a backup camera on site, and your gallery the next day.</p>
      </div>
      <div>
        <details open>
          <summary>How to book <ChevronDown aria-hidden="true" /></summary>
          <p>We send a short contract before you book. Your date is held when the deposit is paid.</p>
          <p>50% deposit holds your date. The rest is due the day of the event. Pay by Stripe, Zelle, Venmo, PayPal, or card.</p>
        </details>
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
        <details>
          <summary>Add-ons <ChevronDown aria-hidden="true" /></summary>
          <p>{dollars(extraHour)} per extra hour. On site prints are {dollars(printFee)} for up to 100 prints.
            Signature and Nationwide include an on site print station.</p>
          <p>Ask Christian about adding a photo book or a teaser gallery to an event night, wedding or corporate event.</p>
        </details>
        <details>
          <summary>Travel and setup <ChevronDown aria-hidden="true" /></summary>
          <p>Travel is included up to about 30 miles from Covina. Past that, we quote it before you book.
            Nationwide includes flight and lodging.</p>
          <p>We need one small table, or a small tent space, for check out and return. Christian stays on site the whole event.</p>
        </details>
        <details>
          <summary>Damage cover and lost cameras <ChevronDown aria-hidden="true" /></summary>
          <p>Normal wear and small drops are covered. You do not pay for normal use.
            The lost camera fee in the contract is $250 per camera.</p>
          <p>Insurance and coverage details on request.</p>
        </details>
        <details>
          <summary>Gallery delivery <ChevronDown aria-hidden="true" /></summary>
          <p>You get the full gallery link the next day. Guests can view and download their photos.</p>
          <p>If the gallery is ever late, you get $50 back for each day late, up to the deposit.</p>
        </details>
      </div>
    </section>
  );
}

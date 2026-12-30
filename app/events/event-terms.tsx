import { ChevronDown } from "lucide-react";
import { dollars, eventRates, extraHour, extraCamera, damageWaiverFee, printFee } from "@/lib/camera-rates";
import { EventQuestion } from "./event-question";
import styles from "./event-terms.module.css";

export function EventTerms() {
  return (
    <>
    <section className={styles.terms} aria-labelledby="booking-terms-title">
      <div><h2 id="booking-terms-title">Booking terms</h2><p>Before booking, confirm availability and agree to the rental agreement.</p></div>
      <div>
        <p><strong>Payment:</strong> A 50% deposit books the date. The balance is due 14 days before your event; bookings less than 14 days out are paid in full at booking.</p>
        <p><strong>Camera hold:</strong> A refundable $250 hold is placed the day before the event and released within 3 business days after cameras are counted back. An unreturned camera costs $250. Damage beyond normal wear is $250 or the repair cost if lower. Normal wear and small drops are covered. The optional $25 damage waiver covers accidental damage, not missing cameras.</p>
        <p><strong>Cancellation:</strong> Full refund 30 or more days out; half the deposit refunded 14–29 days out; deposit kept under 14 days. Other payments are refunded. One free date move at least 14 days out. If Measure Joy cancels, everything is refunded.</p>
        <p><strong>Gallery:</strong> Delivered the next day; $50 back for each late day, up to the deposit.</p>
      </div>
    </section>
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
        <EventQuestion id="cameras" initiallyOpen>
          <p>Five guest cameras, plus a backup. Your guests pass them around all night.</p>
          <p>Extra cameras past the five are {dollars(extraCamera)} each.</p>
          <p>We need one small table or a small tent space for camera pickup and return.</p>
        </EventQuestion>
        <EventQuestion id="hours">
          <p>Up to {eventRates.standard.hours} hours. An extra hour is {dollars(extraHour)}.</p>
          <p>That’s for budgeted events, weddings and quinceañeras. Signature includes up to {eventRates.signature.hours} hours and Nationwide up to {eventRates.nationwide.hours} hours.</p>
        </EventQuestion>
        <EventQuestion id="photos">
          <p>The full gallery is ready the next day.</p>
          <p>Guests can use the gallery link to view and download their photos.</p>
        </EventQuestion>
        <EventQuestion id="booking">
          <p>A 50% deposit holds your date. The balance is due 14 days before the event.</p>
          <p>Contact Christian to confirm availability and agree to the rental agreement before payment.</p>
        </EventQuestion>
        <EventQuestion id="damage">
          <p>Normal wear and small drops are covered. A lost camera is $250.</p>
          <p>Damage beyond normal wear is $250 or the repair cost if lower. The optional {dollars(damageWaiverFee)} damage waiver covers accidental damage to any camera, not missing cameras.</p>
        </EventQuestion>
        <EventQuestion id="prints">
          <p>Yes. {dollars(printFee)} for up to 100 prints.</p>
          <p>That’s the add-on price for budgeted events, weddings and quinceañeras. Signature and Nationwide include an on-site print station.</p>
          <p>Ask Christian about adding a photo book or a teaser gallery to an event night, wedding or corporate event.</p>
        </EventQuestion>
        <EventQuestion id="travel">
          <p>Yes. Travel past 30 miles is quoted per event.</p>
          <p>Travel within 30 miles of Covina is included. We quote longer trips before you book. Nationwide includes flight and lodging.</p>
        </EventQuestion>
        <EventQuestion id="late">
          <p>You get $50 back for each day late, up to the deposit.</p>
        </EventQuestion>
      </div>
    </section>
    </>
  );
}

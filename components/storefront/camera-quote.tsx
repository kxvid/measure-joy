"use client";

import { useState } from "react";
import { Mail, Minus, Plus } from "lucide-react";
import {
  bookingEmail, bookingLink, cameraRates, depositHold, dollars,
  eventEstimate, eventRates, extraHour, extraCamera, damageWaiverFee, eventCameraHold, printFee, rentalPrice,
  type CameraRate, type EventRate,
} from "@/lib/camera-rates";
import styles from "./camera-services.module.css";

function Counter({ value, minimum, noun, onChange }: {
  value: number;
  minimum: number;
  noun: string;
  onChange: (n: number) => void;
}) {
  return (
    <div className={styles.counter}>
      <button type="button" aria-label={`Remove one ${noun}`} disabled={value <= minimum}
        onClick={() => onChange(value - 1)}><Minus size={17} /></button>
      <span>{value}</span>
      <button type="button" aria-label={`Add one ${noun}`}
        onClick={() => onChange(value + 1)}><Plus size={17} /></button>
    </div>
  );
}

function QuoteTotal({ label, total, note, link, payment }: {
  label: string;
  total: number;
  note: string;
  link: string;
  payment?: { deposit: number; balance: number };
}) {
  return (
    <div className={styles.total}>
      <div role="status" aria-atomic="true">
        <p>{label}</p>
        <strong>{dollars(total)}</strong>
        {payment && (
          <dl className={styles.split}>
            <div><dt>50% deposit</dt><dd>{dollars(payment.deposit)}</dd></div>
            <div><dt>Due 14 days before event</dt><dd>{dollars(payment.balance)}</dd></div>
          </dl>
        )}
        <p>{note}</p>
      </div>
      <a className="button button-dark" href={link}>
        <Mail size={18} /> Email Christian about availability
      </a>
      <small>Opens your email app. Add your dates and send to <a href={link}>{bookingEmail}</a>.</small>
    </div>
  );
}

export function EventQuote() {
  const [rate, setRate] = useState<EventRate>("standard");
  const [extra, setExtra] = useState(0);
  const [prints, setPrints] = useState(false);
  const [cameras, setCameras] = useState(0);
  const [waiver, setWaiver] = useState(false);
  const plan = eventRates[rate];
  const quote = eventEstimate(rate, extra, prints, cameras, waiver);
  return (
    <div className={styles.quote}>
      <div>
        <fieldset>
          <legend>Choose your event rate</legend>
          {(Object.keys(eventRates) as EventRate[]).map((key) => (
            <label key={key}>
              <input type="radio" name="event" value={key} checked={key === rate}
                onChange={() => {
                  setRate(key);
                  if (eventRates[key].printStation) setPrints(false);
                }} />
              <span>{eventRates[key].label}
                <small>
                  {eventRates[key].printStation ? "Full day coverage, up to " : "Up to "}
                  {eventRates[key].hours} hours
                  {key === "standard" && " · Corporate, baby showers, engagement parties, birthdays and graduations"}
                  {key === "wedding" && <mark className={styles.popular}>Most booked</mark>}
                  {key === "signature" && " · Print station, 20-photo teaser that night and a printed photo book"}
                  {key === "nationwide" && " · Second host on site all day, flight and lodging, print station, teaser that night, printed photo book and recap reel"}
                </small>
              </span>
              <strong>{dollars(eventRates[key].price)}</strong>
            </label>
          ))}
        </fieldset>
        <div className={styles.quantity}>
          <span>Extra hours<small>{dollars(extraHour)} per extra hour after {plan.hours} hours</small></span>
          <Counter value={extra} minimum={0} noun="extra hour" onChange={setExtra} />
        </div>
        <div className={styles.quantity}>
          <span>Extra cameras<small>{dollars(extraCamera)} each past the five included</small></span>
          <Counter value={cameras} minimum={0} noun="extra camera" onChange={setCameras} />
        </div>
        <label>
          <input type="checkbox" checked={waiver} onChange={(e) => setWaiver(e.target.checked)} />
          <span>Damage waiver<small>Accidental damage to any camera; not cameras that are not returned.</small></span>
          <strong>+{dollars(damageWaiverFee)}</strong>
        </label>
        {!plan.printStation && (
          <label>
            <input type="checkbox" checked={prints} onChange={(e) => setPrints(e.target.checked)} />
            <span>On site prints<small>Up to 100 prints</small></span>
            <strong>+{dollars(printFee)}</strong>
          </label>
        )}
      </div>
      <QuoteTotal label={`${quote.duration} · Estimated event fee`} total={quote.total}
        payment={quote} note={quote.travel + ` Separate ${dollars(eventCameraHold)} refundable camera hold the day before. Confirm payment details for short-notice bookings.`} link={quote.link} />
    </div>
  );
}

export function RentalQuote() {
  const [rate, setRate] = useState<CameraRate>("vacation");
  const [days, setDays] = useState(4);
  const plan = cameraRates[rate];
  const total = rentalPrice(rate, days);
  const time = `${days} ${days === 1 ? "day" : "days"}`;
  return (
    <div className={styles.quote}>
      <div>
        <fieldset>
          <legend>Choose a rental</legend>
          {(Object.keys(cameraRates) as CameraRate[]).map((key) => (
            <label key={key}>
              <input type="radio" name="rental" value={key} checked={key === rate}
                onChange={() => { setRate(key); setDays(cameraRates[key].minimum); }} />
              <span>{cameraRates[key].label}
                {key === "vacation" && <small>4-day minimum · Photos sent after your trip</small>}
              </span>
              <strong>{dollars(cameraRates[key].price)}/day</strong>
            </label>
          ))}
        </fieldset>
        <div className={styles.quantity}>
          <span>Rental days<small>One camera at {dollars(plan.price)} a day</small></span>
          <Counter value={days} minimum={plan.minimum} noun="rental day" onChange={setDays} />
        </div>
      </div>
      <QuoteTotal label={`${time} · Rental fee`} total={total}
        note={`A separate ${dollars(depositHold)} refundable deposit hold applies to either rental.`}
        link={bookingLink("Rent a Measure Joy camera", [
          `I’d like to rent one camera for ${time} (${plan.label.toLowerCase()}).`,
          `Rental fee: ${dollars(total)} plus a separate ${dollars(depositHold)} refundable deposit hold.`,
          "", "Start date: ", "Return date: ", "City: ",
        ])} />
    </div>
  );
}

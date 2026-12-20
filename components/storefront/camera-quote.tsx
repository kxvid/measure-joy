"use client";

import { useState } from "react";
import { Mail, Minus, Plus } from "lucide-react";
import {
  bookingEmail, bookingLink, cameraRates, depositHold, dollars,
  eventPrice, eventRates, extraHour, includedHours, rentalPrice,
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

function QuoteTotal({ label, total, note, link }: {
  label: string;
  total: number;
  note: string;
  link: string;
}) {
  return (
    <div className={styles.total}>
      <div role="status" aria-atomic="true">
        <p>{label}</p>
        <strong>{dollars(total)}</strong>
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
  const total = eventPrice(rate, extra);
  const duration = extra ? `${includedHours + extra} hours` : `Up to ${includedHours} hours`;
  return (
    <div className={styles.quote}>
      <div>
        <fieldset>
          <legend>Choose your event rate</legend>
          {(Object.keys(eventRates) as EventRate[]).map((key) => (
            <label key={key}>
              <input type="radio" name="event" value={key} checked={key === rate} onChange={() => setRate(key)} />
              <span>{eventRates[key].label}
                {key === "first" && <small>Then the standard rate. Confirm with Christian.</small>}
              </span>
              <strong>{dollars(eventRates[key].price)}</strong>
            </label>
          ))}
        </fieldset>
        <div className={styles.quantity}>
          <span>Extra hours<small>{dollars(extraHour)} per hour after the first {includedHours}</small></span>
          <Counter value={extra} minimum={0} noun="extra hour" onChange={setExtra} />
        </div>
      </div>
      <QuoteTotal label={`${duration} · Estimated event fee`} total={total}
        note="Travel within about 30 miles of Covina is included. Christian quotes longer trips before you book."
        link={bookingLink("Book cameras for my event", [
          "I’d like five guest cameras and on-site help for my event.",
          `Rate requested: ${eventRates[rate].label} (${duration.toLowerCase()})`,
          `Estimated fee before any extra travel: ${dollars(total)}`,
          "", "Event date and start time: ", "Venue and city: ", "Event type and guest count: ",
        ])} />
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

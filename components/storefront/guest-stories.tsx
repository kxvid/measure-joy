"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight, Play } from "lucide-react";
import { trackGuestInteraction } from "@/lib/guest-analytics";
import type { TestimonialId } from "@/lib/guest-engagement";
import styles from "./guest-stories.module.css";

const events: Array<{ name: string; when: string; clips: Clip[] }> = [
  {
    name: "SÜPAFIT Run Club", when: "Dec 19, 2026",
    clips: [
      {
        id: "robert", name: "Robert", role: "Run club host", duration: "0:30",
        quote: "Everyone said it was really cool.",
        note: "The photos went out to the runners the same day.",
      },
      {
        id: "riza", name: "Riza", role: "Run club guest", duration: "0:38",
        quote: "I thought it was pretty cool that we were able to take our own photos.",
      },
      {
        id: "mindy", name: "Mindy", role: "Run club guest", duration: "0:36",
        quote: "My phone was out of storage, and I wasn’t gonna be able to take pictures of today’s event. Having this really came in handy.",
      },
    ],
  },
  {
    name: "Pretty Boy DJ Club", when: "Kitsch Bar · Dec 4, 2026",
    clips: [{
      id: "club-night", name: "Club night guests", duration: "0:27",
      quote: "We took a lot of great photos.",
    }],
  },
  {
    name: "Engagement party", when: "Yucca Valley · Dec 12, 2026",
    clips: [{
      id: "engagement", name: "The bride and groom", duration: "0:27",
      quote: "We just had the most wonderful experience with Measure Joy.",
    }],
  },
];

type Clip = { id: TestimonialId; name: string; role?: string; duration: string; quote: string; note?: string };

// Keep native playback available before hydration and when scripting is off.
const subscribe = () => () => {};

function GuestVideo({ clip, enhanced }: { clip: Clip; enhanced: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  // null before playback, false for an unmeasured play, true for a measured one.
  // Resume and buffering can both fire playing again before a single ended.
  const measuredPlay = useRef<boolean | null>(null);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const source = `/testimonials/${clip.id}`;

  function play() {
    const player = video.current;
    if (!player) return;
    setStarted(true);
    player.focus({ preventScroll: true });
    player.play().catch(() => {
      if (player.error) setFailed(true);
    });
  }

  return (
    <figure>
      <div className={styles.frame}>
        <video ref={video} width={720} height={1280} aria-label={`${clip.name}, captioned video`}
          src={`${source}.mp4`} poster={`${source}.webp`} preload="none" playsInline
          tabIndex={enhanced && !started ? -1 : 0} controls={!enhanced || started}
          onPlay={() => setStarted(true)}
          onPlaying={() => {
            measuredPlay.current ??= trackGuestInteraction({ type: "video", id: clip.id, action: "start" });
          }}
          onEnded={() => {
            if (measuredPlay.current) {
              trackGuestInteraction({ type: "video", id: clip.id, action: "complete" });
            }
            measuredPlay.current = null;
          }}
          onError={() => setFailed(true)} />
        {enhanced && !started && !failed && (
          <button type="button" className={styles.play} onClick={play}
            aria-label={`Play ${clip.name} with sound, ${clip.duration}`}>
            <span><Play size={20} fill="currentColor" aria-hidden="true" /></span>
            <span>{clip.duration}</span>
          </button>
        )}
      </div>
      <figcaption>
        {failed && <a href={`${source}.mp4`}>Open video directly</a>}
        <p><strong>{clip.name}</strong>{clip.role && <span> · {clip.role}</span>}</p>
        <blockquote>“{clip.quote}”</blockquote>
        {clip.note && <p className={styles.note}>{clip.note}</p>}
      </figcaption>
    </figure>
  );
}

export function GuestStories() {
  const rail = useRef<HTMLDivElement>(null);
  const enhanced = useSyncExternalStore(subscribe, () => true, () => false);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  function updateArrows() {
    const row = rail.current;
    if (!row) return;
    setAtStart(row.scrollLeft < 1);
    setAtEnd(row.scrollLeft + row.clientWidth >= row.scrollWidth - 1);
  }

  useEffect(() => {
    const row = rail.current;
    if (!row) return;
    const resize = new ResizeObserver(updateArrows);
    resize.observe(row);
    const visibility = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting && entry.target instanceof HTMLVideoElement &&
          document.pictureInPictureElement !== entry.target) entry.target.pause();
      }
    });
    row.querySelectorAll("video").forEach(video => visibility.observe(video));
    return () => {
      resize.disconnect();
      visibility.disconnect();
    };
  }, []);

  function move(direction: number) {
    const row = rail.current;
    if (!row) return;
    const [first, second] = row.querySelectorAll("figure");
    row.scrollBy({ left: direction * (second.offsetLeft - first.offsetLeft) });
  }

  return (
    <section id="testimonials" className={styles.stories} aria-labelledby="guest-title">
      <div className={styles.heading}>
        <h2 id="guest-title">What guests <em>say</em></h2>
        {enhanced && !(atStart && atEnd) && (
          <div className={styles.arrows}>
            <button type="button" aria-label="Previous video" disabled={atStart} onClick={() => move(-1)}>
              <ArrowLeft size={20} />
            </button>
            <button type="button" aria-label="Next video" disabled={atEnd} onClick={() => move(1)}>
              <ArrowRight size={20} />
            </button>
          </div>
        )}
      </div>
      <div className={styles.rail} ref={rail} onScroll={updateArrows} onPlay={e => {
        for (const video of e.currentTarget.querySelectorAll("video")) {
          if (video !== e.target) video.pause();
        }
      }}>
        {events.map(event => (
          <section key={event.name} className={styles.group} aria-label={event.name}>
            <header>
              <h3>{event.name}</h3>
              <p>{event.when}</p>
            </header>
            <div className={styles.clips}>
              {event.clips.map(clip => <GuestVideo key={clip.id} clip={clip} enhanced={enhanced} />)}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { trackGuestInteraction } from "../lib/guest-analytics.ts";
import { testimonialLabels, faqLabels, videoEvent, faqEvent } from "../lib/guest-engagement.ts";
import makeLoader from "./helpers/load-tsx.cjs";

const start = { type: "video", id: "robert", action: "start" };
const booking = { type: "faq", id: "booking" };

function browser(t) {
  const previousId = process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID;
  process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID = "G-TEST123";
  const calls = [];
  const consent = { version: 1, analytics: true, marketing: true };
  const globals = {
    window: { gtag: (...args) => calls.push(args), fbq: () => calls.push("unexpected pixel") },
    document: { referrer: "https://example.com/private?user=secret" },
    location: new URL("https://www.measurejoy.org/events?user=secret#private"),
    localStorage: { getItem: () => JSON.stringify(consent) },
    navigator: { globalPrivacyControl: false },
  };
  for (const [name, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  }
  t.after(() => {
    if (previousId === undefined) delete process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID;
    else process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID = previousId;
  });
  return { calls, consent, ...globals };
}

test("fixed event IDs identify all five recordings and eight questions without sending copy or private URLs", t => {
  const { calls, location } = browser(t);
  for (const id of Object.keys(testimonialLabels)) {
    for (const action of ["start", "complete"]) {
      assert.equal(trackGuestInteraction({ type: "video", id, action }), true);
      assert.equal(calls.at(-1)[1], videoEvent(id, action));
    }
  }
  for (const id of Object.keys(faqLabels)) {
    assert.equal(trackGuestInteraction({ type: "faq", id }), true);
    assert.equal(calls.at(-1)[1], faqEvent(id));
  }
  assert.equal(new Set(calls.map(call => call[1])).size, 18);
  for (const [command, name, payload] of calls) {
    assert.equal(command, "event");
    assert.match(name, /^mj_(video_0[1-5]_(start|complete)|faq_[a-z]+_open)$/);
    assert.deepEqual(payload, {
      send_to: "G-TEST123", page_location: "https://www.measurejoy.org/events",
      page_referrer: "https://example.com", page_title: "Measure Joy",
    });
  }
  location.href = "https://measurejoy.org/rentals/?user=secret";
  assert.equal(trackGuestInteraction(start), true);
  assert.equal(calls.at(-1)[2].page_location, "https://measurejoy.org/rentals/");
  assert.equal(trackGuestInteraction(booking), false);
});

test("guest tracking fails closed for off-site, non-service and unrecognized inputs", t => {
  const { calls, location } = browser(t);
  for (const bad of [
    { ...start, action: "customer" }, { ...start, id: "robert@test.com" },
    { ...booking, id: "__proto__" }, { ...booking, id: "private" }, { ...booking, type: "other" },
  ]) assert.equal(trackGuestInteraction(bad), false);
  for (const url of [
    "https://preview.vercel.app/events", "https://www.measurejoy.org.evil.example/events",
    "https://measurejoy.org/event", "https://measurejoy.org/shop", "https://measurejoy.org/admin/analytics",
  ]) {
    location.href = url;
    assert.equal(trackGuestInteraction(start), false);
    assert.equal(trackGuestInteraction(booking), false);
  }
  assert.deepEqual(calls, []);
});

test("each interaction respects consent, revocation, GPC, disabled tags and blockers", t => {
  const { calls, window, consent, navigator, localStorage } = browser(t);
  consent.analytics = false;
  assert.equal(trackGuestInteraction(start), false);
  consent.analytics = true;
  assert.equal(trackGuestInteraction(start), true);
  consent.analytics = false;
  assert.equal(trackGuestInteraction({ ...start, action: "complete" }), false);
  consent.analytics = true;
  navigator.globalPrivacyControl = true;
  assert.equal(trackGuestInteraction(booking), false);
  navigator.globalPrivacyControl = false;
  window["ga-disable-G-TEST123"] = true;
  assert.equal(trackGuestInteraction(start), false);
  window["ga-disable-G-TEST123"] = false;
  process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID = "";
  assert.equal(trackGuestInteraction(start), false);
  process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID = "G-TEST123";
  window.gtag = () => { throw new Error("Blocked"); };
  assert.equal(trackGuestInteraction(booking), false);
  window.gtag = () => calls.push("unexpected");
  localStorage.getItem = () => { throw new Error("Storage disabled"); };
  assert.equal(trackGuestInteraction(start), false);
  assert.equal(calls.length, 1);
});

function findElement(node, match) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, match);
      if (found) return found;
    }
  } else if (node?.props) {
    if (match(node)) return node;
    return findElement(node.props.children, match);
  }
}

test("video playback waits for playing, ignores buffering and resumes, and counts a replay", () => {
  const actions = [];
  const { GuestStories } = makeLoader({
    react: {
      useRef: () => ({ current: null }), useState: v => [v, () => {}],
      useEffect: () => {}, useSyncExternalStore: () => true,
    },
    "@/lib/guest-analytics": { trackGuestInteraction: event => { actions.push(event.action); return actions.length > 1; } },
  })("components/storefront/guest-stories.tsx");
  const first = findElement(GuestStories(), node => node.props.clip?.id === "robert");
  const video = findElement(first.type(first.props), node => node.type === "video").props;
  video.onPlay();
  assert.deepEqual(actions, []);
  video.onPlaying();
  video.onPlaying();
  video.onEnded(); // No completion if the start was declined.
  assert.deepEqual(actions, ["start"]);
  video.onPlaying();
  video.onPlay();
  video.onPlaying();
  video.onEnded();
  video.onEnded();
  video.onPlaying();
  assert.deepEqual(actions, ["start", "start", "complete", "start"]);
});

test("only an intentional closed-to-open FAQ toggle counts, including a later reopen", () => {
  const opens = [];
  const { EventQuestion } = makeLoader({
    react: { useRef: value => ({ current: value }) },
    "@/lib/guest-analytics": { trackGuestInteraction: event => opens.push(event.id) },
  })("app/events/event-question.tsx");
  const faq = EventQuestion({ id: "cameras", initiallyOpen: true });
  const summary = findElement(faq, node => node.type === "summary");
  const details = { open: true };
  const toggle = open => {
    details.open = open;
    faq.props.onToggle({ currentTarget: details });
  };
  const click = (isTrusted = true) => summary.props.onClick({
    isTrusted, currentTarget: { closest: () => details },
  });
  toggle(true); // The first answer is open in the HTML.
  click();
  toggle(false);
  toggle(true); // Browser find-in-page or script.
  toggle(false);
  click(false);
  toggle(true);
  assert.deepEqual(opens, []);
  for (let i = 0; i < 2; i++) {
    click();
    toggle(false);
    click();
    toggle(true);
    toggle(true);
  }
  assert.deepEqual(opens, ["cameras", "cameras"]);
});

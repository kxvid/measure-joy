import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderEventPage } from "../lib/event-page.ts";
import { bookingLink, eventPrice, rentalPrice } from "../lib/camera-rates.ts";
import { publicAnalyticsPath } from "../lib/analytics.ts";

const html = readFileSync(new URL("../app/event/index.html", import.meta.url), "utf8");
const album = "https://photos.example.com/a?key=abc&token=$1";

test("QR guests get a working first button without scripts, including when the gallery is reset", () => {
  for (const link of [null, "", "   ", "javascript:alert(1)", "http://insecure.example"]) {
    const page = renderEventPage(html, link);
    assert.doesNotMatch(page, /<script/i);
    assert.match(page, /class="btn primary" id="gallery" href="https:\/\/www.instagram.com\/measurejoycamera\/">\s*<strong id="galleryTitle">Gallery lands tomorrow/);
  }
});

test("published album replaces only the gallery and keeps URL parameters and direct booking intact", () => {
  const page = renderEventPage(html, album);
  assert.ok(page.includes('id="gallery" href="https://photos.example.com/a?key=abc&amp;token=$1"'));
  assert.ok(page.includes("Get today's gallery"));
  assert.doesNotMatch(page, /Gallery lands tomorrow|<script/i);
  assert.ok(page.includes('href="https://www.instagram.com/measurejoycamera/"'));
  assert.ok(page.includes("mailto:christian@measurejoy.org?"));
  const standalone = html.replace('const GALLERY_URL = "";', () => `const GALLERY_URL = "${album}";`);
  assert.equal(renderEventPage(standalone, null), page);
  assert.equal(renderEventPage(standalone, ""), renderEventPage(html, ""));
});

test("event overtime and vacation minimum are reflected in the fee, separate from the hold", () => {
  assert.equal(eventPrice("first", 0), 395);
  assert.equal(eventPrice("standard", 2), 745);
  assert.equal(eventPrice("wedding", 1), 820);
  assert.equal(rentalPrice("vacation", 1), 80);
  assert.equal(rentalPrice("vacation", 5), 100);
  assert.equal(rentalPrice("day", 1), 40);
  assert.equal(rentalPrice("day", 2), 80);
  const link = new URL(bookingLink("One & two", ["Trip #1", "$80"]));
  assert.equal(link.pathname, "christian@measurejoy.org");
  assert.equal(link.searchParams.get("subject"), "One & two");
  assert.ok(link.searchParams.get("body").includes("Trip #1\r\n$80"));
});

test("only the two marketing routes are eligible for storefront measurement", () => {
  assert.equal(publicAnalyticsPath("/events"), true);
  assert.equal(publicAnalyticsPath("/rentals"), true);
  assert.equal(publicAnalyticsPath("/event"), false);
  assert.equal(publicAnalyticsPath("/events/private"), false);
});

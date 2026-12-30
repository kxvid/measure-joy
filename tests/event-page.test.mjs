import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderEventPage } from "../lib/event-page.ts";
import { bookingLink, dollars, eventEstimate, eventRates, rentalPrice } from "../lib/camera-rates.ts";
import { publicAnalyticsPath } from "../lib/analytics.ts";

const html = readFileSync(new URL("../app/event/index.html", import.meta.url), "utf8");
const album = "a2f94a81-c2a5-45bf-9871-61bd2c945b56";

test("QR guests get a working first button without scripts, including when the gallery is reset", () => {
  for (const link of [null, "", "   ", "javascript:alert(1)", "http://insecure.example"]) {
    const page = renderEventPage(html, link);
    assert.doesNotMatch(page, /<script/i);
    assert.match(page, /class="btn primary" id="gallery" href="https:\/\/www.instagram.com\/measurejoycamera\/">\s*<strong id="galleryTitle">Gallery lands tomorrow/);
  }
});

test("published gallery links stay on this host and external links cannot be substituted", () => {
  const page = renderEventPage(html, album);
  assert.ok(page.includes(`id="gallery" href="/gallery/${album}"`));
  assert.ok(page.includes("Get today's gallery"));
  assert.doesNotMatch(page, /Gallery lands tomorrow|<script/i);
  assert.ok(page.includes('href="https://www.instagram.com/measurejoycamera/"'));
  assert.ok(page.includes("mailto:christian@measurejoy.org?"));
  const standalone = html.replace('const GALLERY_URL = "";', () => `const GALLERY_URL = "${album}";`);
  assert.equal(renderEventPage(standalone, null), renderEventPage(html, ""));
  assert.equal(renderEventPage(html, "https://photos.example.com"), renderEventPage(html, ""));
  assert.equal(renderEventPage(standalone, ""), renderEventPage(html, ""));
});

test("the four public packages show the right coverage, deposit and pre-event balance", () => {
  assert.deepEqual(Object.keys(eventRates), ["standard", "wedding", "signature", "nationwide"]);
  for (const [rate, hours, price, half] of [
    ["standard", 4, 495, "$247.50"],
    ["wedding", 4, 695, "$347.50"],
    ["signature", 8, 1995, "$997.50"],
    ["nationwide", 10, 10000, "$5,000"],
  ]) {
    const quote = eventEstimate(rate, 0);
    assert.equal(quote.total, price);
    assert.equal(quote.duration, `Up to ${hours} hours`);
    assert.equal(dollars(quote.deposit), half);
    assert.equal(quote.balance, quote.deposit);
    const link = new URL(quote.link);
    assert.equal(link.pathname, "christian@measurejoy.org");
    const body = link.searchParams.get("body");
    for (const text of [eventRates[rate].label, dollars(price), quote.duration, `50% deposit: ${half}`]) {
      assert.ok(body.includes(text), text);
    }
    assert.equal(body.includes("Flight and lodging included"), rate === "nationwide");
    assert.equal(body.includes("30 miles"), rate !== "nationwide");
  }
});

test("Nationwide includes the second host in its listed value without adding a charge", () => {
  const terms = readFileSync(new URL("../app/events/event-terms.tsx", import.meta.url), "utf8");
  const benefits = terms.match(/<h3>Nationwide[\s\S]*?<ul>([\s\S]*?)<\/ul>/)?.[1];
  assert.match(benefits, /Second host on site for the full day \(\$1,400 value\)/);
  const values = Array.from(benefits.matchAll(/\$([\d,]+) value/g), (m) => Number(m[1].replaceAll(",", "")));
  assert.equal(values.length, 6);
  assert.equal(values.reduce((sum, amount) => sum + amount, 0), 12200);
  assert.equal(eventEstimate("nationwide", 0).total, 10000);
});

test("public pages and prefilled inquiries exclude private offers", () => {
  const privateOffer = /first night|founding venue|referral|refer to us/i;
  for (const file of [
    "app/events/page.tsx", "app/events/event-terms.tsx", "app/rentals/page.tsx",
    "components/storefront/camera-services.tsx", "components/storefront/camera-quote.tsx",
  ]) {
    assert.doesNotMatch(readFileSync(new URL("../" + file, import.meta.url), "utf8"), privateOffer);
  }
  for (const rate of Object.keys(eventRates)) {
    assert.doesNotMatch(decodeURIComponent(eventEstimate(rate, 1, true).link), privateOffer);
  }
});

test("overtime and optional prints change the quote without duplicating a print station", () => {
  assert.equal(eventEstimate("standard", 2).total, 745);
  assert.equal(eventEstimate("wedding", 1).total, 820);
  const withPrints = eventEstimate("wedding", 1, true);
  assert.equal(withPrints.total, 970);
  assert.equal(withPrints.deposit, 485);
  assert.match(new URL(withPrints.link).searchParams.get("body"), /\$150 for up to 100 prints/);
  for (const [rate, fee] of [["signature", 2120], ["nationwide", 10125]]) {
    const quote = eventEstimate(rate, 1, true);
    assert.equal(quote.total, fee);
    assert.equal(quote.deposit, fee / 2);
    assert.doesNotMatch(new URL(quote.link).searchParams.get("body"), /\$150/);
  }
});

test("individual rental fees retain the vacation minimum and separate hold", () => {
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

 test("event add-ons include extra cameras and waiver, not hold in price", () => {
 const quote = eventEstimate("standard", 1, true, 2, true);
 assert.equal(quote.total, 945);
 assert.equal(quote.deposit, 472.5);
 const body = new URL(quote.link).searchParams.get("body");
 assert.match(body, /Extra cameras: 2 at \$75 each/);
 assert.match(body, /Damage waiver: \$25/);
 assert.match(body, /Balance due 14 days before/);
 assert.match(body, /Separate refundable camera hold: \$250/);
 });

import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import makeLoader from "./helpers/load-tsx.cjs";

const { EventTerms } = makeLoader()("app/events/event-terms.tsx");
const markup = renderToStaticMarkup(createElement(EventTerms));
const answers = new Map(Array.from(
  markup.matchAll(/<summary>([^<]+)[\s\S]*?<\/summary>([\s\S]*?)<\/details>/g),
  ([, question, response]) => [question.trim(), response],
));

test("event FAQs render the eight approved questions with their answers", () => {
  const expected = [
    ["How many cameras do we get?", "Five guest cameras, plus a backup. Your guests pass them around all night."],
    ["How long do you stay?", "Up to 4 hours. An extra hour is $125."],
    ["When do we get our photos?", "The full gallery is ready the next day."],
    ["How do we book?", "A 50% deposit holds your date. The balance is due 14 days before the event."],
    ["What if a camera breaks or gets lost?", "Normal wear and small drops are covered. Each lost camera is $250."],
    ["Can we get prints?", "Yes. $150 for up to 100 prints."],
    ["Do you travel?", "Yes. Travel past 30 miles is quoted per event."],
    ["What if the gallery is late?", "You get $50 refunded to your original payment method for each day late, up to the deposit."],
  ];
  for (const [question, answer] of expected) {
    assert.ok(answers.get(question)?.includes(`<p>${answer}</p>`), question);
  }
});

test("FAQ answers explain longer coverage, included prints and Nationwide travel", () => {
  assert.match(answers.get("How long do you stay?"), /Signature.*8 hours.*Nationwide.*10 hours/);
  assert.match(answers.get("Can we get prints?"), /Signature and Nationwide include.*print station/);
  assert.match(answers.get("Do you travel?"), /Nationwide includes flight and lodging/);
});

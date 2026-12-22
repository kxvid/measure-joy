import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import makeLoader from "./helpers/load-tsx.cjs";

const { GuestStories } = makeLoader()("components/storefront/guest-stories.tsx");
const markup = renderToStaticMarkup(createElement(GuestStories));

test("guest videos stay grouped by event without either combined reel", () => {
  const groups = markup.split("<h3>").slice(1).map(group => [
    group.split("</h3>")[0],
    [...group.matchAll(/src="\/testimonials\/([^"]+)\.mp4"/g)].map(match => match[1]),
  ]);
  assert.deepEqual(groups, [
    ["Engagement party", ["engagement"]],
    ["SÜPAFIT Run Club", ["robert", "riza", "mindy"]],
    ["Pretty Boy DJ Club", ["club-night"]],
  ]);
});

test("all clips have local posters and native, on-demand playback without JavaScript", () => {
  const videos = [...markup.matchAll(/<video [^>]*>/g)];
  assert.equal(videos.length, 5);
  for (const [tag] of videos) {
    assert.match(tag, /aria-label="[^"]+"/);
    assert.match(tag, /controls=""/);
    assert.match(tag, /playsInline=""/i);
    assert.match(tag, /preload="none"/);
    assert.doesNotMatch(tag, /autoplay|muted/i);
    const path = tag.match(/src="(\/testimonials\/[^"]+)\.mp4"/)[1];
    assert.ok(tag.includes(`poster="${path}.webp"`));
    for (const ext of ["mp4", "webp"]) {
      assert.ok(statSync(`public${path}.${ext}`).size > 0);
    }
  }
});

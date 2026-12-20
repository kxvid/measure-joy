import "server-only";
import { guestHeaders, type Album } from "./gallery-guest";

const styles = `
:root{--paper:#f4f1e8;--ink:#191919;--coral:#ff5439;--lime:#daff4f}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:17px/1.45 Arial,Helvetica,sans-serif}
main{max-width:1160px;padding:clamp(20px,4vw,42px) clamp(16px,4vw,36px) 60px;margin:auto}
a{color:inherit;text-underline-offset:4px}
a,button{touch-action:manipulation}
:focus-visible{outline:3px solid var(--ink);outline-offset:5px}
header,nav,.row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px}
header{border-bottom:1px solid #19191933;padding-bottom:14px}
.brand img{display:block;width:clamp(136px,22vw,172px);height:auto}
h1{font-size:clamp(40px,6vw,72px);line-height:.98;letter-spacing:-.06em;margin:36px 0 14px;overflow-wrap:anywhere;text-wrap:balance}
p{margin:0 0 22px}
button,input,.button{font:inherit;color:inherit;min-height:48px}
button,.button{cursor:pointer;border:2px solid;border-radius:12px;background:white;font-weight:bold;box-shadow:3px 3px var(--ink);padding:11px 16px;text-decoration:none;display:inline-flex;justify-content:center;align-items:center}
button:active,.button:active{transform:translate(2px,2px);box-shadow:none}
button:hover,.button:hover{text-decoration:underline}
.lime{background:var(--lime)}
.lock,.back{font-size:15px;min-height:44px}
.center{max-width:460px;margin:clamp(22px,7vh,82px) auto 0;text-align:center}
.center .brand{display:inline-block}
.center h1{font-size:clamp(44px,9vw,64px);margin-top:26px}
.center p{max-width:32ch;margin-inline:auto}
.panel{background:white;padding:clamp(18px,4vw,28px);border:2px solid;border-radius:20px;box-shadow:5px 5px var(--ink);text-align:left;margin:28px 3px 32px 0}
label{display:block;font-weight:bold}
input{border:1.5px solid;border-radius:9px;padding:12px;width:100%;margin:9px 0 16px;background:var(--paper)}
.panel button{width:100%;background:var(--coral)}
.panel [role=alert]{color:#a02416;font-size:16px;margin:0 0 14px;max-width:none;font-weight:600}
.center .back{display:inline-flex;align-items:center}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(42%,210px),1fr));gap:clamp(8px,1.3vw,16px);margin-top:24px}
.tiles a{display:block;background:#e0ddd5;aspect-ratio:1;scroll-margin:18px}
.tiles img{display:block;width:100%;height:100%;object-fit:cover}
.tiles a:hover{outline:3px solid var(--ink)}
nav{margin:24px 0 16px;font-weight:bold;font-size:15px}
nav a{display:inline-flex;align-items:center;min-height:44px}
.full{width:100%;height:auto;max-height:70vh;object-fit:contain;display:block;background:#eae7de}
.row{margin:20px 0}
.row a{flex:auto}
.next{max-width:49%}
small{display:block;margin-top:25px;text-align:center}
@media(max-width:480px){.row .lime{order:-1;width:100%}.row{gap:16px}.lock{padding:8px 12px}}
`;

const brand =
  '<a class="brand" href="/"><img src="/brand/logos/measure-joy-horizontal-ink.svg" alt="Measure Joy" width="640" height="140"></a>';
const back = '<a class="back" href="/event">Back to the event page</a>';

function html(body: string, status = 200, retryAfter?: number) {
  return new Response(
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow,noimageindex">
<meta name="referrer" content="no-referrer">
<title>Private gallery | Measure Joy</title>
<style>${styles}</style></head><body><main>${body}</main></body></html>`,
    {
      status,
      headers: {
        ...guestHeaders,
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
        ...(retryAfter ? { "Retry-After": String(retryAfter) } : {}),
      },
    },
  );
}

export function unavailable(status: 403 | 404 | 503 = 404) {
  const message =
    status === 503
      ? "Please try again in a few minutes."
      : status === 403
        ? "Open the original gallery link and try again."
        : "This link may have expired. Check with your host for the latest gallery link.";
  return html(
    `<div class="center">${brand}<h1>Gallery unavailable</h1>
    <p>${message}</p>${back}</div>`,
    status,
  );
}

export function passwordPage(id: string, status: 200 | 400 | 401 | 429 = 200, retryAfter?: number) {
  const message =
    status === 429
      ? "Too many attempts. Try again in a minute."
      : status === 400
        ? "Enter your event password."
        : status === 401
          ? "That password didn’t match. Check it with your host and try again."
          : "";
  return html(
    `<div class="center">${brand}
    <h1>Photos from<br>your night.</h1>
    <p>Enter the password your host shared to see and save the photos.</p>
    <form class="panel" method="post" action="/gallery/${id}/unlock">
      <label for="password">Event password</label>
      <input id="password" name="password" type="password" required maxlength="128"
        autocomplete="current-password" autocapitalize="none" spellcheck="false"
        ${message ? 'aria-describedby="error"' : ""}>
      ${message ? `<p role="alert" id="error">${message}</p>` : ""}
      <button type="submit">Open gallery</button>
    </form>${back}</div>`,
    status,
    retryAfter,
  );
}

function escapeText(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function albumPage(album: Album, photo: string | null) {
  const path = "/gallery/" + album.id;
  const header = `<header>${brand}<form method="post" action="${path}/lock">
    <button class="lock" type="submit">Lock gallery</button></form></header>`;
  const photos = album.photos;
  const count = photos.length;
  const date = new Intl.DateTimeFormat("en-US", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "America/Los_Angeles",
  }).format(new Date(album.expiresAt));
  const expiry = `Save your photos before ${date} Pacific time. They’ll be deleted automatically.`;
  if (photo !== null) {
    const i = photos.indexOf(photo);
    if (i < 0) return unavailable();
    const src = path + "/photo/" + photo;
    return html(`${header}
      <nav><a href="${path}#p${i}">← All photos</a><span>Photo ${i + 1} of ${count}</span></nav>
      <img src="${src}" alt="Event photo ${i + 1}" class="full">
      <div class="row">
        ${i > 0 ? `<a class="button next" href="${path}?photo=${photos[i - 1]}">← Previous</a>` : ""}
        <a class="button lime" href="${src}?download=1" download>Download photo</a>
        ${i < count - 1 ? `<a class="button next" href="${path}?photo=${photos[i + 1]}">Next →</a>` : ""}
      </div><small>${expiry}</small>`);
  }
  return html(`${header}
    <h1>${escapeText(album.title)}</h1>
    <p>${count} ${count === 1 ? "photo" : "photos"} · Tap a photo to view or download it.</p>
    <p>${expiry}</p>
    <div class="tiles">${photos
      .map(
        (id, i) => `<a href="${path}?photo=${id}" id="p${i}">
      <img src="${path}/photo/${id}?thumb=1" alt="Open photo ${i + 1}" loading="lazy" decoding="async"></a>`,
      )
      .join("")}</div>`);
}

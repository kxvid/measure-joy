"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  Images,
  KeyRound,
  Plus,
  QrCode,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { preparePhoto } from "./prepare-photo";
import styles from "./galleries.module.css";

type Gallery = {
  id: string;
  title: string;
  expiresAt: string;
  sample: boolean;
  published: boolean;
  featured: boolean;
  photos: string[];
};

type Failure = { file: File; message: string };
type Password = { id: string; value: string };
const endpoint = "/api/admin/galleries";
const maxPhotos = 500;

async function request<T>(path: string, body?: object | Blob): Promise<T> {
  const raw = body instanceof Blob;
  const response = await fetch(endpoint + path, {
    cache: "no-store",
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": raw ? "image/jpeg" : "application/json" } : {},
    body: raw ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(data?.error || "Couldn’t reach the gallery. Check your connection and sign-in.");
  }
  return data;
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Couldn’t complete the change. Please try again.";
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [result, setResult] = useState("");
  useEffect(() => {
    if (!result) return;
    const timeout = setTimeout(() => setResult(""), 3500);
    return () => clearTimeout(timeout);
  }, [result]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setResult("Copied");
    } catch {
      setResult("Select the text above to copy");
    }
  }
  return (
    <button type="button" onClick={copy} aria-live="polite">
      {result === "Copied" ? <Check size={17} /> : <Copy size={17} />} {result || label}
    </button>
  );
}

function PhotoGrid({
  album,
  disabled,
  remove,
}: {
  album: Gallery;
  disabled: boolean;
  remove: (photo: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<string>();
  const path = endpoint + "/" + album.id + "/";
  return (
    <>
      <ul className={styles.grid}>
        {album.photos.map((photo, index) => (
          <li key={photo}>
            <button
              type="button"
              aria-label={`Preview photo ${index + 1}`}
              onClick={() => {
                setPreview(photo);
                dialog.current?.showModal();
              }}
            >
              <Image unoptimized src={path + photo} alt="" width={320} height={320} />
            </button>
            <button
              type="button"
              disabled={disabled}
              aria-label={`Remove photo ${index + 1}`}
              onClick={() => remove(photo)}
            >
              <Trash2 size={17} />
            </button>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        className={styles.preview}
        aria-label="Photo preview"
        onClose={() => setPreview(undefined)}
      >
        {preview && (
          <Image unoptimized src={path + preview} alt="Selected event photo" width={800} height={800} />
        )}
        <button type="button" onClick={() => dialog.current?.close()}>
          <X size={18} /> Close preview
        </button>
      </dialog>
    </>
  );
}

export function GalleryManager() {
  const [galleries, setGalleries] = useState<Gallery[]>([]);
  const [selected, setSelected] = useState("");
  const [title, setTitle] = useState("");
  const [secret, setSecret] = useState<Password>();
  const [busy, setBusy] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [failures, setFailures] = useState<Failure[]>([]);
  const [now, setNow] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const album = galleries.find((g) => g.id === selected);
  const expired = !!album && Date.parse(album.expiresAt) <= now;
  const featured = galleries.find(
    (g) => g.featured && g.photos.length > 0 && Date.parse(g.expiresAt) > now,
  );
  const password = secret && secret.id === selected ? secret.value : "";
  const guestUrl = "https://www.measurejoy.org/gallery/" + selected;

  useEffect(() => {
    let mounted = true;
    const refreshClock = () => setNow(Date.now());
    const timer = setInterval(refreshClock, 30_000);
    request<{ galleries: Gallery[] }>("")
      .then(({ galleries: list }) => {
        if (!mounted) return;
        refreshClock();
        setGalleries(list);
        setSelected((list.find((g) => g.featured) ?? list[0])?.id ?? "");
        setLoaded(true);
      })
      .catch((e) => {
        if (mounted) setError(errorText(e));
      })
      .finally(() => {
        if (mounted) setBusy(false);
      });
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, []);

  function select(id: string) {
    if (busy || id === selected) return;
    if (password && !window.confirm("Saved the password? It won’t be shown again after you switch."))
      return;
    setSecret(undefined);
    setSelected(id);
    setFailures([]);
    setMessage("");
    setError("");
  }

  async function change(action: "create" | "reset" | "publish" | "clear" | "remove" | "keepSample" | "endSample", photoId?: string) {
    if (busy || !loaded) return;
    if (action !== "create" && (!album || expired)) return;
    if (action === "reset" && !window.confirm("Replace the password? Guests will need the new one."))
      return;
    if (
      action === "remove" &&
      !window.confirm(
        album?.published
          ? "Permanently remove this photo from the live gallery? Guests will lose access to this photo."
          : "Permanently remove this photo from the draft?",
      )
    )
      return;
    if (
      action === "clear" &&
      !window.confirm(
        "Return the QR code to Instagram? The gallery will still work at its own link until it expires.",
      )
    )
      return;
    if (
      action === "publish" &&
      !window.confirm(
        `Show “${album?.title}” on the event QR page?${featured ? " This replaces the current QR destination." : ""} Guests will need this gallery’s password.`,
      )
    )
      return;

    if (action === "keepSample" && !window.confirm("I confirm every photo is cleared for ongoing sample sharing, including with venue partners. Keep the existing guest link and password for 180 more days?"))
      return;
    if (action === "endSample" && !window.confirm("End access now and schedule all hosted sample photos for permanent deletion? This cannot be undone."))
      return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (action === "create") {
        const result = await request<{ id: string; password: string }>("", {
          action,
          title: title.trim(),
        });
        setSecret({ id: result.id, value: result.password });
        setSelected(result.id);
        setTitle("");
        try {
          const list = await request<{ galleries: Gallery[] }>("");
          setGalleries(list.galleries);
        } catch {
          setError("Gallery created. Save the password below, then refresh to load your photos.");
        }
      } else if (action === "reset") {
        const result = await request<{ password: string }>("", { action, id: selected });
        setSecret({ id: selected, value: result.password });
        setMessage("The password has changed. Share the new one with guests.");
      } else if (action === "keepSample" || action === "endSample") {
        await request("", { action, id: selected, consentConfirmed: action === "keepSample" });
        const list = await request<{ galleries: Gallery[] }>("");
        setGalleries(list.galleries);
        if (action === "endSample") {
          setSelected("");
          setSecret(undefined);
        }
        setMessage(action === "keepSample" ? "Sample retained with the same link and password. Check its updated expiry." : "Sample access ended.");
      } else {
        await request("", { action, id: selected, photoId });
        setGalleries((list) =>
          list.map((g) => {
            if (action === "publish")
              return { ...g, published: g.published || g.id === selected, featured: g.id === selected };
            if (g.id !== selected) return g;
            if (action === "clear") return { ...g, featured: false };
            return { ...g, photos: g.photos.filter((p) => p !== photoId) };
          }),
        );
        setMessage(
          action === "publish"
            ? "The gallery is live on the event QR page."
            : action === "clear"
              ? "The QR page now points to Instagram."
              : "Photo removed.",
        );
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function upload(files: File[], remainingFailures: Failure[] = []) {
    if (!album || album.sample || !files.length || busy || expired) return;
    const remaining = maxPhotos - album.photos.length;
    if (files.length > remaining) {
      setError(`Select up to ${remaining} more photos. Each gallery holds up to ${maxPhotos}.`);
      return;
    }
    if (
      album.published &&
      !window.confirm("These photos will be visible to guests as soon as they upload. Continue?")
    )
      return;
    setBusy(true);
    setMessage("");
    setError("");
    setFailures([]);
    const failed: Failure[] = [...remainingFailures];
    setProgress({ done: 0, total: files.length });
    // Run serially to limit memory and bandwidth on phones.
    for (const [index, file] of files.entries()) {
      try {
        const jpeg = await preparePhoto(file);
        const { photoId } = await request<{ photoId: string }>("/" + album.id, jpeg);
        setGalleries((list) =>
          list.map((g) => (g.id === album.id ? { ...g, photos: [...g.photos, photoId] } : g)),
        );
      } catch (e) {
        failed.push({ file, message: errorText(e) });
      }
      setProgress({ done: index + 1, total: files.length });
    }
    setFailures(failed);
    setMessage(
      `${files.length - (failed.length - remainingFailures.length)} of ${files.length} uploaded.`,
    );
    setProgress(undefined);
    setBusy(false);
  }

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <h1>
          Event <em>galleries</em>
        </h1>
        <a href="/event" target="_blank" rel="noreferrer">
          View QR page <ArrowUpRight size={17} />
        </a>
      </header>
      {loaded && (
        <>
          <div className={styles.qr}>
            <QrCode size={22} />
            <div>
              <strong>On the QR page</strong>
              <p>{featured?.title || "Gallery lands tomorrow · Instagram"}</p>
            </div>
          </div>
          {galleries.length > 0 && (
            <div className={styles.picker}>
              <select
                aria-label="Choose a gallery"
                value={selected}
                disabled={busy}
                onChange={(e) => select(e.target.value)}
              >
                <option value="">New gallery</option>
                {galleries.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title} ·{" "}
                    {Date.parse(g.expiresAt) <= now
                      ? "Expired"
                      : g.id === featured?.id
                        ? "On QR"
                        : g.published
                          ? "Published"
                          : "Draft"}
                  </option>
                ))}
              </select>
              {selected && (
                <button onClick={() => select("")} disabled={busy}>
                  <Plus size={18} /> New
                </button>
              )}
            </div>
          )}
        </>
      )}
      {!loaded && busy && <p role="status">Loading galleries…</p>}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {!loaded && !busy && <button onClick={() => location.reload()}>Try again</button>}
      {loaded && !selected && (
        <form
          className={styles.panel}
          onSubmit={(e) => {
            e.preventDefault();
            void change("create");
          }}
        >
          <Images size={31} />
          <h2>New gallery</h2>
          <p>
            Upload photos privately, then publish to the QR page. Access ends and photos are scheduled for
            deletion 30 days after you create the draft. Keep your originals.
          </p>
          <label htmlFor="gallery-title">Event name</label>
          <input
            id="gallery-title"
            type="text"
            required
            maxLength={80}
            value={title}
            placeholder="Long Beach party"
            disabled={busy}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button className={styles.primary} disabled={busy || !title.trim()}>
            <Plus size={18} />
            {busy ? "Creating…" : "Create gallery"}
          </button>
        </form>
      )}
      {password && (
        <section className={styles.password}>
          <h2>
            <KeyRound size={22} /> Save this password
          </h2>
          <p>It’s shown only now. Save it before you leave and send it separately from the guest link.</p>
          <code>{password}</code>
          <div className={styles.actions}>
            <CopyButton key={password} value={password} label="Copy password" />
            <button onClick={() => setSecret(undefined)}>Hide</button>
          </div>
        </section>
      )}
      {album && (
        <section className={styles.panel}>
          <div>
            <span className={styles.status}>
              {expired
                ? "Expired"
                : album.id === featured?.id
                  ? "On QR page"
                  : album.published
                    ? "Published"
                    : "Private draft"}
            </span>
            <h2>{album.title}</h2>
            <p>
              {expired ? "Expired" : "Expires"}{" "}
              <time dateTime={album.expiresAt}>
                {new Date(album.expiresAt).toLocaleString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                  second: "2-digit",
                  timeZoneName: "short",
                })}
              </time>
            </p>
            <p>
              {album.sample ? "Consent-cleared sample · renew before expiry to retain the same link and password. New uploads are disabled." :
                "Photos are scheduled for deletion 30 days from draft creation. Updates don’t restart the clock."}
            </p>
          </div>
          {!expired && (
            <>
              {album.featured && !album.photos.length && (
                <p>
                  The QR page points to Instagram while this gallery is empty. Add a photo to show it
                  again, or clear the QR page to keep it off.
                </p>
              )}
              {album.published && (
                <div className={styles.sharing}>
                  <strong>Guest link</strong>
                  <a href={guestUrl} target="_blank" rel="noreferrer">
                    {guestUrl}
                  </a>
                  <CopyButton key={album.id} value={guestUrl} label="Copy guest link" />
                </div>
              )}
              <div className={styles.actions}>
                {album.featured ? (
                  <button disabled={busy} onClick={() => change("clear")}>
                    Clear QR page
                  </button>
                ) : (
                  <button
                    className={styles.primary}
                    disabled={busy || !album.photos.length || failures.length > 0}
                    onClick={() => change("publish")}
                  >
                    <QrCode size={18} />
                    {album.published ? "Show on QR page" : "Publish to /event"}
                  </button>
                )}
                <button disabled={busy} onClick={() => change("reset")}>
                  Reset password
                </button>
              </div>
              {album.published && album.photos.length > 0 && (
                <div className={styles.actions}>
                  <button disabled={busy} onClick={() => change("keepSample")}>
                    {album.sample ? "Renew sample for 180 days" : "Keep as long-term sample"}
                  </button>
                  {album.sample && <button disabled={busy} onClick={() => change("endSample")}>End sample access</button>}
                </div>
              )}
              {message && <p role="status">{message}</p>}
              <div className={styles.photos}>
                <h3>
                  {album.photos.length} / {maxPhotos} photos
                </h3>
                <p>
                  Keep this page open during upload. Photos are saved as JPEGs up to 3,000 px. Keep the
                  originals.
                </p>
                <input
                  ref={input}
                  type="file"
                  multiple
                  hidden
                  aria-label="Choose event photos"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
                  disabled={busy}
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    e.target.value = "";
                    void upload(files);
                  }}
                />
                <button
                  className={styles.primary}
                  disabled={busy || album.sample || album.photos.length >= maxPhotos || !!failures.length}
                  onClick={() => input.current?.click()}
                >
                  <Upload size={18} /> Add photos
                </button>
                {progress && (
                  <div role="status">
                    Uploading · {progress.done} of {progress.total} processed
                    <progress aria-label="Photos processed" value={progress.done} max={progress.total} />
                  </div>
                )}
                {failures.length > 0 && (
                  <div className={styles.error}>
                    <strong role="alert">
                      {failures.length} failed. Check the photos below before retrying.
                    </strong>
                    {failures.slice(0, 5).map(({ file, message }, i) => (
                      <div className={styles.failed} key={i}>
                        <p>
                          {file.name} · {message}
                        </p>
                        {failures.length > 1 && (
                          <button
                            onClick={() =>
                              upload(
                                [file],
                                failures.filter((_, index) => i !== index),
                              )
                            }
                          >
                            Retry this photo
                          </button>
                        )}
                      </div>
                    ))}
                    {failures.length > 5 && <p>And {failures.length - 5} more</p>}
                    <div className={styles.actions}>
                      <button disabled={busy} onClick={() => upload(failures.map((f) => f.file))}>
                        Retry failed
                      </button>
                      <button disabled={busy} onClick={() => setFailures([])}>
                        Skip failed
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <PhotoGrid
                key={album.id}
                album={album}
                disabled={busy}
                remove={(photo) => change("remove", photo)}
              />
            </>
          )}
        </section>
      )}
    </div>
  );
}

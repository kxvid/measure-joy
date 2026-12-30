import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminRequestError } from "@/lib/admin-auth";
import { newGalleryPassword } from "./gallery-security";
import { logServerError } from "./security-logging";

export type Gallery = {
  id: string;
  title: string;
  expiresAt: string;
  published: boolean;
  featured: boolean;
  photos: string[];
  passwordHash: string;
};

type RecordRow = {
  id: string;
  title: string;
  expires_at: string;
  sample_confirmed_at: string | null;
  published: boolean;
  featured: boolean;
  event_photos: { id: string; created_at: string }[];
};
const columns = "id,title,expires_at,sample_confirmed_at,published,featured,event_photos(id,created_at)";
const bucket = "event-photos";
export const validId = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value);
const now = () => new Date().toISOString();
function summary(row: RecordRow) {
  return {
    id: row.id,
    title: row.title,
    expiresAt: row.expires_at,
    sample: !!row.sample_confirmed_at,
    published: row.published,
    featured: row.featured,
    photos: row.event_photos.sort((a, b) => a.created_at.localeCompare(b.created_at)).map((p) => p.id),
  };
}

export async function listGalleries() {
  const { data, error } = await createAdminClient()
    .from("event_galleries")
    .select(columns)
    .eq("event_photos.state", "ready")
    .gt("expires_at", now())
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(summary);
}

export async function getGallery(id: string, photoId?: string): Promise<Gallery | null> {
  if (!validId(id) || (photoId !== undefined && !validId(photoId))) return null;
  let query = createAdminClient()
    .from("event_galleries")
    .select(`password_hash,${columns}`)
    .eq("id", id)
    .eq("event_photos.state", "ready")
    .gt("expires_at", now());
  if (photoId) query = query.eq("event_photos.id", photoId);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data ? { ...summary(data), passwordHash: data.password_hash } : null;
}

export async function featuredGallery() {
  try {
    const { data, error } = await createAdminClient()
      .from("event_galleries")
      .select("id,event_photos!inner(id)")
      .eq("event_photos.state", "ready")
      .eq("featured", true)
      .eq("published", true)
      .gt("expires_at", now())
      .limit(1, { referencedTable: "event_photos" })
      .abortSignal(AbortSignal.timeout(3500))
      .maybeSingle();
    if (error) throw error;
    return data?.id;
  } catch (error) {
    logServerError("[Event] Gallery lookup failed", error);
    return null;
  }
}

const missing = () => new AdminRequestError(404, "Gallery unavailable. Refresh and try again.");
export async function changeGallery(body: Record<string, unknown>) {
  const db = createAdminClient();
  const { action, id, title, photoId } = body;
  if (action === "create" || action === "reset") {
    if (action === "create" && (typeof title !== "string" || !title.trim() || title.trim().length > 80))
      throw new AdminRequestError(400, "Use a gallery name of 1 to 80 characters.");
    if (action === "reset" && !validId(id)) throw missing();
    const { password, passwordHash } = await newGalleryPassword();
    const values = { password_hash: passwordHash };
    const query =
      action === "create"
        ? db.from("event_galleries").insert({ ...values, title: String(title).trim() })
        : db.from("event_galleries").update(values).eq("id", id).gt("expires_at", now());
    const { data, error } = await query.select("id").maybeSingle();
    if (error) throw error;
    if (!data) throw missing();
    return { id: data.id, password };
  }
  if (!validId(id)) throw missing();
  if (action === "keepSample" || action === "endSample") {
    if (action === "keepSample" && body.consentConfirmed !== true)
      throw new AdminRequestError(400, "Confirm permission for every photo in the sample.");
    const { data, error } = await db.rpc("change_sample_gallery", { p_id: id, p_keep: action === "keepSample" });
    if (error) throw error;
    if (!data) throw new AdminRequestError(409, "This sample cannot be changed. Refresh, check expiry and finish any uploads.");
  } else if (action === "publish") {
    const { data, error } = await db.rpc("feature_event_gallery", { p_id: id });
    if (error) throw error;
    if (!data) throw new AdminRequestError(409, "Add photos to an unexpired gallery before publishing.");
  } else if (action === "clear") {
    const { error } = await db.from("event_galleries").update({ featured: false }).eq("id", id);
    if (error) throw error;
  } else if (action === "remove" && validId(photoId)) {
    const { data, error } = await db
      .from("event_photos")
      .update({ state: "removing" })
      .eq("gallery_id", id)
      .eq("id", photoId)
      .eq("state", "ready")
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) throw missing();
    await deleteBatch([{ gallery_id: id, id: photoId }]);
  } else {
    throw new AdminRequestError(400, "Unknown gallery action.");
  }
  return { ok: true };
}

function key(id: string, photoId: string, thumb: boolean) {
  if (!validId(id) || !validId(photoId)) throw missing();
  return id + "/" + photoId + (thumb ? "-thumb.jpg" : ".jpg");
}

export async function readGalleryPhoto(gallery: Gallery, photoId: string, thumb: boolean) {
  if (!gallery.photos.includes(photoId) || !(Date.parse(gallery.expiresAt) > Date.now())) return null;
  const { data, error } = await createAdminClient()
    .storage.from(bucket)
    .download(key(gallery.id, photoId, thumb));
  if (error) throw error;
  if (Date.parse(gallery.expiresAt) <= Date.now()) return null;
  return new Uint8Array(await data.arrayBuffer());
}

export async function saveGalleryPhoto(id: string, full: Buffer, thumb: Buffer) {
  if (!validId(id)) throw missing();
  const db = createAdminClient();
  const { data: photoId, error } = await db.rpc("reserve_event_photo", { p_id: id });
  if (error) throw error;
  if (!validId(photoId))
    throw new AdminRequestError(409, "This gallery is a retained sample, full, expired or about to expire.");
  // Write sequentially. No background writes may outlive a failed operation.
  for (const small of [false, true]) {
    const { error } = await db.storage
      .from(bucket)
      .upload(key(id, photoId, small), small ? thumb : full, {
        contentType: "image/jpeg",
        cacheControl: "0",
        upsert: false,
      });
    if (error) throw error; // pending reservation is reclaimed by cleanup
  }
  const result = await db
    .from("event_photos")
    .update({ state: "ready" })
    .eq("gallery_id", id)
    .eq("id", photoId)
    .eq("state", "pending")
    .select("id")
    .single();
  if (result.error) throw result.error;
  return { photoId };
}

type StoredPhoto = { gallery_id: string; id: string };
async function deleteBatch(rows: StoredPhoto[]) {
  const db = createAdminClient();
  const paths = rows.flatMap((row) => [
    key(row.gallery_id, row.id, false),
    key(row.gallery_id, row.id, true),
  ]);
  const { error } = await db.storage.from(bucket).remove(paths);
  if (error) throw error;
  const deleted = await db
    .from("event_photos")
    .delete()
    .in(
      "id",
      rows.map((r) => r.id),
    );
  if (deleted.error) throw deleted.error;
}

export async function cleanGalleries() {
  const db = createAdminClient();
  let removed = 0;
  for (let i = 0; i < 10; i++) {
    const { data, error } = await db.rpc("expired_event_photos");
    if (error) throw error;
    if (!data.length) break;
    await deleteBatch(data);
    removed += data.length;
    if (data.length < 100) break;
  }
  const { error } = await db.rpc("prune_event_galleries");
  if (error) throw error;
  return { removed };
}

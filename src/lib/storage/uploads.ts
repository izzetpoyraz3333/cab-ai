import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { asService, one } from "@/lib/db";
import { getServerEnv } from "@/lib/env/server";

/*
 * Image uploads (profile photos, brand logos) on local disk under DATA_DIR/uploads.
 *
 * Every upload is decoded and re-encoded with sharp: only real raster images are accepted
 * (no SVG, no "image" that is really HTML or a script), EXIF/GPS metadata is dropped, the
 * orientation is applied, the size is reduced and the output is always WebP. File names are
 * random and generated here — no user input ever reaches a path.
 *
 * Two stores, chosen by UPLOAD_STORAGE (default: "database" when DATABASE_URL is set, else "disk"):
 *   - disk     → DATA_DIR/uploads, for a single server with a persistent disk;
 *   - database → public.media_files, for hosts whose disk is wiped on restart (Render free plan).
 */

export type UploadKind = "avatars" | "logos";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_INPUT_PIXELS = 40_000_000;
const MAX_SIDE = 8_000;
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp", "gif", "avif", "heif"]);
const FILE_NAME = /^[0-9a-f]{32}\.webp$/;

export class UploadError extends Error {
  constructor(readonly code: "too_large" | "not_image" | "too_big_dimensions") {
    super(code);
  }
}

const root = () => resolve(getServerEnv().DATA_DIR, "uploads");
const pathFor = (kind: UploadKind, name: string) => {
  if (!FILE_NAME.test(name)) throw new Error("invalid upload name");
  return join(root(), kind, name);
};

function storesInDatabase() {
  const env = getServerEnv();
  return (env.UPLOAD_STORAGE ?? (env.DATABASE_URL ? "database" : "disk")) === "database";
}

/** Decode, validate and re-encode an uploaded image as WebP. */
export async function processImage(input: Buffer, kind: UploadKind): Promise<Buffer> {
  if (input.byteLength === 0 || input.byteLength > MAX_UPLOAD_BYTES) throw new UploadError("too_large");
  const sharp = (await import("sharp")).default;
  let meta: import("sharp").Metadata;
  try {
    meta = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" }).metadata();
  } catch {
    throw new UploadError("not_image");
  }
  if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) throw new UploadError("not_image");
  if (!meta.width || !meta.height || meta.width > MAX_SIDE || meta.height > MAX_SIDE) throw new UploadError("too_big_dimensions");

  try {
    const image = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error", animated: false }).rotate();
    const resized =
      kind === "avatars"
        ? image.resize(512, 512, { fit: "cover", position: "attention" })
        : image.resize(512, 512, { fit: "inside", withoutEnlargement: true });
    // sharp drops all metadata (EXIF, GPS, ICC beyond sRGB) unless asked to keep it.
    return await resized.webp({ quality: 86, effort: 4 }).toBuffer();
  } catch {
    throw new UploadError("not_image");
  }
}

export async function saveUpload(kind: UploadKind, data: Buffer): Promise<string> {
  const name = `${randomBytes(16).toString("hex")}.webp`;
  if (storesInDatabase()) {
    await asService((tx) => tx.query("insert into public.media_files (kind, name, bytes) values ($1, $2, $3)", [kind, name, data]));
    return name;
  }
  await mkdir(join(root(), kind), { recursive: true });
  await writeFile(pathFor(kind, name), data, { flag: "wx" });
  return name;
}

export async function readUpload(kind: UploadKind, name: string): Promise<Buffer | null> {
  if (!FILE_NAME.test(name)) return null;
  if (storesInDatabase()) {
    const row = await asService((tx) => one<{ bytes: Uint8Array }>(tx, "select bytes from public.media_files where kind = $1 and name = $2", [kind, name]));
    return row ? Buffer.from(row.bytes) : null;
  }
  try {
    return await readFile(pathFor(kind, name));
  } catch {
    return null;
  }
}

/** Best-effort delete (a missing file is fine). */
export async function deleteUpload(kind: UploadKind, name: string | null | undefined) {
  if (!name || !FILE_NAME.test(name)) return;
  if (storesInDatabase()) {
    await asService((tx) => tx.query("delete from public.media_files where kind = $1 and name = $2", [kind, name])).catch((error) =>
      console.error("[uploads] delete failed", error),
    );
    return;
  }
  await rm(pathFor(kind, name), { force: true }).catch((error) => console.error("[uploads] delete failed", error));
}

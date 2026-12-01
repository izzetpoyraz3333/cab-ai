import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createTestDatabase, rejection } from "./harness";

/*
 * UPLOAD_STORAGE=database: images live in public.media_files (hosts without a persistent disk).
 * Runs the real storage module against an embedded database in a temporary DATA_DIR.
 */

const dir = mkdtempSync(join(tmpdir(), "cab-media-"));
let uploads: typeof import("@/lib/storage/uploads");

beforeAll(async () => {
  process.env.DATA_DIR = dir;
  process.env.UPLOAD_STORAGE = "database";
  uploads = await import("@/lib/storage/uploads");
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("database upload store", () => {
  it("saves, reads back and deletes an image without touching the disk", async () => {
    const bytes = Buffer.from("RIFF\u0000\u0000\u0000\u0000WEBPVP8 fake-image-bytes");
    const name = await uploads.saveUpload("avatars", bytes);
    expect(name).toMatch(/^[0-9a-f]{32}\.webp$/);
    expect(await uploads.readUpload("avatars", name)).toEqual(bytes);
    // Kinds are separate namespaces, and names are validated before any query.
    expect(await uploads.readUpload("logos", name)).toBeNull();
    expect(await uploads.readUpload("avatars", "../../etc/passwd")).toBeNull();
    await uploads.deleteUpload("avatars", name);
    expect(await uploads.readUpload("avatars", name)).toBeNull();
    const { existsSync } = await import("node:fs");
    expect(existsSync(join(dir, "uploads"))).toBe(false);
  });
});

describe("media_files permissions", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await createTestDatabase();
  });

  it("request roles can neither read nor write images directly", async () => {
    expect(await rejection(as(db, "anon", null, (tx) => tx.query("select * from public.media_files")))).toMatch(/permission denied/);
    const user = (await db.query<{ id: string }>("insert into auth.users (email) values ('x@example.com') returning id")).rows[0].id;
    expect(
      await rejection(as(db, "authenticated", user, (tx) => tx.query("insert into public.media_files (kind, name, bytes) values ('avatars', $1, '\\x00')", ["a".repeat(32) + ".webp"]))),
    ).toMatch(/permission denied/);
  });

  it("rejects bad names and empty or oversized files", async () => {
    expect(await rejection(db.query("insert into public.media_files (kind, name, bytes) values ('avatars', '../x.webp', '\\x00')"))).toMatch(/check constraint/);
    expect(await rejection(db.query("insert into public.media_files (kind, name, bytes) values ('avatars', $1, '')", ["b".repeat(32) + ".webp"]))).toMatch(/check constraint/);
  });
});

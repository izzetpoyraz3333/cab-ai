import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "vyra-uploads-"));
process.env.DATA_DIR = dir;
const { MAX_UPLOAD_BYTES, deleteUpload, processImage, readUpload, saveUpload } = await import("@/lib/storage/uploads");

afterAll(() => rmSync(dir, { recursive: true, force: true }));

const photo = (w: number, h: number) =>
  sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 120, b: 60 } } })
    .jpeg()
    // A phone photo with location metadata.
    .withExif({ IFD0: { Make: "TestPhone", Model: "X" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "41/1 0/1 0/1" } })
    .toBuffer();

describe("image processing", () => {
  it("re-encodes profile photos to a 512×512 WebP and drops EXIF/GPS metadata", async () => {
    const input = await photo(1600, 1200);
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const out = await processImage(input, "avatars");
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("webp");
    expect([meta.width, meta.height]).toEqual([512, 512]);
    expect(meta.exif).toBeUndefined();
    expect(out.toString("latin1")).not.toContain("TestPhone");
  });

  it("keeps a logo's aspect ratio and transparency, without enlarging small logos", async () => {
    const wide = await sharp({ create: { width: 1200, height: 300, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const m1 = await sharp(await processImage(wide, "logos")).metadata();
    expect([m1.width, m1.height]).toEqual([512, 128]);
    expect(m1.hasAlpha).toBe(true);
    const small = await sharp({ create: { width: 100, height: 80, channels: 3, background: "#fff" } }).png().toBuffer();
    const m2 = await sharp(await processImage(small, "logos")).metadata();
    expect([m2.width, m2.height]).toEqual([100, 80]);
  });

  it.each([
    ["SVG (could carry scripts)", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>')],
    ["HTML renamed to .png", Buffer.from("<html><body><script>alert(1)</script></body></html>")],
    ["random bytes", Buffer.from(Array.from({ length: 2048 }, (_, i) => (i * 37) % 256))],
    ["an empty file", Buffer.alloc(0)],
  ])("rejects %s", async (_label, input) => {
    await expect(processImage(input, "avatars")).rejects.toMatchObject({ code: expect.stringMatching(/not_image|too_large/) });
  });

  it("rejects files over the size limit and absurd dimensions", async () => {
    await expect(processImage(Buffer.alloc(MAX_UPLOAD_BYTES + 1, 1), "avatars")).rejects.toMatchObject({ code: "too_large" });
    const tall = await sharp({ create: { width: 10, height: 9000, channels: 3, background: "#000" } }).png().toBuffer();
    await expect(processImage(tall, "avatars")).rejects.toMatchObject({ code: "too_big_dimensions" });
  });
});

describe("upload storage", () => {
  it("saves under a random name, reads it back and deletes it", async () => {
    const name = await saveUpload("avatars", Buffer.from("webp-bytes"));
    expect(name).toMatch(/^[0-9a-f]{32}\.webp$/);
    expect((await readUpload("avatars", name))?.toString()).toBe("webp-bytes");
    await deleteUpload("avatars", name);
    expect(await readUpload("avatars", name)).toBeNull();
    expect(readdirSync(join(dir, "uploads", "avatars"))).toEqual([]);
  });

  it("never touches paths outside the upload folder", async () => {
    for (const bad of ["../../.env.local", "..\\..\\x.webp", "x.webp", "0123456789abcdef0123456789abcdef.png", ""]) {
      expect(await readUpload("avatars", bad)).toBeNull();
      await expect(deleteUpload("avatars", bad)).resolves.toBeUndefined();
    }
  });
});

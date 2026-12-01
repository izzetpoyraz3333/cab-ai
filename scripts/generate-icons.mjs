// Renders the app icons in public/icons from the logo mark (run after changing the logo).
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const mark = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${32 + pad * 2} ${32 + pad * 2}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a78bfa"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs>
  <rect x="${-pad}" y="${-pad}" width="${32 + pad * 2}" height="${32 + pad * 2}" rx="${pad ? 0 : 9}" fill="url(#g)"/>
  <path d="M21.6 11.4A7.6 7.6 0 1 0 21.6 20.6" fill="none" stroke="white" stroke-width="2.8" stroke-linecap="round"/>
  <circle cx="23.2" cy="9.6" r="2" fill="#7dd3fc"/>
</svg>`;

await mkdir("public/icons", { recursive: true });
for (const size of [192, 512]) {
  await sharp(Buffer.from(mark(0))).resize(size, size).png().toFile(`public/icons/icon-${size}.png`);
}
// Maskable: the safe zone is the centre 80%, so the mark gets padding and a full-bleed background.
await sharp(Buffer.from(mark(8))).resize(512, 512).png().toFile("public/icons/maskable-512.png");
await sharp(Buffer.from(mark(4))).resize(180, 180).png().toFile("public/icons/apple-touch-icon.png");
console.log("icons written to public/icons");

// favicon.ico for the browser tab: an ICO container holding 16, 32 and 48 px PNGs.
const sizes = [16, 32, 48];
const pngs = await Promise.all(sizes.map((s) => sharp(Buffer.from(mark(0))).resize(s, s).png().toBuffer()));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const entries = pngs.map((png, i) => {
  const e = Buffer.alloc(16);
  e.writeUInt8(sizes[i], 0);
  e.writeUInt8(sizes[i], 1);
  e.writeUInt16LE(1, 4);
  e.writeUInt16LE(32, 6);
  e.writeUInt32LE(png.length, 8);
  e.writeUInt32LE(offset, 12);
  offset += png.length;
  return e;
});
const { writeFile } = await import("node:fs/promises");
await writeFile("src/app/favicon.ico", Buffer.concat([header, ...entries, ...pngs]));
console.log("favicon written to src/app/favicon.ico");

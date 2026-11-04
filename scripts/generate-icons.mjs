// Renders the app icons in public/icons from the logo mark (run after changing the logo).
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const mark = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${32 + pad * 2} ${32 + pad * 2}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a78bfa"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs>
  <rect x="${-pad}" y="${-pad}" width="${32 + pad * 2}" height="${32 + pad * 2}" rx="${pad ? 0 : 9}" fill="url(#g)"/>
  <path d="M9 10l7 13 7-13" fill="none" stroke="white" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="23" cy="10" r="2" fill="#7dd3fc"/>
</svg>`;

await mkdir("public/icons", { recursive: true });
for (const size of [192, 512]) {
  await sharp(Buffer.from(mark(0))).resize(size, size).png().toFile(`public/icons/icon-${size}.png`);
}
// Maskable: the safe zone is the centre 80%, so the mark gets padding and a full-bleed background.
await sharp(Buffer.from(mark(8))).resize(512, 512).png().toFile("public/icons/maskable-512.png");
await sharp(Buffer.from(mark(4))).resize(180, 180).png().toFile("public/icons/apple-touch-icon.png");
console.log("icons written to public/icons");

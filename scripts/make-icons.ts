// Generates the PWA icons into public/icons using only Node built-ins.
// Run: npx tsx scripts/make-icons.ts
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BG: [number, number, number] = [0x43, 0x38, 0xca]; // --color-primary (light theme)
const FG: [number, number, number] = [0xff, 0xff, 0xff];

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** Solid background with a "</>" mark; `scale` < 1 leaves padding (maskable safe zone). */
function png(size: number, scale: number): Buffer {
  const px = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i++) BG.forEach((v, j) => (px[i * 3 + j] = v));
  const box = size * scale;
  const ox = (size - box) / 2;
  const oy = (size - box) / 2;
  const u = box / 100;
  const rect = (x: number, y: number, w: number, h: number) => {
    const x0 = Math.max(0, Math.round(ox + x * u));
    const y0 = Math.max(0, Math.round(oy + y * u));
    const x1 = Math.min(size, Math.round(ox + (x + w) * u));
    const y1 = Math.min(size, Math.round(oy + (y + h) * u));
    for (let yy = y0; yy < y1; yy++)
      for (let xx = x0; xx < x1; xx++) FG.forEach((v, j) => (px[(yy * size + xx) * 3 + j] = v));
  };
  const t = 9; // stroke thickness in unit-box coordinates
  for (let i = 0; i < 6; i++) {
    const d = i < 3 ? i : 5 - i; // 0,1,2,2,1,0
    const y = 22 + i * 9.5;
    rect(2 + (2 - d) * 7, y, t, 9.6); // "<"
    rect(70 + d * 7, y, t, 9.6); // ">"
  }
  for (let i = 0; i < 9; i++) rect(56 - i * 3.4 + 0, 22 + i * 6.2, t * 0.8, 6.3); // "/"

  const stride = size * 3 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) px.copy(raw, y * stride + 1, y * size * 3, (y + 1) * size * 3);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolour RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const out = join(process.cwd(), "public", "icons");
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "icon-192.png"), png(192, 0.8));
writeFileSync(join(out, "icon-512.png"), png(512, 0.8));
writeFileSync(join(out, "icon-maskable-512.png"), png(512, 0.55));
writeFileSync(join(out, "apple-touch-icon.png"), png(180, 0.8));
console.log("icons written to", out);

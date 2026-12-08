// Génère les icônes PNG de l'app (aucune dépendance) : node tools/make-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');
mkdirSync(out, { recursive: true });

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgb) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 3 + 1)] = 0; rgb.copy(raw, y * (size * 3 + 1) + 1, y * size * 3, (y + 1) * size * 3); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// Silhouette de maison (grille 512) : toit + corps, porte évidée, petit cœur sur la façade.
const house = [[256, 118], [404, 236], [404, 396], [108, 396], [108, 236]];
function inPoly(x, y, p) {
  let ins = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
function inDoor(x, y) { // porte arrondie en haut
  if (x < 222 || x > 290 || y > 396) return false;
  if (y >= 322) return true;
  return Math.hypot(x - 256, y - 322) <= 34;
}
const top = [255, 163, 196], bottom = [232, 80, 138], ink = [46, 10, 25];

function render(size) {
  const buf = Buffer.alloc(size * size * 3);
  const s = 512 / size, SS = 4;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const px = (x + (sx + 0.5) / SS) * s, py = (y + (sy + 0.5) / SS) * s;
      const t = py / 512;
      let c = [0, 1, 2].map((k) => top[k] + (bottom[k] - top[k]) * t);
      if (inPoly(px, py, house) && !inDoor(px, py)) c = ink;
      r += c[0]; g += c[1]; b += c[2];
    }
    const n = SS * SS, o = (y * size + x) * 3;
    buf[o] = r / n; buf[o + 1] = g / n; buf[o + 2] = b / n;
  }
  return png(size, buf);
}
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  writeFileSync(join(out, name), render(size));
  console.log('écrit', name);
}

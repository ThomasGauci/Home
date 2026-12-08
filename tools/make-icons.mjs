// Génère les icônes PNG de l'app (aucune dépendance) : node tools/make-icons.mjs
// Logo Foyer : maison au trait arrondi, cœur au centre, sur dégradé rose.
// La même géométrie est reprise en SVG dans icons/logo.svg et LOGO_SVG (js/ui.js).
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

// --- Géométrie (grille 512) ---
const STROKE = 34;
const lines = [
  [[132, 256], [256, 148], [380, 256]],           // toit
  [[172, 222], [172, 392], [340, 392], [340, 222]], // murs
];
// Cœur : carré tourné de 45° + deux demi-cercles sur ses côtés hauts.
const H = { cx: 256, cy: 324, a: 60 };
const hd = H.a / Math.SQRT2, hr = H.a / 2;

function distSeg(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function onStroke(x, y) {
  for (const l of lines) for (let i = 0; i < l.length - 1; i++) if (distSeg(x, y, l[i], l[i + 1]) <= STROKE / 2) return true;
  return false;
}
function inHeart(x, y) {
  const u = x - H.cx, v = y - H.cy;
  if (Math.abs(u) + Math.abs(v) <= hd) return true; // losange
  const my = H.cy - hd / 2;
  return Math.hypot(x - (H.cx - hd / 2), y - my) <= hr || Math.hypot(x - (H.cx + hd / 2), y - my) <= hr;
}

const top = [255, 163, 196], bottom = [232, 80, 138], ink = [46, 10, 25];

function render(size) {
  const buf = Buffer.alloc(size * size * 3);
  const s = 512 / size, SS = 5;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const px = (x + (sx + 0.5) / SS) * s, py = (y + (sy + 0.5) / SS) * s;
      const t = py / 512;
      let c = [0, 1, 2].map((k) => top[k] + (bottom[k] - top[k]) * t);
      if (onStroke(px, py) || inHeart(px, py)) c = ink;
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

// SVG équivalent (cœur : coordonnées calculées)
const f = (n) => +n.toFixed(1);
const L = [H.cx - hd, H.cy], T = [H.cx, H.cy - hd], R = [H.cx + hd, H.cy], B = [H.cx, H.cy + hd];
const glyph = `<g fill="none" stroke="currentColor" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round">`
  + lines.map((l) => `<polyline points="${l.map((p) => p.join(',')).join(' ')}"/>`).join('')
  + `</g><path fill="currentColor" d="M${f(B[0])} ${f(B[1])}L${f(L[0])} ${f(L[1])}A${hr} ${hr} 0 0 1 ${f(T[0])} ${f(T[1])}A${hr} ${hr} 0 0 1 ${f(R[0])} ${f(R[1])}Z"/>`;
writeFileSync(join(out, 'logo.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffa3c4"/><stop offset="1" stop-color="#e8508a"/></linearGradient></defs><rect width="512" height="512" fill="url(#g)"/><g color="#2e0a19">${glyph}</g></svg>\n`);
console.log('écrit logo.svg');
console.log('GLYPH=' + glyph);

// Composants d'interface : icônes SVG, formatage, pastilles, feuilles (bottom sheets), toasts.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

// Jeu d'icônes cohérent : grille 24, trait 1.8, extrémités arrondies.
const P = {
  bell: '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
  mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>',
  store: '<path d="M4 9.5l1.5-5h13l1.5 5M4 9.5h16M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12v7.5h13V12"/><path d="M10 19.5v-4h4v4"/>',
  home: '<path d="M4 10.5L12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-5.5H9v5.5H5.5A1.5 1.5 0 0 1 4 19z"/>',
  cart: '<path d="M3.5 4.5h2.2l2 10.5h10.3l1.8-7.5H6.6"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
  tasks: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M8.3 12.2l2.6 2.6 4.9-5.3"/>',
  menus: '<path d="M7 3.5v6.5a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3.5M9 12v8.5"/><path d="M17 20.5V3.8c-2.3.8-3.5 3.5-3.5 6.7 0 2 1.2 3 3.5 3"/>',
  house: '<path d="M3.5 11L12 4.5l8.5 6.5"/><path d="M6 9.3v10.2h12V9.3"/><path d="M10 19.5v-4.5h4v4.5"/>',
  bulb: '<path d="M9 17.5h6M10 20.5h4"/><path d="M12 3.5a6 6 0 0 0-3.6 10.8c.6.5 1 1.3 1 2.1v1.1h5.2v-1.1c0-.8.4-1.6 1-2.1A6 6 0 0 0 12 3.5z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  more: '<circle cx="5.5" cy="12" r="1.4" class="f"/><circle cx="12" cy="12" r="1.4" class="f"/><circle cx="18.5" cy="12" r="1.4" class="f"/>',
  chevR: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
  chevL: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
  chevD: '<path d="M6 9.5l6 6 6-6"/>',
  trash: '<path d="M4.5 7h15M10 11v6M14 11v6M6.5 7l1 12.5h9l1-12.5M9.5 7V4.5h5V7"/>',
  edit: '<path d="M4.5 19.5l1-4L15 6l3 3-9.5 9.5z"/><path d="M13 8l3 3"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.8 20a7.2 7.2 0 0 1 14.4 0"/>',
  users: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3 19.5a6 6 0 0 1 12 0"/><path d="M15.5 5.6a3.3 3.3 0 0 1 0 6.2M17.5 14.2a6 6 0 0 1 3.5 5.3"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  repeat: '<path d="M4.5 11V9.5A3 3 0 0 1 7.5 6.5h11"/><path d="M15.5 3.5l3 3-3 3"/><path d="M19.5 13v1.5a3 3 0 0 1-3 3h-11"/><path d="M8.5 20.5l-3-3 3-3"/>',
  note: '<path d="M5 4.5h14v10.5l-4.5 4.5H5z"/><path d="M14.5 19.5V15H19"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
  cloudOff: '<path d="M7.5 18.5h9.5a4 4 0 0 0 .6-8A6 6 0 0 0 6.4 9.6 4.5 4.5 0 0 0 7.5 18.5z"/><path d="M4 4l16 16"/>',
  cloudUp: '<path d="M7.5 18.5h9.5a4 4 0 0 0 .6-8A6 6 0 0 0 6.4 9.6 4.5 4.5 0 0 0 7.5 18.5z"/><path d="M12 15.5v-5M9.8 12.5L12 10.3l2.2 2.2"/>',
  download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
  upload: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  share: '<path d="M12 14.5V4M8 7.5l4-4 4 4"/><path d="M7.5 11H6v8.5h12V11h-1.5"/>',
  sparkle: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  sun: '<circle cx="12" cy="12" r="3.8"/><path d="M12 2.8v2.2M12 19v2.2M2.8 12H5M19 12h2.2M5.5 5.5l1.6 1.6M16.9 16.9l1.6 1.6M5.5 18.5l1.6-1.6M16.9 7.1l1.6-1.6"/>',
  moon: '<path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z"/>',
  sunset: '<path d="M4 17.5h16M7 20.5h10"/><path d="M7 17.5a5 5 0 0 1 10 0"/><path d="M12 5v3M5.3 9.3l1.6 1.6M18.7 9.3l-1.6 1.6"/>',
  sofa: '<path d="M5 11V8.5A2.5 2.5 0 0 1 7.5 6h9A2.5 2.5 0 0 1 19 8.5V11"/><path d="M3.5 13a1.5 1.5 0 0 1 3 0v1.5h11V13a1.5 1.5 0 0 1 3 0v4.5h-17zM6 17.5v2M18 17.5v2"/>',
  bed: '<path d="M3.5 18.5v-11M3.5 14h17v4.5M20.5 14v-2.5a3 3 0 0 0-3-3H11v5.5"/><circle cx="7.3" cy="11" r="1.8"/>',
  film: '<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M10 9.3v5.4l4.5-2.7z"/>',
  utensils: '<path d="M7 3.5v6.5a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3.5M9 12v8.5M17 20.5V3.8c-2.3.8-3.5 3.5-3.5 6.7 0 2 1.2 3 3.5 3"/>',
  power: '<path d="M12 3.5v8"/><path d="M7.2 6.4a7.5 7.5 0 1 0 9.6 0"/>',
  book: '<path d="M5 5.5A2 2 0 0 1 7 3.5h12v14H7a2 2 0 0 0-2 2z"/><path d="M5 19.5a2 2 0 0 0 2 2h12v-4"/>',
  play: '<path d="M8 5.8v12.4L18 12z" class="f"/>',
  logout: '<path d="M14 4.5H6.5A1.5 1.5 0 0 0 5 6v12a1.5 1.5 0 0 0 1.5 1.5H14"/><path d="M10.5 12H20M16.5 8.5L20 12l-3.5 3.5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.7v.1"/>',
  warn: '<path d="M12 4.5l8.5 15h-17z"/><path d="M12 10.5v4M12 17.2v.1"/>',
  shield: '<path d="M12 3.5l7 3v5c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9v-5z"/><path d="M9 12l2 2 4-4"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="3"/><path d="M4.5 7.5L12 13l7.5-5.5"/>',
  grip: '<circle cx="9" cy="7" r="1.2" class="f"/><circle cx="15" cy="7" r="1.2" class="f"/><circle cx="9" cy="12" r="1.2" class="f"/><circle cx="15" cy="12" r="1.2" class="f"/><circle cx="9" cy="17" r="1.2" class="f"/><circle cx="15" cy="17" r="1.2" class="f"/>',
  up: '<path d="M6.5 14.5L12 9l5.5 5.5"/>',
  down: '<path d="M6.5 9.5L12 15l5.5-5.5"/>',
  star: '<path d="M12 4l2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.7z"/>',
  starF: '<path class="f" d="M12 4l2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.7z"/>',
  leaf: '<path d="M5 19c0-8 5-13.5 14.5-14-.3 9.5-5.5 14.5-13.5 14.5"/><path d="M5 19l7-7"/>',
  bolt: '<path d="M13 3.5L6 13.5h5.5L10.5 20.5 18 10h-5.5z"/>',
  flame: '<path d="M12 20.5a6 6 0 0 0 6-6c0-4-3.5-6-4-10-2.5 1.5-4.5 4-4.5 7-1-.5-1.5-1.5-1.5-2.5C6.8 10.5 6 12.5 6 14.5a6 6 0 0 0 6 6z"/>',
  basket: '<path d="M4 10h16l-1.6 8.3a2 2 0 0 1-2 1.7H7.6a2 2 0 0 1-2-1.7z"/><path d="M8.5 10l3-5.5M15.5 10l-3-5.5M9.5 13.5v3M14.5 13.5v3"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r="1.1" class="f"/><circle cx="4.8" cy="12" r="1.1" class="f"/><circle cx="4.8" cy="17.5" r="1.1" class="f"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.8v4h-4"/>',
  sliders: '<path d="M4 7h9M18 7h2M4 17h3M12 17h8"/><circle cx="15.5" cy="7" r="2.3"/><circle cx="9.5" cy="17" r="2.3"/>',
  reorder: '<path d="M8 4.5v15M4.5 8L8 4.5 11.5 8M16 19.5v-15M12.5 16l3.5 3.5 3.5-3.5"/>',
  heart: '<path d="M12 19.5s-7.5-4.4-7.5-10A4 4 0 0 1 12 7.3a4 4 0 0 1 7.5 2.2c0 5.6-7.5 10-7.5 10z"/>',
  // Rayons
  apple: '<path d="M12 7.5c-1.5-1.3-4-1.5-5.5.2-2 2.3-1.3 7 1 9.8 1.3 1.6 2.6 2 4.5 1.2 1.9.8 3.2.4 4.5-1.2 2.3-2.8 3-7.5 1-9.8-1.5-1.7-4-1.5-5.5-.2z"/><path d="M12 7.5c0-2 1-3.5 3-4"/>',
  milk: '<path d="M8.5 3.5h7v3l2 3.5v9.5a1.5 1.5 0 0 1-1.5 1.5H8a1.5 1.5 0 0 1-1.5-1.5V10l2-3.5z"/><path d="M6.5 12h11"/>',
  meat: '<path d="M14.5 4.5c3.5 0 6 2.5 5 6s-5 6.5-8.5 7.5c-2.3.7-3.3.3-4 1L5.5 20.5 3.5 18.5l1.5-1.5c.7-.7.3-1.7 1-4 1-3.5 5-8.5 8.5-8.5z"/><circle cx="14" cy="10" r="1.8"/>',
  jar: '<path d="M8 3.5h8v3H8z"/><path d="M7 6.5h10a1.5 1.5 0 0 1 1.5 1.5v11a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V8A1.5 1.5 0 0 1 7 6.5z"/><path d="M5.5 11h13M5.5 16h13"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>',
  bottle: '<path d="M10 3.5h4v3.2c0 .6.3 1.2.7 1.6A4 4 0 0 1 16 11.2v8a1.3 1.3 0 0 1-1.3 1.3H9.3A1.3 1.3 0 0 1 8 19.2v-8a4 4 0 0 1 1.3-2.9c.4-.4.7-1 .7-1.6z"/><path d="M8 13h8"/>',
  drop: '<path d="M12 3.8c3 3.6 6 6.8 6 10.2a6 6 0 0 1-12 0c0-3.4 3-6.6 6-10.2z"/>',
  spray: '<path d="M8 9.5h6v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1z"/><path d="M9 9.5V6.5h4v3M13 6.5h3l-1.5-2.5H9.5"/><path d="M18.5 4.5v.1M20 7v.1M18.5 9.5v.1"/>',
  baby: '<circle cx="12" cy="11.5" r="7"/><path d="M9.5 10.5v.1M14.5 10.5v.1M10 14c1.2.9 2.8.9 4 0"/><path d="M12 4.5c0 1.5 1 2.3 2.2 2"/>',
  tag: '<path d="M4 4.5h7.5l8.5 8.5-7 7-8.5-8.5z"/><circle cx="8.3" cy="8.8" r="1.3"/>',
  bread: '<path d="M5.5 11.5A3.5 3.5 0 0 1 8 5.5h8a3.5 3.5 0 0 1 2.5 6v7a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 18.5z"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  pill: '<rect x="3.5" y="8.5" width="17" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M9.5 9.5l5 5"/>',
};

export const ICONS = Object.keys(P);
export const icon = (name, cls = '') =>
  `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || P.tag}</svg>`;

export const GOOGLE_LOGO = `<svg class="ic brand" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" stroke="none" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z"/><path fill="#34A853" stroke="none" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z"/><path fill="#FBBC05" stroke="none" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2z"/><path fill="#EA4335" stroke="none" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 6 12 6z"/></svg>`;

// ---------- Couleurs des membres ----------
export const MEMBER_COLORS = [
  { id: 'apricot', hex: '#ff9f5e', name: 'Abricot' },
  { id: 'rose', hex: '#ff7a95', name: 'Rose' },
  { id: 'violet', hex: '#b28cff', name: 'Lilas' },
  { id: 'blue', hex: '#6aa8ff', name: 'Bleu' },
  { id: 'teal', hex: '#3fd0c0', name: 'Lagon' },
  { id: 'green', hex: '#7cd67a', name: 'Sauge' },
  { id: 'yellow', hex: '#f5cf4e', name: 'Soleil' },
  { id: 'red', hex: '#ff6b5e', name: 'Corail' },
  { id: 'sand', hex: '#d8b48a', name: 'Sable' },
  { id: 'slate', hex: '#9aa6bd', name: 'Ardoise' },
];
export const colorHex = (id) => (MEMBER_COLORS.find((c) => c.id === id) || MEMBER_COLORS[9]).hex;

/** Pastille d'un membre : initiale sur sa couleur. Réutilisée partout. */
export function pill(member, size = '') {
  if (!member) return `<span class="pill anyone ${size}" title="N'importe qui">${icon('users')}</span>`;
  const initial = (member.name || '?').trim().charAt(0).toUpperCase();
  return `<span class="pill ${size}" style="--c:${colorHex(member.color)}" title="${esc(member.name)}">${esc(initial)}</span>`;
}

// ---------- Formatage ----------
const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
export const fmtNum = (n) => (n == null || n === '' ? '' : nf.format(n));
export function parseNum(v) {
  const s = String(v ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}
export const fmtQty = (qty, unit) => [qty != null ? fmtNum(qty) : '', unit || ''].filter(Boolean).join(' ');

const dtf = (o) => new Intl.DateTimeFormat('fr-FR', o);
export const fmtDate = (d, o = { weekday: 'short', day: 'numeric', month: 'short' }) => dtf(o).format(d instanceof Date ? d : parseDay(d));
export const fmtTime = (d) => dtf({ hour: '2-digit', minute: '2-digit' }).format(d);

// Dates « jour » : chaînes AAAA-MM-JJ en heure locale (pas de surprise de fuseau).
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function parseDay(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export function addDays(s, n) { const d = parseDay(s); d.setDate(d.getDate() + n); return dayKey(d); }
export const today = () => dayKey();
export function weekStart(s = today()) { const d = parseDay(s); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return dayKey(d); }
export const diffDays = (a, b) => Math.round((parseDay(a) - parseDay(b)) / 86400000);

export function relDay(s) {
  const n = diffDays(s, today());
  if (n === 0) return "Aujourd'hui";
  if (n === 1) return 'Demain';
  if (n === -1) return 'Hier';
  if (n < 0 && n > -7) return `Il y a ${-n} jours`;
  if (n > 1 && n < 7) return fmtDate(s, { weekday: 'long' });
  return fmtDate(s);
}

export function timeAgo(date) {
  if (!date) return "à l'instant";
  const s = Math.max(0, (Date.now() - date.getTime()) / 1000);
  if (s < 50) return "à l'instant";
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
  if (s < 172800) return 'hier';
  return fmtDate(date, { day: 'numeric', month: 'short' });
}

export { normalize, keyOf } from './parse.js';
export const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const haptic = () => { try { navigator.vibrate?.(8); } catch { /* iOS : pas de vibration web */ } };

// ---------- Feuilles ----------
const stack = [];

export function openSheet({ title = '', body = '', footer = '', actions = {}, onMount, onClose, cls = '' }) {
  const host = document.getElementById('sheets');
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap ' + cls;
  wrap.innerHTML = `
    <div class="sheet-backdrop" data-sa="__close"></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="grabber" aria-hidden="true"></div>
      ${title ? `<div class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn" data-sa="__close" aria-label="Fermer">${icon('x')}</button></div>` : ''}
      <div class="sheet-body">${body}</div>
      <div class="sheet-foot" ${footer ? '' : 'hidden'}>${footer}</div>
    </div>`;
  host.append(wrap);
  document.documentElement.classList.add('sheet-open');
  const sheet = wrap.querySelector('.sheet');
  const api = {
    el: sheet, wrap,
    close() {
      if (!wrap.isConnected) return;
      wrap.classList.remove('open');
      const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1);
      if (!stack.length) document.documentElement.classList.remove('sheet-open');
      setTimeout(() => wrap.remove(), reducedMotion() ? 0 : 320);
      onClose?.();
    },
    setBody(html) { sheet.querySelector('.sheet-body').innerHTML = html; },
    setFooter(html) { const f = sheet.querySelector('.sheet-foot'); f.innerHTML = html; f.hidden = !html; },
    $: (sel) => sheet.querySelector(sel),
    $$: (sel) => [...sheet.querySelectorAll(sel)],
  };
  wrap.addEventListener('click', (e) => {
    const t = e.target.closest('[data-sa]');
    if (!t || !wrap.contains(t)) return;
    const a = t.dataset.sa;
    if (a === '__close') return api.close();
    actions[a]?.(t, api, e);
  });
  // Glisser vers le bas pour fermer (sur la poignée ou l'en-tête)
  let y0 = null, dy = 0;
  const start = (e) => { if (e.target.closest('.grabber, .sheet-head')) { y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = 'none'; } };
  const move = (e) => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); sheet.style.transform = `translateY(${dy}px)`; };
  const end = () => { if (y0 == null) return; sheet.style.transition = ''; sheet.style.transform = ''; if (dy > 110) api.close(); y0 = null; };
  sheet.addEventListener('touchstart', start, { passive: true });
  sheet.addEventListener('touchmove', move, { passive: true });
  sheet.addEventListener('touchend', end);
  stack.push(api);
  void wrap.offsetWidth; // force la mise en page pour que la transition d'ouverture se joue
  wrap.classList.add('open');
  onMount?.(api);
  return api;
}

export const closeAllSheets = () => [...stack].forEach((s) => s.close());
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close(); });

/** Remplace prompt() : une feuille avec un champ texte. Résout la valeur saisie (nettoyée) ou null. */
export function promptSheet({ title, label = '', value = '', ok = 'Enregistrer', maxlength = 60 }) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (s) => { const v = s.$('input').value.trim(); if (!v) return; done = true; resolve(v); s.close(); };
    const s = openSheet({
      title,
      body: `<form class="stack" data-prompt><label class="field">${label ? `<span>${esc(label)}</span>` : ''}<input class="input" value="${esc(value)}" maxlength="${maxlength}" required></label></form>`,
      footer: `<div class="row2"><button class="btn" data-sa="__close">Annuler</button><button class="btn primary" data-sa="ok">${esc(ok)}</button></div>`,
      actions: { ok: (_, api) => finish(api) },
      onMount: (api) => {
        api.$('form').addEventListener('submit', (e) => { e.preventDefault(); finish(api); });
        const i = api.$('input'); i.focus(); i.select();
      },
      onClose: () => { if (!done) resolve(null); },
    });
  });
}

export function confirmSheet({ title, message, ok = 'Confirmer', danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    const s = openSheet({
      title,
      body: `<p class="muted">${esc(message)}</p>`,
      footer: `<div class="row2"><button class="btn" data-sa="__close">Annuler</button><button class="btn ${danger ? 'danger-fill' : 'primary'}" data-sa="ok">${esc(ok)}</button></div>`,
      actions: { ok: () => { done = true; resolve(true); s.close(); } },
      onClose: () => { if (!done) resolve(false); },
    });
  });
}

// ---------- Toasts ----------
export function toast(msg, { action, onAction, ms = 3200, kind = '' } = {}) {
  const host = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button class="toast-btn">${esc(action)}</button>` : ''}`;
  host.append(el);
  void el.offsetWidth;
  el.classList.add('in');
  const kill = () => { el.classList.remove('in'); setTimeout(() => el.remove(), 260); };
  const t = setTimeout(kill, action ? Math.max(ms, 5000) : ms);
  el.querySelector('.toast-btn')?.addEventListener('click', () => { clearTimeout(t); kill(); onAction?.(); });
  return kill;
}

/** Message d'erreur lisible pour l'utilisateur. */
export function errMsg(e) {
  const c = e?.code || '';
  if (c.includes('permission-denied')) return "Accès refusé : vous ne faites peut-être plus partie de ce foyer.";
  if (c.includes('unavailable') || c.includes('network')) return 'Connexion impossible pour le moment.';
  if (c.includes('popup-closed') || c.includes('cancelled-popup')) return 'Connexion annulée.';
  if (c.includes('invalid-email')) return 'Adresse e-mail invalide.';
  if (c.includes('invalid-action-code') || c.includes('expired-action-code')) return 'Ce lien de connexion a expiré ou a déjà servi. Demandez-en un nouveau.';
  if (c.includes('unauthorized-domain')) return "Ce domaine n'est pas autorisé dans Firebase (voir le guide).";
  if (c === 'server-disabled') return 'Cette fonction demande les fonctions serveur (voir le guide, étape 11).';
  if (c.includes('failed-precondition')) return "Action impossible hors connexion : réessayez une fois en ligne.";
  return e?.message || 'Une erreur est survenue.';
}

// Logo Foyer (même géométrie que icons/logo.svg, généré par tools/make-icons.mjs)
export const LOGO_SVG = `<svg class="logo" viewBox="106 120 300 300" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"><polyline points="132,256 256,148 380,256"/><polyline points="172,222 172,392 340,392 340,222"/></g><path fill="currentColor" d="M256 366.4L213.6 324A30 30 0 0 1 256 281.6A30 30 0 0 1 298.4 324Z"/></svg>`;

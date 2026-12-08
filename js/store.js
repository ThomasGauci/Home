// État de l'application et abonnements temps réel Firestore pour le foyer courant.
// Un document par article, tâche, recette et repas : pas de conflit d'écriture entre téléphones.
import {
  collection, doc, onSnapshot, query, where, orderBy, limit, Timestamp, waitForPendingWrites, getDocFromServer,
} from '../vendor/firebase/firebase-firestore.js';
import { db } from './firebase.js';
import { addDays, weekStart, today } from './ui.js';

export const S = {
  user: null,
  uid: null,
  userDoc: null,          // users/{uid}
  hid: null,              // foyer courant
  household: null,
  me: null,               // ma fiche membre
  members: [],
  aisles: [],
  lists: [],
  items: [],
  history: [],
  catalog: [],
  tasks: [],              // tâches ouvertes
  doneTasks: [],          // terminées depuis 2 semaines (récapitulatif)
  recipes: [],
  meals: new Map(),       // id "AAAA-MM-JJ_lunch|dinner" → repas
  mealsRange: null,
  activity: [],
  shortcuts: [],
  presence: [],           // « Au magasin » : qui fait les courses
  loaded: new Set(),      // collections reçues au moins une fois
  fresh: new Set(),       // ids modifiés à distance, à mettre en évidence au prochain rendu
  online: navigator.onLine,
  pending: false,         // écritures locales pas encore confirmées par le serveur
  fromCache: true,        // dernières données lues depuis le cache local
  accessLost: false,
};

// ---------- Événements ----------
const subs = new Set();
export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
let emitQueued = null;
const pendingKinds = new Set();
export function emit(kind) {
  pendingKinds.add(kind);
  if (emitQueued) return;
  // Micro-tâche plutôt que requestAnimationFrame / setTimeout : ni suspendue ni ralentie quand la page est masquée.
  emitQueued = true;
  queueMicrotask(() => {
    const kinds = new Set(pendingKinds); pendingKinds.clear(); emitQueued = null;
    subs.forEach((fn) => { try { fn(kinds); } catch (e) { console.error(e); } });
  });
}

// ---------- Conversion ----------
function conv(v) {
  if (v instanceof Timestamp) return v.toDate();
  if (Array.isArray(v)) return v.map(conv);
  if (v && typeof v === 'object' && v.constructor === Object) {
    const o = {}; for (const k in v) o[k] = conv(v[k]); return o;
  }
  return v;
}
export const fromSnap = (d) => ({ id: d.id, ...conv(d.data({ serverTimestamps: 'estimate' })), _pending: d.metadata.hasPendingWrites });

// ---------- Suivi de la synchronisation ----------
const meta = new Map(); // nom de l'écoute → { pending, cache }
function updateSync() {
  let pending = false, cache = false;
  for (const m of meta.values()) { pending ||= m.pending; cache ||= m.cache; }
  const changed = pending !== S.pending || cache !== S.fromCache;
  S.pending = pending; S.fromCache = cache;
  if (changed) emit('sync');
  if (pending && S.online) {
    // On n'annonce « à jour » que lorsque le serveur a réellement confirmé les écritures.
    waitForPendingWrites(db).then(() => emit('sync')).catch(() => {});
  }
}
addEventListener('online', () => { S.online = true; emit('sync'); });
addEventListener('offline', () => { S.online = false; emit('sync'); });

// ---------- Abonnements ----------
const unsubs = new Map();
let errorHandler = () => {};
export const onListenError = (fn) => { errorHandler = fn; };

function listen(name, ref, apply) {
  unsubs.get(name)?.();
  let first = true;
  const un = onSnapshot(ref, { includeMetadataChanges: true }, (snap) => {
    meta.set(name, { pending: snap.metadata.hasPendingWrites, cache: snap.metadata.fromCache });
    const changes = snap.docChanges ? snap.docChanges({ includeMetadataChanges: false }) : null;
    if (first || !changes || changes.length) {
      if (!first && changes) {
        for (const c of changes) {
          if (c.type !== 'removed' && !c.doc.metadata.hasPendingWrites && c.doc.get('by') !== S.uid) S.fresh.add(c.doc.id);
        }
      }
      apply(snap);
      S.loaded.add(name);
      emit(name);
    }
    first = false;
    updateSync();
  }, (err) => {
    console.warn('Écoute', name, err.code);
    meta.delete(name);
    errorHandler(name, err);
  });
  unsubs.set(name, un);
}

export function stopAll() {
  for (const un of unsubs.values()) un();
  unsubs.clear(); meta.clear();
  Object.assign(S, {
    hid: null, household: null, me: null, members: [], aisles: [], lists: [], items: [], history: [], catalog: [],
    tasks: [], doneTasks: [], recipes: [], meals: new Map(), mealsRange: null, activity: [], shortcuts: [], presence: [],
    accessLost: false,
  });
  S.loaded.clear(); S.fresh.clear();
}

const H = (hid, ...p) => collection(db, 'households', hid, ...p);

export function listenUser(uid, cb) {
  listen('user', doc(db, 'users', uid), (snap) => { S.userDoc = snap.exists() ? snap.data() : null; cb(S.userDoc); });
}

/** Ouvre toutes les écoutes du foyer. `onMembership(false)` si l'utilisateur n'en fait plus partie. */
export function openHousehold(hid, onMembership) {
  for (const [k, un] of unsubs) if (k !== 'user') { un(); unsubs.delete(k); meta.delete(k); }
  S.hid = hid;
  // On vérifie d'abord l'adhésion : les autres écoutes échoueraient sinon.
  listen('me', doc(db, 'households', hid, 'members', S.uid), (snap) => {
    S.me = snap.exists() ? fromSnap(snap) : null;
    if (!snap.exists() && !snap.metadata.fromCache) onMembership(false);
  });
  listen('household', doc(db, 'households', hid), (snap) => { S.household = snap.exists() ? fromSnap(snap) : null; });
  listen('members', H(hid, 'members'), (s) => { S.members = s.docs.map(fromSnap).sort((a, b) => (a.joinedAt?.getTime?.() || 0) - (b.joinedAt?.getTime?.() || 0)); });
  listen('aisles', query(H(hid, 'aisles'), orderBy('order')), (s) => { S.aisles = s.docs.map(fromSnap); });
  listen('lists', query(H(hid, 'lists'), orderBy('order')), (s) => { S.lists = s.docs.map(fromSnap); });
  listen('items', H(hid, 'items'), (s) => { S.items = s.docs.map(fromSnap); });
  listen('history', query(H(hid, 'history'), orderBy('count', 'desc'), limit(300)), (s) => { S.history = s.docs.map(fromSnap); });
  listen('catalog', doc(db, 'households', hid, 'meta', 'catalog'), (snap) => { S.catalog = snap.exists() ? snap.data().items || [] : []; });
  listen('tasks', query(H(hid, 'tasks'), where('status', '==', 'open')), (s) => { S.tasks = s.docs.map(fromSnap); });
  const since = Timestamp.fromDate(new Date(Date.now() - 14 * 86400000));
  listen('doneTasks', query(H(hid, 'tasks'), where('doneAt', '>=', since)), (s) => { S.doneTasks = s.docs.map(fromSnap).filter((t) => t.status === 'done'); });
  listen('recipes', H(hid, 'recipes'), (s) => { S.recipes = s.docs.map(fromSnap).sort((a, b) => a.name.localeCompare(b.name, 'fr')); });
  listen('activity', query(H(hid, 'activity'), orderBy('at', 'desc'), limit(25)), (s) => { S.activity = s.docs.map(fromSnap); });
  listen('shortcuts', query(H(hid, 'shortcuts'), orderBy('order')), (s) => { S.shortcuts = s.docs.map(fromSnap); });
  listen('presence', H(hid, 'presence'), (s) => { S.presence = s.docs.map(fromSnap); });
  watchMeals(weekStart(today()));
}

/** Repas d'une fenêtre autour de la semaine affichée (navigation semaine par semaine). */
export function watchMeals(ws) {
  const from = addDays(ws, -7), to = addDays(ws, 13);
  if (S.mealsRange && S.mealsRange.from <= ws && addDays(ws, 6) <= S.mealsRange.to && S.mealsRange.hid === S.hid) return;
  S.mealsRange = { from, to, hid: S.hid };
  listen('meals', query(H(S.hid, 'meals'), where('date', '>=', from), where('date', '<=', to)), (s) => {
    S.meals = new Map(s.docs.map((d) => [d.id, fromSnap(d)]));
  });
}

/**
 * Un refus d'accès peut être transitoire (écoute ouverte avant que le serveur ait reçu l'adhésion
 * qu'on vient d'écrire). On vérifie donc auprès du serveur, après l'envoi des écritures en attente.
 * Renvoie true (membre), false (plus membre) ou null (impossible de vérifier : hors ligne).
 */
export async function membershipOnServer(hid) {
  if (!navigator.onLine) return null;
  try {
    await Promise.race([waitForPendingWrites(db), new Promise((r) => setTimeout(r, 8000))]);
    const snap = await getDocFromServer(doc(db, 'households', hid, 'members', S.uid));
    return snap.exists();
  } catch (e) {
    if (e.code === 'permission-denied') return false;
    return null;
  }
}

// ---------- Sélecteurs ----------
export const member = (id) => S.members.find((m) => m.id === id) || null;
export const firstName = (id) => member(id)?.name || "Quelqu'un";
export const defaultList = () => S.lists.find((l) => l.isDefault) || S.lists[0] || null;
export const isAdmin = () => S.me?.role === 'admin';
/** Personnes « au magasin » (moins de 3 h), soi-même compris si `withMe`. */
export const STORE_TTL = 3 * 3600 * 1000;
export const shoppers = (withMe = false) => S.presence
  .filter((p) => (withMe || p.id !== S.uid) && p.since && Date.now() - p.since.getTime() < STORE_TTL && member(p.id));
export const myPresence = () => S.presence.find((p) => p.id === S.uid && p.since && Date.now() - p.since.getTime() < STORE_TTL) || null;
export const aisle = (id) => S.aisles.find((a) => a.id === id) || null;

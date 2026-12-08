// Écritures Firestore. Chaque écriture porte `by` (auteur) et `updatedAt` (horodatage serveur).
// Hors connexion, les écritures sont mises en file par le cache persistant et envoyées au retour du réseau.
// Les transactions (qui exigent le réseau) sont utilisées en ligne là où deux personnes peuvent agir en même temps.
import {
  doc, collection, setDoc, updateDoc, deleteDoc, getDoc, getDocs, getDocsFromServer, getDocsFromCache,
  writeBatch, runTransaction, serverTimestamp, increment, arrayUnion, Timestamp, deleteField, query, where,
} from '../vendor/firebase/firebase-firestore.js';
import { db } from './firebase.js';
import { S, defaultList, firstName } from './store.js';
import { keyOf, normalize, today, addDays, fmtQty } from './ui.js';
import { nextDue, firstDue } from './recurrence.js';
import { STARTER_AISLES, OTHER_AISLE } from './seed.js';
import { SCHEMA_VERSION } from './migrations.js';
import { guessAisleFrom, splitEntries } from './parse.js';

const hdoc = (...p) => doc(db, 'households', S.hid, ...p);
const hcol = (...p) => collection(db, 'households', S.hid, ...p);
const newId = (col) => doc(hcol(col)).id;
const stamp = () => ({ by: S.uid, updatedAt: serverTimestamp() });
const online = () => navigator.onLine;
const clip = (s, n) => String(s ?? '').trim().slice(0, n);

function logActivity(batch, type, text) {
  batch.set(doc(hcol('activity')), { type, text: clip(text, 200), by: S.uid, at: serverTimestamp() });
}

// ============================================================================
// Foyer, membres, invitations
// ============================================================================
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans 0/O ni 1/I
export function randomCode(len = 20) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return [...bytes].map((b) => ALPHABET[b % 32]).join('');
}
export const formatCode = (c) => c.replace(/(.{4})(?=.)/g, '$1-');
export const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export async function createHousehold({ name, memberName, color }) {
  const uid = S.uid;
  const hid = doc(collection(db, 'households')).id;
  const b = writeBatch(db);
  b.set(doc(db, 'households', hid), {
    name: clip(name, 60), createdBy: uid, createdAt: serverTimestamp(), schemaVersion: SCHEMA_VERSION,
    activeInvite: null, by: uid, updatedAt: serverTimestamp(),
  });
  b.set(doc(db, 'households', hid, 'members', uid), {
    name: clip(memberName, 30), color, role: 'admin', joinedAt: serverTimestamp(), by: uid, updatedAt: serverTimestamp(),
  });
  const listId = doc(collection(db, 'households', hid, 'lists')).id;
  b.set(doc(db, 'households', hid, 'lists', listId), { name: 'Courses', isDefault: true, order: 0, by: uid, updatedAt: serverTimestamp() });
  b.set(doc(db, 'households', hid, 'aisles', OTHER_AISLE.id), { name: OTHER_AISLE.name, icon: OTHER_AISLE.icon, order: 999, by: uid, updatedAt: serverTimestamp() });
  b.set(doc(collection(db, 'households', hid, 'activity')), { type: 'household', text: `${clip(memberName, 30)} a créé le foyer`, by: uid, at: serverTimestamp() });
  await b.commit();
  // On ne pointe le profil vers le foyer qu'une fois l'adhésion confirmée par le serveur :
  // les écoutes du foyer ne s'ouvrent donc jamais avant d'y être autorisées.
  await setDoc(doc(db, 'users', uid), { households: arrayUnion(hid), current: hid, updatedAt: serverTimestamp() }, { merge: true });
  return hid;
}

/** Applique les contenus de départ choisis par la famille. */
export async function applyStarter({ aisles = [], catalog = [], tasks = [], recipes = [], shortcuts = [] }) {
  const ops = [];
  aisles.forEach((a, i) => ops.push((b) => b.set(hdoc('aisles', a.id), { name: clip(a.name, 40), icon: a.icon || 'tag', order: i, ...stamp() })));
  if (catalog.length) ops.push((b) => b.set(hdoc('meta', 'catalog'), { items: catalog.slice(0, 600).map((c) => ({ n: clip(c.n, 80), a: c.a })), ...stamp() }));
  const t0 = today();
  tasks.forEach((t) => {
    const id = newId('tasks');
    ops.push((b) => b.set(hdoc('tasks', id), {
      title: clip(t.title, 120), assignee: null, due: firstDue(t.recurrence, t0), note: '', recurrence: t.recurrence || null,
      status: 'open', doneBy: null, doneAt: null, seriesId: id, nextId: null, createdBy: S.uid, ...stamp(),
    }));
  });
  recipes.forEach((r) => ops.push((b) => b.set(hdoc('recipes', newId('recipes')), recipeData({ ...r, source: 'suggestion' }))));
  shortcuts.forEach((s, i) => ops.push((b) => b.set(hdoc('shortcuts', newId('shortcuts')), shortcutData({ ...s, order: i }))));
  await commitChunks(ops);
}

async function commitChunks(ops, size = 400) {
  for (let i = 0; i < ops.length; i += size) {
    const b = writeBatch(db);
    ops.slice(i, i + size).forEach((op) => op(b));
    await b.commit();
  }
}

export async function lookupInvite(code) {
  const snap = await getDoc(doc(db, 'invites', cleanCode(code)));
  if (!snap.exists()) return { ok: false, reason: 'unknown' };
  const d = snap.data();
  const created = d.createdAt?.toDate?.() || new Date(0);
  if (Date.now() - created.getTime() > 48 * 3600 * 1000) return { ok: false, reason: 'expired' };
  return { ok: true, code: snap.id, householdId: d.householdId, householdName: d.householdName, expiresAt: new Date(created.getTime() + 48 * 3600 * 1000) };
}

export async function joinHousehold(invite, { memberName, color }) {
  const uid = S.uid;
  // Adhésion déjà enregistrée (rejoindre interrompu avant la fin, app fermée…) : on reprend à l'étape suivante.
  const already = await getDoc(doc(db, 'households', invite.householdId, 'members', uid)).then((d) => d.exists()).catch(() => false);
  if (!already) {
    const b = writeBatch(db);
    b.set(doc(db, 'households', invite.householdId, 'members', uid), {
      name: clip(memberName, 30), color, role: 'member', joinedAt: serverTimestamp(), invite: invite.code, by: uid, updatedAt: serverTimestamp(),
    });
    b.set(doc(collection(db, 'households', invite.householdId, 'activity')), { type: 'member', text: `${clip(memberName, 30)} a rejoint le foyer`, by: uid, at: serverTimestamp() });
    await b.commit();
  }
  await setDoc(doc(db, 'users', uid), { households: arrayUnion(invite.householdId), current: invite.householdId, updatedAt: serverTimestamp() }, { merge: true });
}

/** Nouveau code d'invitation (valable 48 h) ; remplace le précédent. */
export async function createInvite() {
  const code = randomCode(20);
  const b = writeBatch(db);
  b.set(doc(db, 'invites', code), { householdId: S.hid, householdName: S.household?.name || 'Foyer', createdBy: S.uid, createdAt: serverTimestamp() });
  const old = S.household?.activeInvite?.code;
  if (old) b.delete(doc(db, 'invites', old));
  b.update(hdoc(), { activeInvite: { code, createdAt: serverTimestamp() }, ...stamp() });
  await b.commit();
  return code;
}
export async function revokeInvite() {
  const old = S.household?.activeInvite?.code;
  const b = writeBatch(db);
  if (old) b.delete(doc(db, 'invites', old));
  b.update(hdoc(), { activeInvite: null, ...stamp() });
  await b.commit();
}

export const updateMe = (data) => updateDoc(hdoc('members', S.uid), { name: clip(data.name, 30), color: data.color, ...stamp() });
export const renameHousehold = (name) => updateDoc(hdoc(), { name: clip(name, 60), ...stamp() });

export async function removeMember(m) {
  const b = writeBatch(db);
  b.delete(hdoc('members', m.id));
  logActivity(b, 'member', `${m.name} a quitté le foyer`);
  await b.commit();
}
export const setRole = (m, role) => updateDoc(hdoc('members', m.id), { role, ...stamp() });

export async function leaveHousehold() {
  const hid = S.hid;
  await deleteDoc(doc(db, 'households', hid, 'members', S.uid));
  const hs = (S.userDoc?.households || []).filter((h) => h !== hid);
  await setDoc(doc(db, 'users', S.uid), { households: hs, current: hs[0] || null, updatedAt: serverTimestamp() });
}
export async function forgetHousehold(hid) {
  const hs = (S.userDoc?.households || []).filter((h) => h !== hid);
  await setDoc(doc(db, 'users', S.uid), { households: hs, current: hs[0] || null, updatedAt: serverTimestamp() });
}
export const switchHousehold = (hid) => setDoc(doc(db, 'users', S.uid), { current: hid, updatedAt: serverTimestamp() }, { merge: true });

// ============================================================================
// Courses
// ============================================================================
/** Devine le rayon d'un article : historique du foyer, puis catalogue, puis mots-clés. */
export const guessAisle = (name) => guessAisleFrom(name, {
  history: S.history, catalog: S.catalog, aisleIds: new Set(S.aisles.map((a) => a.id)), otherId: OTHER_AISLE.id,
});

/** Ajoute un article ; s'il est déjà dans la liste, on cumule les quantités. */
export async function addItem({ name, qty = null, unit = '', note = '', aisleId, listId, sources = [] }, { log = true } = {}) {
  name = clip(name, 80); if (!name) return null;
  listId ||= defaultList()?.id;
  const key = keyOf(name);
  aisleId ||= guessAisle(name);
  const b = writeBatch(db);
  const existing = S.items.find((i) => i.listId === listId && i.key === key && i.status === 'todo');
  let id;
  if (existing) {
    id = existing.id;
    const patch = { ...stamp() };
    if (qty != null && (existing.unit || '') === (unit || '') && existing.qty != null) patch.qty = Math.round((existing.qty + qty) * 100) / 100;
    else if (qty != null && existing.qty == null) { patch.qty = qty; patch.unit = clip(unit, 16); }
    if (note) patch.note = clip([existing.note, note].filter(Boolean).join(' · '), 200);
    if (sources.length) patch.sources = mergeSources(existing.sources, sources);
    b.update(hdoc('items', id), patch);
  } else {
    id = newId('items');
    b.set(hdoc('items', id), {
      listId, name, key, aisleId, qty: qty ?? null, unit: clip(unit, 16), note: clip(note, 200),
      addedBy: S.uid, addedAt: serverTimestamp(), status: 'todo', checkedBy: null, checkedAt: null,
      sources: sources.slice(0, 20), ...stamp(),
    });
  }
  b.set(hdoc('history', key), { name, aisleId, count: increment(1), lastAt: serverTimestamp(), ...stamp() }, { merge: true });
  if (log) logActivity(b, 'item', `${firstName(S.uid)} a ajouté ${name.toLowerCase()}`);
  await commitNoWait(b);
  return id;
}

function mergeSources(a = [], b = []) {
  const m = new Map([...a, ...b].map((s) => [s.id, s]));
  return [...m.values()].slice(0, 20);
}

/**
 * Hors connexion, commit() ne se résout qu'au retour du réseau : on n'attend donc pas la confirmation
 * pour rendre la main à l'interface (l'indicateur de synchronisation affiche « en attente d'envoi »).
 */
function commitNoWait(b) {
  const p = b.commit();
  if (!online()) { p.catch((e) => console.warn('Écriture refusée', e)); return Promise.resolve(); }
  return p;
}
const fire = (p) => (online() ? p : (p.catch((e) => console.warn('Écriture refusée', e)), Promise.resolve()));

export const updateItem = (id, data) => fire(updateDoc(hdoc('items', id), {
  ...('name' in data ? { name: clip(data.name, 80), key: keyOf(data.name) } : {}),
  ...('qty' in data ? { qty: data.qty } : {}),
  ...('unit' in data ? { unit: clip(data.unit, 16) } : {}),
  ...('note' in data ? { note: clip(data.note, 200) } : {}),
  ...('aisleId' in data ? { aisleId: data.aisleId } : {}),
  ...('listId' in data ? { listId: data.listId } : {}),
  ...stamp(),
}));
export const deleteItem = (id) => fire(deleteDoc(hdoc('items', id)));

/** Cocher / décocher. En ligne : transaction (deux personnes au magasin cochent le même article). */
export async function setItemStatus(item, status) {
  const ref = hdoc('items', item.id);
  const patch = status === 'cart'
    ? { status: 'cart', checkedBy: S.uid, checkedAt: serverTimestamp(), ...stamp() }
    : { status: 'todo', checkedBy: null, checkedAt: null, ...stamp() };
  if (!online()) return fire(updateDoc(ref, patch));
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return 'gone';
    if (snap.data().status === status) return 'same';
    tx.update(ref, patch);
    return 'ok';
  });
}

/** « Vider le panier » : termine les courses de la liste. */
export async function clearCart(listId) {
  const inCart = S.items.filter((i) => i.listId === listId && i.status === 'cart');
  if (!inCart.length) return 0;
  const ops = inCart.map((i) => (b) => b.delete(hdoc('items', i.id)));
  ops.push((b) => logActivity(b, 'shop', `${firstName(S.uid)} a terminé les courses (${inCart.length} article${inCart.length > 1 ? 's' : ''})`));
  if (!online()) { commitChunks(ops).catch(() => {}); return inCart.length; }
  await commitChunks(ops);
  return inCart.length;
}

/**
 * Ajout en texte libre (dictée Siri, lien « ?add= ») : « du lait, des œufs et 2 kg de pommes ».
 * Renvoie les noms ajoutés.
 */
export async function addFromText(text, listId) {
  const entries = splitEntries(text);
  if (!entries.length) return [];
  for (const e of entries) await addItem({ name: e.name, qty: e.qty, unit: e.unit, note: e.note, listId }, { log: false });
  const b = writeBatch(db);
  const names = entries.map((e) => e.name.toLowerCase());
  logActivity(b, 'item', `${firstName(S.uid)} a ajouté ${names.length > 3 ? `${names.slice(0, 3).join(', ')}…` : names.join(', ')}`);
  await commitNoWait(b);
  return entries.map((e) => e.name);
}

// ---------- « Au magasin » ----------
export const startShopping = (listId) => fire(setDoc(hdoc('presence', S.uid), { listId, since: serverTimestamp(), ...stamp() }));
export const stopShopping = () => fire(deleteDoc(hdoc('presence', S.uid)));

export function suggestions(text, listId) {
  const n = normalize(text);
  if (!n) return [];
  const inList = new Set(S.items.filter((i) => i.listId === listId && i.status === 'todo').map((i) => i.key));
  const seen = new Set(); const out = [];
  const push = (name, aisleId, from) => {
    const k = keyOf(name); if (seen.has(k) || inList.has(k)) return;
    seen.add(k); out.push({ name, aisleId, from });
  };
  const match = (s) => { const x = normalize(s); return x.startsWith(n) || x.includes(' ' + n); };
  S.history.filter((h) => match(h.name)).forEach((h) => push(h.name, h.aisleId, 'history'));
  S.catalog.filter((c) => match(c.n)).forEach((c) => push(c.n, c.a, 'catalog'));
  return out.slice(0, 6);
}

/** Articles fréquents (historique) absents de la liste. */
export function frequentItems(listId, n = 8) {
  const inList = new Set(S.items.filter((i) => i.listId === listId).map((i) => i.key));
  return S.history.filter((h) => h.count >= 2 && !inList.has(h.id)).slice(0, n);
}

export async function saveAisles(aisles) {
  const b = writeBatch(db);
  aisles.forEach((a, i) => b.set(hdoc('aisles', a.id), { name: clip(a.name, 40), icon: a.icon || 'tag', order: a.id === OTHER_AISLE.id ? 999 : i, ...stamp() }));
  await commitNoWait(b);
}
export const addAisle = (name) => {
  const id = keyOf(name).replace(/ /g, '-').slice(0, 40) || newId('aisles');
  return fire(setDoc(hdoc('aisles', id), { name: clip(name, 40), icon: 'tag', order: S.aisles.length - 1, ...stamp() }));
};
export const restoreStarterAisles = () => saveAisles([...STARTER_AISLES, OTHER_AISLE]);

export async function addList(name) {
  const id = newId('lists');
  await fire(setDoc(hdoc('lists', id), { name: clip(name, 40), isDefault: false, order: S.lists.length, ...stamp() }));
  return id;
}
export const renameList = (id, name) => fire(updateDoc(hdoc('lists', id), { name: clip(name, 40), ...stamp() }));
export async function deleteList(id) {
  const ops = S.items.filter((i) => i.listId === id).map((i) => (b) => b.delete(hdoc('items', i.id)));
  ops.push((b) => b.delete(hdoc('lists', id)));
  await commitChunks(ops);
}
export async function setDefaultList(id) {
  const b = writeBatch(db);
  S.lists.forEach((l) => b.update(hdoc('lists', l.id), { isDefault: l.id === id, ...stamp() }));
  await commitNoWait(b);
}

// ============================================================================
// Tâches
// ============================================================================
function taskData(t) {
  return {
    title: clip(t.title, 120), assignee: t.assignee || null, due: t.due || today(), note: clip(t.note, 500),
    recurrence: t.recurrence || null, ...stamp(),
  };
}
export async function addTask(t) {
  const id = newId('tasks');
  const b = writeBatch(db);
  b.set(hdoc('tasks', id), { ...taskData(t), status: 'open', doneBy: null, doneAt: null, seriesId: id, nextId: null, createdBy: S.uid });
  logActivity(b, 'task', `${firstName(S.uid)} a ajouté la tâche « ${clip(t.title, 80)} »`);
  await commitNoWait(b);
  return id;
}
export const updateTask = (id, t) => fire(updateDoc(hdoc('tasks', id), taskData(t)));
export const deleteTask = (id) => fire(deleteDoc(hdoc('tasks', id)));

/**
 * Terminer une tâche. Si elle est récurrente, la suivante est créée avec un identifiant déterministe
 * (série + date) : même si deux personnes la terminent en même temps, il n'existe qu'une suivante.
 */
export async function completeTask(task) {
  const ref = hdoc('tasks', task.id);
  const t0 = today();
  const due = task.recurrence ? nextDue(task.recurrence, task.due, t0) : null;
  const nextId = due ? `${task.seriesId || task.id}_${due}` : null;
  const write = (w) => {
    w.update(ref, { status: 'done', doneBy: S.uid, doneAt: serverTimestamp(), nextId, ...stamp() });
    if (nextId) {
      w.set(hdoc('tasks', nextId), {
        title: task.title, assignee: task.assignee || null, due, note: task.note || '', recurrence: task.recurrence,
        status: 'open', doneBy: null, doneAt: null, seriesId: task.seriesId || task.id, nextId: null, createdBy: task.createdBy || S.uid, ...stamp(),
      });
    }
  };
  if (!online()) {
    const b = writeBatch(db); write(b); logActivity(b, 'done', `${firstName(S.uid)} a terminé : ${task.title}`);
    return commitNoWait(b).then(() => ({ ok: true, nextDue: due }));
  }
  const res = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return { ok: false, reason: 'gone' };
    const cur = snap.data();
    if (cur.status === 'done') return { ok: false, reason: 'already', by: cur.doneBy };
    write(tx);
    tx.set(doc(hcol('activity')), { type: 'done', text: `${firstName(S.uid)} a terminé : ${clip(task.title, 120)}`, by: S.uid, at: serverTimestamp() });
    return { ok: true, nextDue: due };
  });
  return res;
}

export async function reopenTask(task) {
  const b = writeBatch(db);
  b.update(hdoc('tasks', task.id), { status: 'open', doneBy: null, doneAt: null, nextId: null, ...stamp() });
  // On retire l'occurrence suivante si personne ne l'a encore terminée.
  const next = task.nextId && S.tasks.find((t) => t.id === task.nextId && t.status === 'open');
  if (next) b.delete(hdoc('tasks', next.id));
  await commitNoWait(b);
}

// ============================================================================
// Recettes et menus
// ============================================================================
function recipeData(r) {
  return {
    name: clip(r.name, 80), servings: Math.max(1, Math.min(50, r.servings | 0 || 4)),
    prepTime: r.prepTime ? Math.min(1440, r.prepTime | 0) : null,
    tags: (r.tags || []).map((t) => clip(t, 24)).filter(Boolean).slice(0, 10),
    ingredients: (r.ingredients || []).filter((i) => clip(i.name, 80)).slice(0, 60).map((i) => ({
      name: clip(i.name, 80), qty: i.qty ?? null, unit: clip(i.unit, 16), aisleId: i.aisleId || guessAisle(i.name),
    })),
    steps: (r.steps || []).map((s) => clip(s, 500)).filter(Boolean).slice(0, 40),
    lastPlanned: r.lastPlanned || null,
    source: r.source || 'famille',
    url: /^https?:\/\//.test(r.url || '') ? clip(r.url, 500) : null,
    ...stamp(),
  };
}
export async function saveRecipe(r) {
  const id = r.id || newId('recipes');
  await fire(setDoc(hdoc('recipes', id), recipeData(r)));
  return id;
}
export const deleteRecipe = (id) => fire(deleteDoc(hdoc('recipes', id)));

export const mealId = (date, slot) => `${date}_${slot}`;
export async function setMeal(date, slot, { recipe = null, title = '', servings = null }) {
  const b = writeBatch(db);
  b.set(hdoc('meals', mealId(date, slot)), {
    date, slot, recipeId: recipe?.id || null, title: clip(recipe?.name || title, 80),
    servings: servings || recipe?.servings || null, ...stamp(),
  });
  if (recipe && (!recipe.lastPlanned || recipe.lastPlanned < date)) b.update(hdoc('recipes', recipe.id), { lastPlanned: date, ...stamp() });
  await commitNoWait(b);
}
export const clearMeal = (date, slot) => fire(deleteDoc(hdoc('meals', mealId(date, slot))));

/** Glisser un repas sur un autre créneau : déplacement, ou échange si le créneau est occupé. */
export async function moveMeal(from, to) {
  if (from === to) return;
  const a = S.meals.get(from), c = S.meals.get(to);
  if (!a) return;
  const [d2, s2] = to.split('_'), [d1, s1] = from.split('_');
  const b = writeBatch(db);
  const strip = ({ id, _pending, updatedAt, by, ...rest }) => rest;
  b.set(hdoc('meals', to), { ...strip(a), date: d2, slot: s2, ...stamp() });
  if (c) b.set(hdoc('meals', from), { ...strip(c), date: d1, slot: s1, ...stamp() });
  else b.delete(hdoc('meals', from));
  await commitNoWait(b);
}

/**
 * Ingrédients de la semaine : regroupe les ingrédients identiques (même nom et même unité),
 * ajuste les quantités aux portions prévues, retient les recettes d'origine.
 */
export function weekIngredients(ws) {
  const groups = new Map();
  for (let i = 0; i < 7; i++) {
    const date = addDays(ws, i);
    for (const slot of ['lunch', 'dinner']) {
      const m = S.meals.get(mealId(date, slot));
      const r = m?.recipeId && S.recipes.find((x) => x.id === m.recipeId);
      if (!r) continue;
      const factor = (m.servings || r.servings) / (r.servings || 1);
      for (const ing of r.ingredients || []) {
        const k = `${keyOf(ing.name)}|${normalize(ing.unit)}`;
        const g = groups.get(k) || { name: ing.name, unit: ing.unit || '', aisleId: ing.aisleId, qty: null, sources: [] };
        if (ing.qty != null) g.qty = Math.round(((g.qty || 0) + ing.qty * factor) * 100) / 100;
        if (!g.sources.some((s) => s.id === r.id)) g.sources.push({ id: r.id, name: r.name });
        groups.set(k, g);
      }
    }
  }
  // Les ingrédients comptés à la pièce s'achètent entiers : pas de « 0,5 carotte ».
  for (const g of groups.values()) if (g.qty != null && !g.unit) g.qty = Math.ceil(g.qty - 0.01);
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

export async function sendIngredients(list, listId) {
  for (const g of list) {
    // Pas d'await en série inutile : chaque ajout est un petit lot indépendant.
    addItem({ name: g.name, qty: g.qty, unit: g.unit, aisleId: g.aisleId, listId, sources: g.sources }, { log: false });
  }
  const b = writeBatch(db);
  logActivity(b, 'item', `${firstName(S.uid)} a ajouté les ingrédients de la semaine (${list.length})`);
  await commitNoWait(b);
}
export const describeIngredient = (g) => [fmtQty(g.qty, g.unit), g.name].filter(Boolean).join(' ');

/** Idées : recettes pas cuisinées depuis longtemps (ou jamais). */
export function ideas(n = 6) {
  const t0 = today();
  return [...S.recipes]
    .map((r) => ({ r, age: r.lastPlanned ? (Date.parse(t0) - Date.parse(r.lastPlanned)) / 86400000 : 9999 }))
    .filter((x) => x.age > 10)
    .sort((a, b) => b.age - a.age || a.r.name.localeCompare(b.r.name))
    .slice(0, n);
}

// ============================================================================
// Raccourcis lumières
// ============================================================================
function shortcutData(s) {
  return {
    name: clip(s.name, 40), shortcut: clip(s.shortcut || s.name, 80), icon: s.icon || 'bulb', color: s.color || 'apricot',
    favorite: !!s.favorite, order: s.order ?? S.shortcuts.length, provider: s.provider || 'shortcuts', target: clip(s.target, 120), ...stamp(),
  };
}
export async function saveShortcut(s) {
  const id = s.id || newId('shortcuts');
  await fire(setDoc(hdoc('shortcuts', id), shortcutData(s)));
  return id;
}
export const deleteShortcut = (id) => fire(deleteDoc(hdoc('shortcuts', id)));
export function logShortcut(s) {
  const b = writeBatch(db);
  logActivity(b, 'light', `${firstName(S.uid)} a lancé « ${s.name} »`);
  commitNoWait(b).catch(() => {});
}

// ============================================================================
// Export / import
// ============================================================================
export const COLLECTIONS = ['members', 'aisles', 'lists', 'items', 'history', 'meta', 'tasks', 'recipes', 'meals', 'shortcuts', 'activity'];

function ser(v) {
  if (v instanceof Timestamp) return { __ts: v.toMillis() };
  if (Array.isArray(v)) return v.map(ser);
  if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = ser(v[k]); return o; }
  return v;
}
function deser(v) {
  if (v && typeof v === 'object' && '__ts' in v) return Timestamp.fromMillis(v.__ts);
  if (Array.isArray(v)) return v.map(deser);
  if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = deser(v[k]); return o; }
  return v;
}

/** Export complet. `verified` indique si les données viennent du serveur (sinon : copie locale). */
export async function exportData() {
  let verified = true;
  const get = async (ref) => {
    if (online()) {
      try { return await getDocsFromServer(ref); } catch { verified = false; return getDocsFromCache(ref); }
    }
    verified = false; return getDocsFromCache(ref);
  };
  const out = { app: 'foyer', format: 1, schemaVersion: S.household?.schemaVersion || SCHEMA_VERSION, exportedAt: new Date().toISOString(), householdId: S.hid, household: null, collections: {} };
  const hh = await getDoc(hdoc());
  out.household = ser(hh.data() || {});
  for (const c of COLLECTIONS) {
    const snap = await get(hcol(c));
    out.collections[c] = snap.docs.map((d) => ({ id: d.id, data: ser(d.data()) }));
  }
  out.verified = verified;
  return out;
}

/** Restauration : remplace les données du foyer par celles du fichier (les membres actuels sont conservés). */
export async function importData(json, { migrate } = {}) {
  if (json?.app !== 'foyer' || !json.collections) throw new Error("Ce fichier n'est pas une sauvegarde Foyer.");
  if (!navigator.onLine) throw Object.assign(new Error('La restauration demande une connexion.'), { code: 'failed-precondition' });
  if (migrate) json = migrate(json);
  const ops = [];
  for (const c of COLLECTIONS) {
    if (c === 'members' || c === 'activity') continue;
    const incoming = json.collections[c] || [];
    const ids = new Set(incoming.map((d) => d.id));
    const current = await getDocs(hcol(c));
    current.docs.filter((d) => !ids.has(d.id)).forEach((d) => ops.push((b) => b.delete(d.ref)));
    incoming.forEach(({ id, data }) => {
      const d = deser(data);
      delete d._pending;
      ops.push((b) => b.set(hdoc(c, id), { ...d, ...stamp() }));
    });
  }
  ops.push((b) => logActivity(b, 'restore', `${firstName(S.uid)} a restauré une sauvegarde`));
  await commitChunks(ops);
  return ops.length - 1;
}

// ============================================================================
// Siri : jetons personnels pour ajouter aux courses sans ouvrir l'app
// ============================================================================
async function sha256hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
/** Crée un jeton (affiché une seule fois) ; seule son empreinte est enregistrée. */
export async function createSiriToken(label) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const hash = await sha256hex(token);
  await setDoc(doc(db, 'apiTokens', hash), { uid: S.uid, hid: S.hid, label: clip(label, 40) || 'iPhone', createdAt: serverTimestamp() });
  return token;
}
export async function mySiriTokens() {
  const snap = await getDocs(query(collection(db, 'apiTokens'), where('uid', '==', S.uid)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((t) => t.hid === S.hid);
}
export const revokeSiriToken = (id) => deleteDoc(doc(db, 'apiTokens', id));

// ============================================================================
// Notifications : abonnements par appareil et préférences par personne
// ============================================================================
export const pushId = async (endpoint) => (await sha256hex(endpoint)).slice(0, 40);
export async function savePushSubscription(sub) {
  const j = sub.toJSON();
  await setDoc(doc(db, 'users', S.uid, 'push', await pushId(j.endpoint)), {
    endpoint: j.endpoint, keys: { p256dh: j.keys.p256dh, auth: j.keys.auth }, ua: clip(navigator.userAgent, 200), createdAt: serverTimestamp(),
  });
}
export async function deletePushSubscription(endpoint) {
  await deleteDoc(doc(db, 'users', S.uid, 'push', await pushId(endpoint)));
}
export const setNotifyPrefs = (notify) => setDoc(doc(db, 'users', S.uid), { notify, updatedAt: serverTimestamp() }, { merge: true });

export { deleteField };

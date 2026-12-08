// Logique serveur de Foyer, indépendante de Cloud Functions (testée contre l'émulateur Firestore).
// Toutes les fonctions reçoivent `db` (Firestore Admin) et, pour l'envoi, une fonction `send(sub, payload)`.
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { splitEntries, guessAisleFrom, keyOf, recipeFromHtml } from './shared/parse.js';

export const sha256 = (s) => createHash('sha256').update(String(s)).digest('hex');
const clip = (s, n) => String(s ?? '').trim().slice(0, n);
const STORE_TTL_MS = 3 * 3600 * 1000;

/** Date du jour à Paris, AAAA-MM-JJ (les tâches sont datées en heure locale de la famille). */
export function parisDay(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

const listNames = (names, max = 3) => {
  const n = names.length;
  if (n <= max) return n > 1 ? `${names.slice(0, -1).join(', ')} et ${names[n - 1]}` : names[0] || '';
  return `${names.slice(0, max).join(', ')} et ${n - max} autre${n - max > 1 ? 's' : ''}`;
};

// ============================================================================
// Membres, préférences, envoi
// ============================================================================
export async function membersOf(db, hid) {
  const snap = await db.collection('households').doc(hid).collection('members').get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
async function prefsOf(db, uid) {
  const u = await db.collection('users').doc(uid).get();
  return { items: true, tasks: true, store: true, ...(u.data()?.notify || {}) };
}

/**
 * Envoie une notification à tous les appareils d'une personne. Les abonnements expirés (404/410) sont supprimés.
 * Renvoie le nombre d'appareils joints.
 */
export async function notifyUser(db, uid, payload, send) {
  const subs = await db.collection('users').doc(uid).collection('push').get();
  let ok = 0;
  await Promise.all(subs.docs.map(async (d) => {
    const { endpoint, keys } = d.data();
    try { await send({ endpoint, keys }, payload); ok++; } catch (e) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await d.ref.delete();
      else console.warn('Envoi refusé', e?.statusCode || e?.message);
    }
  }));
  return ok;
}

/** Destinataires : membres du foyer sauf `except`, qui n'ont pas coupé ce type de notification. */
async function recipients(db, hid, kind, except = []) {
  const members = await membersOf(db, hid);
  const out = [];
  for (const m of members) {
    if (except.includes(m.id)) continue;
    if ((await prefsOf(db, m.id))[kind] === false) continue;
    out.push(m);
  }
  return { members, out };
}

// ============================================================================
// Courses ajoutées : résumé toutes les 10 minutes
// ============================================================================
/**
 * Articles ajoutés depuis la dernière exécution, regroupés par foyer.
 * Chaque membre reçoit un résumé des ajouts des AUTRES (jamais des siens).
 */
export async function itemsDigest(db, send, now = new Date()) {
  const stateRef = db.collection('system').doc('notifyItems');
  const state = (await stateRef.get()).data();
  // Premier passage : on ne remonte pas plus de 15 minutes en arrière.
  const since = state?.lastRun?.toDate?.() || new Date(now.getTime() - 15 * 60 * 1000);
  const snap = await db.collectionGroup('items')
    .where('addedAt', '>', Timestamp.fromDate(since)).where('addedAt', '<=', Timestamp.fromDate(now)).get();
  await stateRef.set({ lastRun: Timestamp.fromDate(now) });

  const byHousehold = new Map();
  for (const d of snap.docs) {
    const it = d.data();
    if (it.status !== 'todo') continue;
    const hid = d.ref.parent.parent.id;
    if (!byHousehold.has(hid)) byHousehold.set(hid, []);
    byHousehold.get(hid).push(it);
  }
  let sent = 0;
  for (const [hid, items] of byHousehold) {
    const h = (await db.collection('households').doc(hid).get()).data();
    if (!h) continue;
    const { members, out } = await recipients(db, hid, 'items');
    const nameOf = (uid) => members.find((m) => m.id === uid)?.name || "Quelqu'un";
    for (const m of out) {
      const others = items.filter((i) => i.addedBy !== m.id);
      if (!others.length) continue;
      const adders = [...new Set(others.map((i) => i.addedBy))];
      const who = adders.length === 1 ? nameOf(adders[0]) : listNames(adders.map(nameOf), 2);
      sent += await notifyUser(db, m.id, {
        title: `Courses · ${h.name}`,
        body: `${who} ${adders.length > 1 ? 'ont' : 'a'} ajouté ${listNames(others.map((i) => i.name.toLowerCase()))}.`,
        url: './#/courses', tag: `items-${hid}`,
      }, send);
    }
  }
  return { items: snap.size, households: byHousehold.size, sent };
}

// ============================================================================
// Tâches du jour : chaque matin
// ============================================================================
export async function taskReminders(db, send, day = parisDay()) {
  const hs = await db.collection('households').get();
  let sent = 0;
  for (const h of hs.docs) {
    const tasks = (await h.ref.collection('tasks').where('status', '==', 'open').get()).docs.map((d) => d.data()).filter((t) => t.due <= day);
    if (!tasks.length) continue;
    const { out } = await recipients(db, h.id, 'tasks');
    for (const m of out) {
      const mine = tasks.filter((t) => !t.assignee || t.assignee === m.id);
      if (!mine.length) continue;
      const late = mine.filter((t) => t.due < day).length;
      const todayList = mine.filter((t) => t.due === day).map((t) => t.title).sort((a, b) => a.localeCompare(b, 'fr'));
      const body = [todayList.length ? listNames(todayList) : '', late ? `${late} en retard` : ''].filter(Boolean).join(' · ');
      sent += await notifyUser(db, m.id, {
        title: mine.length > 1 ? `${mine.length} tâches aujourd’hui` : '1 tâche aujourd’hui',
        body, url: './#/taches', tag: `tasks-${h.id}`,
      }, send);
    }
  }
  return { sent };
}

// ============================================================================
// « Au magasin » : prévenir les autres (appelé par l'app quand on démarre le mode)
// ============================================================================
export async function storeStarted(db, send, { uid, hid }) {
  const ref = db.collection('households').doc(hid).collection('presence').doc(uid);
  const p = (await ref.get()).data();
  if (!p || !p.since || Date.now() - p.since.toDate().getTime() > STORE_TTL_MS) return { sent: 0, reason: 'no-presence' };
  if (p.notifiedAt) return { sent: 0, reason: 'already' };
  await ref.update({ notifiedAt: FieldValue.serverTimestamp() });
  const { members, out } = await recipients(db, hid, 'store', [uid]);
  const me = members.find((m) => m.id === uid);
  if (!me) return { sent: 0, reason: 'not-member' };
  const list = (await db.collection('households').doc(hid).collection('lists').doc(p.listId).get()).data();
  let sent = 0;
  for (const m of out) {
    sent += await notifyUser(db, m.id, {
      title: `${me.name} est au magasin`,
      body: `Il est encore temps d’ajouter ce qui manque${list?.name ? ` à « ${list.name} »` : ''}.`,
      url: './#/courses', tag: `store-${hid}`,
    }, send);
  }
  return { sent };
}

// ============================================================================
// Siri : ajout aux courses avec un jeton personnel
// ============================================================================
export async function tokenOwner(db, token) {
  if (!token || String(token).length < 20 || String(token).length > 100) return null;
  const t = (await db.collection('apiTokens').doc(sha256(token)).get()).data();
  if (!t) return null;
  const m = await db.collection('households').doc(t.hid).collection('members').doc(t.uid).get();
  return m.exists ? { uid: t.uid, hid: t.hid, name: m.data().name } : null;
}

/** Ajoute des articles comme le fait l'app (cumul des quantités, rayon deviné, historique, fil d'activité). */
export async function addItemsServer(db, { uid, hid, name, text, via = 'Siri' }) {
  const entries = splitEntries(clip(text, 500));
  if (!entries.length) return [];
  const H = db.collection('households').doc(hid);
  const lists = (await H.collection('lists').get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  const list = lists.find((l) => l.isDefault) || lists.sort((a, b) => (a.order || 0) - (b.order || 0))[0];
  if (!list) return [];
  const aisleIds = new Set((await H.collection('aisles').get()).docs.map((d) => d.id));
  const catalog = (await H.collection('meta').doc('catalog').get()).data()?.items || [];
  const now = FieldValue.serverTimestamp();
  const b = db.batch();
  for (const e of entries) {
    const key = keyOf(e.name);
    const hist = (await H.collection('history').doc(key).get()).data();
    const aisleId = guessAisleFrom(e.name, { history: hist ? [{ id: key, aisleId: hist.aisleId }] : [], catalog, aisleIds, otherId: 'autre' });
    const existing = (await H.collection('items').where('listId', '==', list.id).where('key', '==', key).where('status', '==', 'todo').limit(1).get()).docs[0];
    if (existing) {
      const cur = existing.data();
      const patch = { by: uid, updatedAt: now };
      if (e.qty != null && (cur.unit || '') === (e.unit || '') && cur.qty != null) patch.qty = Math.round((cur.qty + e.qty) * 100) / 100;
      else if (e.qty != null && cur.qty == null) { patch.qty = e.qty; patch.unit = clip(e.unit, 16); }
      b.update(existing.ref, patch);
    } else {
      b.set(H.collection('items').doc(), {
        listId: list.id, name: clip(e.name, 80), key, aisleId, qty: e.qty ?? null, unit: clip(e.unit, 16), note: clip(e.note, 200),
        addedBy: uid, addedAt: now, status: 'todo', checkedBy: null, checkedAt: null, sources: [], by: uid, updatedAt: now,
      });
    }
    b.set(H.collection('history').doc(key), { name: clip(e.name, 80), aisleId, count: FieldValue.increment(1), lastAt: now, by: uid, updatedAt: now }, { merge: true });
  }
  const names = entries.map((e) => e.name.toLowerCase());
  b.set(H.collection('activity').doc(), { type: 'item', text: clip(`${name} a ajouté ${listNames(names)} (${via})`, 200), by: uid, at: now });
  await b.commit();
  return entries.map((e) => e.name);
}

// ============================================================================
// Import de recette depuis une page web
// ============================================================================
function privateAddress(ip) {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || v.startsWith('::ffff:');
}

/** Vérifie qu'une adresse est publique (protège le serveur contre les requêtes vers son réseau interne). */
export async function assertPublicUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw Object.assign(new Error('Adresse invalide.'), { status: 400 }); }
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) throw Object.assign(new Error('Adresse non autorisée.'), { status: 400 });
  if (u.port && !['80', '443'].includes(u.port)) throw Object.assign(new Error('Adresse non autorisée.'), { status: 400 });
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length || addrs.some((a) => privateAddress(a.address))) throw Object.assign(new Error('Adresse non autorisée.'), { status: 400 });
  return u;
}

export async function importRecipe(url, { fetchImpl = fetch, maxBytes = 3_000_000 } = {}) {
  let target = await assertPublicUrl(url);
  let res;
  for (let hop = 0; hop < 4; hop++) {
    res = await fetchImpl(target, {
      redirect: 'manual', signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; FoyerRecipeImport/1.0)', Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'fr-FR,fr;q=0.9' },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      target = await assertPublicUrl(new URL(res.headers.get('location'), target).toString());
      continue;
    }
    break;
  }
  if (!res.ok) throw Object.assign(new Error(`La page a répondu ${res.status}.`), { status: 502 });
  if (!/html/i.test(res.headers.get('content-type') || '')) throw Object.assign(new Error('Cette adresse n’est pas une page web.'), { status: 422 });
  const reader = res.body.getReader();
  const chunks = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) { await reader.cancel(); break; }
    chunks.push(value);
  }
  const html = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
  const recipe = recipeFromHtml(html);
  if (!recipe || !recipe.ingredients.length) throw Object.assign(new Error('Aucune recette trouvée sur cette page.'), { status: 422 });
  return recipe;
}

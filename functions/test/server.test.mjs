// Logique serveur contre l'émulateur Firestore : npm run test:server
// Les notifications ne partent pas vraiment : un faux « send » enregistre ce qui aurait été envoyé.
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore';
import * as core from '../core.js';

process.env.GCLOUD_PROJECT ||= 'demo-foyer';
let db;
const HID = 'h1';
before(() => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'à lancer sous l’émulateur (npm run test:server)');
  initializeApp({ projectId: process.env.GCLOUD_PROJECT });
  db = getFirestore();
});

async function wipe() {
  for (const c of ['households', 'users', 'apiTokens', 'system']) {
    await db.recursiveDelete(db.collection(c));
  }
}

let outbox;
const send = async (sub, payload) => {
  if (sub.endpoint.includes('gone')) throw Object.assign(new Error('Gone'), { statusCode: 410 });
  outbox.push({ endpoint: sub.endpoint, ...payload });
};
const H = () => db.collection('households').doc(HID);

beforeEach(async () => {
  await wipe();
  outbox = [];
  const now = Timestamp.now();
  await H().set({ name: 'Chez nous', createdBy: 'julie', createdAt: now, schemaVersion: 1 });
  await H().collection('members').doc('julie').set({ name: 'Julie', color: 'rose', role: 'admin', joinedAt: now });
  await H().collection('members').doc('paul').set({ name: 'Paul', color: 'blue', role: 'member', joinedAt: now });
  await H().collection('lists').doc('l1').set({ name: 'Courses', isDefault: true, order: 0 });
  for (const a of ['fruits', 'frais', 'epicerie', 'autre']) await H().collection('aisles').doc(a).set({ name: a, order: 0 });
  for (const u of ['julie', 'paul']) {
    await db.collection('users').doc(u).set({ households: [HID], current: HID });
    await db.collection('users').doc(u).collection('push').doc('d1').set({ endpoint: `https://push.example/${u}`, keys: { p256dh: 'k', auth: 'a' } });
  }
});

const items = async () => (await H().collection('items').get()).docs.map((d) => d.data());

test('Siri : un jeton valide ajoute les articles au bon rayon, en cumulant les quantités', async () => {
  const token = 'jeton-de-test-suffisamment-long-123456';
  await db.collection('apiTokens').doc(core.sha256(token)).set({ uid: 'paul', hid: HID, label: 'iPhone', createdAt: Timestamp.now() });
  const owner = await core.tokenOwner(db, token);
  assert.deepEqual(owner, { uid: 'paul', hid: HID, name: 'Paul' });

  const names = await core.addItemsServer(db, { ...owner, text: 'du lait, 2 kg de pommes et des pâtes' });
  assert.deepEqual(names, ['Lait', 'Pommes', 'Pâtes']);
  let it = await items();
  assert.equal(it.length, 3);
  assert.equal(it.find((i) => i.key === 'lait').aisleId, 'frais');
  assert.equal(it.find((i) => i.key === 'pomme').aisleId, 'fruits');
  assert.equal(it.find((i) => i.key === 'pate').aisleId, 'epicerie');
  assert.ok(it.every((i) => i.addedBy === 'paul' && i.listId === 'l1' && i.status === 'todo'));

  await core.addItemsServer(db, { ...owner, text: '1 kg de pommes' });
  it = await items();
  assert.equal(it.length, 3, 'pas de doublon');
  assert.equal(it.find((i) => i.key === 'pomme').qty, 3);
  const act = (await H().collection('activity').get()).docs.map((d) => d.data().text);
  assert.ok(act.some((t) => t.includes('Paul a ajouté') && t.includes('(Siri)')));
});

test('Siri : jeton inconnu, révoqué ou membre retiré → refusé', async () => {
  assert.equal(await core.tokenOwner(db, 'inconnu-mais-assez-long-pour-passer'), null);
  const token = 'jeton-de-paul-qui-va-partir-1234567';
  await db.collection('apiTokens').doc(core.sha256(token)).set({ uid: 'paul', hid: HID, label: 'iPhone', createdAt: Timestamp.now() });
  await H().collection('members').doc('paul').delete();
  assert.equal(await core.tokenOwner(db, token), null);
});

test('résumé des courses : chacun est prévenu des ajouts des autres, jamais des siens', async () => {
  const t0 = new Date(Date.now() - 60_000);
  await db.collection('system').doc('notifyItems').set({ lastRun: Timestamp.fromDate(new Date(Date.now() - 5 * 60_000)) });
  await H().collection('items').add({ listId: 'l1', name: 'Lait', key: 'lait', status: 'todo', addedBy: 'paul', addedAt: Timestamp.fromDate(t0) });
  await H().collection('items').add({ listId: 'l1', name: 'Beurre', key: 'beurre', status: 'todo', addedBy: 'paul', addedAt: Timestamp.fromDate(t0) });
  await H().collection('items').add({ listId: 'l1', name: 'Café', key: 'cafe', status: 'todo', addedBy: 'julie', addedAt: Timestamp.fromDate(t0) });
  // Ajout plus ancien que la dernière exécution : déjà signalé.
  await H().collection('items').add({ listId: 'l1', name: 'Vieux', key: 'vieux', status: 'todo', addedBy: 'paul', addedAt: Timestamp.fromDate(new Date(Date.now() - 3600_000)) });

  const r = await core.itemsDigest(db, send);
  assert.equal(r.items, 3);
  const toJulie = outbox.find((m) => m.endpoint.endsWith('/julie'));
  const toPaul = outbox.find((m) => m.endpoint.endsWith('/paul'));
  assert.match(toJulie.body, /^Paul a ajouté lait et beurre\.$/);
  assert.match(toPaul.body, /^Julie a ajouté café\.$/);
  assert.equal(toJulie.url, './#/courses');

  outbox = [];
  await core.itemsDigest(db, send);
  assert.equal(outbox.length, 0, 'rien de nouveau au passage suivant');
});

test('préférences : une personne qui coupe les notifications « courses » ne reçoit rien', async () => {
  await db.collection('users').doc('julie').set({ notify: { items: false, tasks: true, store: true } }, { merge: true });
  await H().collection('items').add({ listId: 'l1', name: 'Lait', key: 'lait', status: 'todo', addedBy: 'paul', addedAt: Timestamp.now() });
  await core.itemsDigest(db, send, new Date(Date.now() + 1000));
  assert.equal(outbox.filter((m) => m.endpoint.endsWith('/julie')).length, 0);
});

test('tâches du jour : à soi ou à « n’importe qui », avec les retards', async () => {
  const day = '2026-12-08';
  await H().collection('tasks').add({ title: 'Poubelles', status: 'open', due: day, assignee: null });
  await H().collection('tasks').add({ title: 'Lessive', status: 'open', due: day, assignee: 'paul' });
  await H().collection('tasks').add({ title: 'Plantes', status: 'open', due: '2026-12-06', assignee: 'julie' });
  await H().collection('tasks').add({ title: 'Plus tard', status: 'open', due: '2026-12-20', assignee: null });
  await H().collection('tasks').add({ title: 'Fini', status: 'done', due: day, assignee: null });
  await core.taskReminders(db, send, day);
  const j = outbox.find((m) => m.endpoint.endsWith('/julie'));
  const p = outbox.find((m) => m.endpoint.endsWith('/paul'));
  assert.equal(j.title, '2 tâches aujourd’hui');
  assert.equal(j.body, 'Poubelles · 1 en retard');
  assert.equal(p.body, 'Lessive et Poubelles');
});

test('« Au magasin » : les autres sont prévenus une seule fois', async () => {
  await H().collection('presence').doc('julie').set({ listId: 'l1', since: Timestamp.now(), by: 'julie' });
  const r = await core.storeStarted(db, send, { uid: 'julie', hid: HID });
  assert.equal(r.sent, 1);
  assert.equal(outbox[0].title, 'Julie est au magasin');
  assert.match(outbox[0].body, /« Courses »/);
  assert.ok(outbox[0].endpoint.endsWith('/paul'));
  const again = await core.storeStarted(db, send, { uid: 'julie', hid: HID });
  assert.equal(again.reason, 'already');
  assert.equal((await core.storeStarted(db, send, { uid: 'paul', hid: HID })).reason, 'no-presence');
});

test('abonnement expiré (410) : supprimé automatiquement', async () => {
  await db.collection('users').doc('paul').collection('push').doc('old').set({ endpoint: 'https://push.example/gone', keys: { p256dh: 'k', auth: 'a' } });
  const n = await core.notifyUser(db, 'paul', { title: 't', body: 'b' }, send);
  assert.equal(n, 1);
  assert.equal((await db.collection('users').doc('paul').collection('push').doc('old').get()).exists, false);
});

test('import de recette : adresses internes refusées', async () => {
  for (const u of ['http://localhost/x', 'http://127.0.0.1/', 'http://169.254.169.254/latest', 'http://10.0.0.5/', 'ftp://example.com/', 'http://[::1]/', 'https://example.com:8443/']) {
    await assert.rejects(core.assertPublicUrl(u), /non autorisée|invalide/, u);
  }
});

test('import de recette : lecture d’une page (réseau simulé)', async () => {
  const page = '<script type="application/ld+json">{"@type":"Recipe","name":"Soupe","recipeYield":"2","recipeIngredient":["2 poireaux","1 L d\'eau"],"recipeInstructions":"Couper. Cuire."}</script>';
  const fetchImpl = async () => new Response(page, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
  const r = await core.importRecipe('https://93.184.215.14/soupe', { fetchImpl });
  assert.equal(r.name, 'Soupe');
  assert.equal(r.servings, 2);
  assert.deepEqual(r.ingredients, ['2 poireaux', "1 L d'eau"]);
  const empty = async () => new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } });
  await assert.rejects(core.importRecipe('https://93.184.215.14/rien', { fetchImpl: empty }), /Aucune recette/);
});

void FieldValue;

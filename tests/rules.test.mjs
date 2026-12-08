// Tests des règles Firestore sur l'émulateur : npm run test:rules
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, writeBatch, serverTimestamp, Timestamp, query, where,
} from 'firebase/firestore';

let env;
const HID = 'foyer1';
const CODE = 'ABCDEFGHJKLMNPQRSTUV';

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-foyer-rules',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8181 },
  });
});
after(() => env?.cleanup());

const as = (uid) => env.authenticatedContext(uid).firestore();
const stamp = (uid) => ({ by: uid, updatedAt: serverTimestamp() });

// Foyer de référence : alice (admin) et bob (membre).
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const now = Timestamp.now();
    await setDoc(doc(db, 'households', HID), { name: 'Maison', createdBy: 'alice', createdAt: now, schemaVersion: 1, activeInvite: null, by: 'alice', updatedAt: now });
    await setDoc(doc(db, 'households', HID, 'members', 'alice'), { name: 'Alice', color: 'rose', role: 'admin', joinedAt: now, by: 'alice', updatedAt: now });
    await setDoc(doc(db, 'households', HID, 'members', 'bob'), { name: 'Bob', color: 'blue', role: 'member', joinedAt: now, by: 'bob', updatedAt: now });
    await setDoc(doc(db, 'households', HID, 'items', 'lait'), item('alice'));
    await setDoc(doc(db, 'households', HID, 'tasks', 't1'), task('alice'));
  });
});

function item(uid, extra = {}) {
  return { listId: 'l1', name: 'Lait', key: 'lait', aisleId: 'frais', qty: 2, unit: 'L', note: '', addedBy: uid, addedAt: Timestamp.now(), status: 'todo', checkedBy: null, checkedAt: null, sources: [], by: uid, updatedAt: Timestamp.now(), ...extra };
}
function task(uid) {
  return { title: 'Poubelles', assignee: null, due: '2026-12-08', note: '', recurrence: { type: 'weekly', days: [1, 4] }, status: 'open', doneBy: null, doneAt: null, seriesId: 't1', nextId: null, createdBy: uid, by: uid, updatedAt: Timestamp.now() };
}

// ---------------------------------------------------------------------------
// Compte extérieur : tout doit échouer
// ---------------------------------------------------------------------------
test('un utilisateur hors du foyer ne peut pas lire le foyer, ses membres ni ses articles', async () => {
  const eve = as('eve');
  await assertFails(getDoc(doc(eve, 'households', HID)));
  await assertFails(getDocs(collection(eve, 'households', HID, 'members')));
  await assertFails(getDoc(doc(eve, 'households', HID, 'items', 'lait')));
  await assertFails(getDocs(collection(eve, 'households', HID, 'items')));
  await assertFails(getDocs(collection(eve, 'households', HID, 'tasks')));
});

test('un utilisateur hors du foyer ne peut ni écrire ni supprimer', async () => {
  const eve = as('eve');
  await assertFails(setDoc(doc(eve, 'households', HID, 'items', 'x'), { ...item('eve'), ...stamp('eve') }));
  await assertFails(updateDoc(doc(eve, 'households', HID, 'items', 'lait'), { status: 'cart', ...stamp('eve') }));
  await assertFails(deleteDoc(doc(eve, 'households', HID, 'items', 'lait')));
  await assertFails(updateDoc(doc(eve, 'households', HID), { name: 'Piraté', ...stamp('eve') }));
  await assertFails(setDoc(doc(eve, 'households', HID, 'activity', 'a'), { type: 'x', text: 'coucou', by: 'eve', at: serverTimestamp() }));
});

test("un utilisateur hors du foyer ne peut pas s'ajouter comme membre sans invitation", async () => {
  const eve = as('eve');
  await assertFails(setDoc(doc(eve, 'households', HID, 'members', 'eve'), { name: 'Eve', color: 'red', role: 'member', joinedAt: serverTimestamp(), ...stamp('eve') }));
  await assertFails(setDoc(doc(eve, 'households', HID, 'members', 'eve'), { name: 'Eve', color: 'red', role: 'admin', joinedAt: serverTimestamp(), ...stamp('eve') }));
});

test('un utilisateur hors du foyer ne peut pas se faire passer pour le fondateur', async () => {
  const eve = as('eve');
  const b = writeBatch(eve);
  b.set(doc(eve, 'households', HID, 'members', 'eve'), { name: 'Eve', color: 'red', role: 'admin', joinedAt: serverTimestamp(), ...stamp('eve') });
  await assertFails(b.commit());
});

test('un utilisateur non connecté ne peut rien lire', async () => {
  const anon = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(anon, 'households', HID)));
  await assertFails(getDoc(doc(anon, 'invites', CODE)));
  await assertFails(getDoc(doc(anon, 'users', 'alice')));
});

test('personne ne peut lister les invitations ni lire le profil d’un autre', async () => {
  await assertFails(getDocs(collection(as('eve'), 'invites')));
  await assertFails(getDocs(query(collection(as('alice'), 'invites'), where('householdId', '==', HID))));
  await assertFails(getDoc(doc(as('eve'), 'users', 'alice')));
});

// ---------------------------------------------------------------------------
// Membres
// ---------------------------------------------------------------------------
test('un membre lit et écrit les données du foyer', async () => {
  const bob = as('bob');
  await assertSucceeds(getDoc(doc(bob, 'households', HID)));
  await assertSucceeds(getDocs(collection(bob, 'households', HID, 'items')));
  await assertSucceeds(setDoc(doc(bob, 'households', HID, 'items', 'pain'), { ...item('bob', { name: 'Pain', key: 'pain' }), addedAt: serverTimestamp(), ...stamp('bob') }));
  await assertSucceeds(updateDoc(doc(bob, 'households', HID, 'items', 'lait'), { status: 'cart', checkedBy: 'bob', checkedAt: serverTimestamp(), ...stamp('bob') }));
});

test('les champs sont validés côté serveur', async () => {
  const bob = as('bob');
  const ref = doc(bob, 'households', HID, 'items', 'y');
  await assertFails(setDoc(ref, { ...item('bob'), name: 'x'.repeat(81), ...stamp('bob') }));      // trop long
  await assertFails(setDoc(ref, { ...item('bob'), qty: 'beaucoup', ...stamp('bob') }));           // mauvais type
  await assertFails(setDoc(ref, { ...item('bob'), status: 'perdu', ...stamp('bob') }));           // valeur inconnue
  await assertFails(setDoc(ref, { ...item('bob'), admin: true, ...stamp('bob') }));               // champ inattendu
  await assertFails(setDoc(ref, { ...item('bob'), by: 'alice', updatedAt: serverTimestamp() }));  // usurpe l'auteur
  await assertFails(setDoc(ref, { ...item('bob'), by: 'bob', updatedAt: Timestamp.fromMillis(0) })); // horodatage client
  await assertFails(setDoc(doc(bob, 'households', HID, 'tasks', 't9'), { ...task('bob'), due: 'demain', ...stamp('bob') }));
  await assertFails(setDoc(doc(bob, 'households', HID, 'tasks', 't9'), { ...task('bob'), recurrence: { type: 'yearly' }, ...stamp('bob') }));
  await assertFails(setDoc(doc(bob, 'households', HID, 'meals', '2026-12-08_lunch'), { date: '2026-12-09', slot: 'lunch', recipeId: null, title: 'Pâtes', servings: 4, ...stamp('bob') }));
  await assertSucceeds(setDoc(doc(bob, 'households', HID, 'meals', '2026-12-08_lunch'), { date: '2026-12-08', slot: 'lunch', recipeId: null, title: 'Pâtes', servings: 4, ...stamp('bob') }));
});

test('terminer une tâche récurrente crée la suivante (lot)', async () => {
  const bob = as('bob');
  const b = writeBatch(bob);
  b.update(doc(bob, 'households', HID, 'tasks', 't1'), { status: 'done', doneBy: 'bob', doneAt: serverTimestamp(), nextId: 't1_2026-12-11', ...stamp('bob') });
  b.set(doc(bob, 'households', HID, 'tasks', 't1_2026-12-11'), { ...task('alice'), due: '2026-12-11', ...stamp('bob') });
  await assertSucceeds(b.commit());
});

test("un membre ne peut pas se promouvoir administrateur ni créer d'invitation", async () => {
  const bob = as('bob');
  await assertFails(updateDoc(doc(bob, 'households', HID, 'members', 'bob'), { role: 'admin', ...stamp('bob') }));
  await assertSucceeds(updateDoc(doc(bob, 'households', HID, 'members', 'bob'), { name: 'Bobby', ...stamp('bob') }));
  await assertFails(setDoc(doc(bob, 'invites', CODE), { householdId: HID, householdName: 'Maison', createdBy: 'bob', createdAt: serverTimestamp() }));
  await assertFails(deleteDoc(doc(bob, 'households', HID, 'members', 'alice')));
});

test("l'administrateur retire un membre, qui perd aussitôt l'accès", async () => {
  await assertSucceeds(deleteDoc(doc(as('alice'), 'households', HID, 'members', 'bob')));
  await assertFails(getDoc(doc(as('bob'), 'households', HID, 'items', 'lait')));
  await assertFails(setDoc(doc(as('bob'), 'households', HID, 'items', 'z'), { ...item('bob'), ...stamp('bob') }));
});

// ---------------------------------------------------------------------------
// Création de foyer et invitations
// ---------------------------------------------------------------------------
test('créer un foyer : le fondateur devient administrateur dans le même lot', async () => {
  const carol = as('carol');
  const b = writeBatch(carol);
  b.set(doc(carol, 'households', 'neuf'), { name: 'Chez Carol', createdBy: 'carol', createdAt: serverTimestamp(), schemaVersion: 1, activeInvite: null, ...stamp('carol') });
  b.set(doc(carol, 'households', 'neuf', 'members', 'carol'), { name: 'Carol', color: 'green', role: 'admin', joinedAt: serverTimestamp(), ...stamp('carol') });
  b.set(doc(carol, 'households', 'neuf', 'lists', 'l1'), { name: 'Courses', isDefault: true, order: 0, ...stamp('carol') });
  b.set(doc(carol, 'users', 'carol'), { households: ['neuf'], current: 'neuf', updatedAt: serverTimestamp() });
  await assertSucceeds(b.commit());
  // … mais impossible de prendre le contrôle d'un foyer existant
  const b2 = writeBatch(carol);
  b2.set(doc(carol, 'households', HID, 'members', 'carol'), { name: 'Carol', color: 'green', role: 'admin', joinedAt: serverTimestamp(), ...stamp('carol') });
  await assertFails(b2.commit());
});

test('invitation valide : on rejoint comme simple membre', async () => {
  const alice = as('alice');
  const b = writeBatch(alice);
  b.set(doc(alice, 'invites', CODE), { householdId: HID, householdName: 'Maison', createdBy: 'alice', createdAt: serverTimestamp() });
  b.update(doc(alice, 'households', HID), { activeInvite: { code: CODE, createdAt: serverTimestamp() }, ...stamp('alice') });
  await assertSucceeds(b.commit());

  const dan = as('dan');
  await assertSucceeds(getDoc(doc(dan, 'invites', CODE)));
  await assertFails(setDoc(doc(dan, 'households', HID, 'members', 'dan'), { name: 'Dan', color: 'teal', role: 'admin', joinedAt: serverTimestamp(), invite: CODE, ...stamp('dan') }));
  const j = writeBatch(dan);
  j.set(doc(dan, 'households', HID, 'members', 'dan'), { name: 'Dan', color: 'teal', role: 'member', joinedAt: serverTimestamp(), invite: CODE, ...stamp('dan') });
  j.set(doc(dan, 'households', HID, 'activity', 'a1'), { type: 'member', text: 'Dan a rejoint le foyer', by: 'dan', at: serverTimestamp() });
  await assertSucceeds(j.commit());
  await assertSucceeds(getDocs(collection(dan, 'households', HID, 'items')));
});

test("une invitation d'un autre foyer ou expirée est refusée", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'invites', 'EXPIREDEXPIREDEXPIRE'), { householdId: HID, householdName: 'Maison', createdBy: 'alice', createdAt: Timestamp.fromMillis(Date.now() - 49 * 3600 * 1000) });
    await setDoc(doc(db, 'invites', 'OTHERHOUSEOTHERHOUSE'), { householdId: 'autre', householdName: 'Autre', createdBy: 'zed', createdAt: Timestamp.now() });
  });
  const eve = as('eve');
  await assertFails(setDoc(doc(eve, 'households', HID, 'members', 'eve'), { name: 'Eve', color: 'red', role: 'member', joinedAt: serverTimestamp(), invite: 'EXPIREDEXPIREDEXPIRE', ...stamp('eve') }));
  await assertFails(setDoc(doc(eve, 'households', HID, 'members', 'eve'), { name: 'Eve', color: 'red', role: 'member', joinedAt: serverTimestamp(), invite: 'OTHERHOUSEOTHERHOUSE', ...stamp('eve') }));
  await assertFails(setDoc(doc(eve, 'households', HID, 'members', 'eve'), { name: 'Eve', color: 'red', role: 'member', joinedAt: serverTimestamp(), invite: 'NEXISTEPASNEXISTEPAS', ...stamp('eve') }));
});

test("le fil d'activité est en ajout seul et au nom de son auteur", async () => {
  const bob = as('bob');
  await assertFails(setDoc(doc(bob, 'households', HID, 'activity', 'a2'), { type: 'item', text: 'Alice a tout effacé', by: 'alice', at: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(bob, 'households', HID, 'activity', 'a3'), { type: 'item', text: 'Bob a ajouté du pain', by: 'bob', at: serverTimestamp() }));
  await assertFails(updateDoc(doc(bob, 'households', HID, 'activity', 'a3'), { text: 'modifié' }));
});

// Fonctions serveur de Foyer (région UE : europe-west1). Demandent le forfait Blaze.
//  - itemsDigest   : toutes les 10 min, résume les articles ajoutés par les autres (notification)
//  - taskReminders : chaque matin à 8 h (Paris), tâches du jour et en retard
//  - storeStarted  : l'app l'appelle quand quelqu'un passe en mode « Au magasin »
//  - quickAdd      : ajout aux courses depuis un raccourci Siri (jeton personnel)
//  - importRecipe  : lit une page de recette (JSON-LD schema.org) pour pré-remplir l'éditeur
//  - testPush      : notification de test vers ses propres appareils
import { setGlobalOptions } from 'firebase-functions/v2';
import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import webpush from 'web-push';
import * as core from './core.js';
import { VAPID_PUBLIC_KEY, VAPID_SUBJECT, ALLOWED_ORIGINS } from './config.js';

initializeApp();
const db = getFirestore();
setGlobalOptions({ region: 'europe-west1', maxInstances: 3, memory: '256MiB' });

const VAPID_PRIVATE_KEY = defineSecret('VAPID_PRIVATE_KEY');
function sender() {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY.value());
  return (sub, payload) => webpush.sendNotification(sub, JSON.stringify(payload), { TTL: 6 * 3600, urgency: 'normal' });
}

// ---------- Utilitaires HTTP ----------
const cors = ALLOWED_ORIGINS;
async function authUser(req) {
  const m = (req.get('Authorization') || '').match(/^Bearer (.+)$/);
  if (!m) throw Object.assign(new Error('Connexion requise.'), { status: 401, code: 'unauthenticated' });
  try { return await getAuth().verifyIdToken(m[1]); } catch { throw Object.assign(new Error('Session expirée.'), { status: 401, code: 'unauthenticated' }); }
}
async function currentHousehold(uid) {
  const hid = (await db.collection('users').doc(uid).get()).data()?.current;
  if (!hid || !(await db.collection('households').doc(hid).collection('members').doc(uid).get()).exists) {
    throw Object.assign(new Error('Accès refusé.'), { status: 403, code: 'permission-denied' });
  }
  return hid;
}
const fail = (res, e) => {
  if (!e.status) console.error(e);
  res.status(e.status || 500).json({ error: e.status ? e.message : 'Erreur du serveur.', code: e.code || 'server' });
};
const postOnly = (req, res) => { if (req.method !== 'POST') { res.status(405).json({ error: 'POST uniquement.' }); return false; } return true; };

// ---------- Planifiées ----------
export const itemsDigest = onSchedule({ schedule: 'every 10 minutes', timeZone: 'Europe/Paris', secrets: [VAPID_PRIVATE_KEY] }, async () => {
  const r = await core.itemsDigest(db, sender());
  console.log('itemsDigest', r);
});

export const taskReminders = onSchedule({ schedule: '0 8 * * *', timeZone: 'Europe/Paris', secrets: [VAPID_PRIVATE_KEY] }, async () => {
  const r = await core.taskReminders(db, sender());
  console.log('taskReminders', r);
});

// ---------- Appelées par l'app ----------
export const storeStarted = onRequest({ cors, secrets: [VAPID_PRIVATE_KEY] }, async (req, res) => {
  if (!postOnly(req, res)) return;
  try {
    const user = await authUser(req);
    const hid = await currentHousehold(user.uid);
    res.json(await core.storeStarted(db, sender(), { uid: user.uid, hid }));
  } catch (e) { fail(res, e); }
});

export const testPush = onRequest({ cors, secrets: [VAPID_PRIVATE_KEY] }, async (req, res) => {
  if (!postOnly(req, res)) return;
  try {
    const user = await authUser(req);
    const sent = await core.notifyUser(db, user.uid, { title: 'Foyer', body: 'Les notifications fonctionnent sur cet appareil.', url: './#/maison', tag: 'test' }, sender());
    res.json({ sent });
  } catch (e) { fail(res, e); }
});

export const importRecipe = onRequest({ cors, timeoutSeconds: 30 }, async (req, res) => {
  if (!postOnly(req, res)) return;
  try {
    const user = await authUser(req);
    await currentHousehold(user.uid);
    const url = String(req.body?.url || '').slice(0, 2000);
    res.json({ recipe: await core.importRecipe(url) });
  } catch (e) { fail(res, e); }
});

// ---------- Raccourci Siri (pas de session : jeton personnel) ----------
// Accepte JSON { token, text } ou formulaire ; répond en texte pour que Siri puisse le lire.
export const quickAdd = onRequest({ cors: false }, async (req, res) => {
  res.set('Content-Type', 'text/plain; charset=utf-8');
  if (req.method !== 'POST') { res.status(405).send('Utilisez la méthode POST.'); return; }
  try {
    const body = typeof req.body === 'object' && req.body ? req.body : {};
    const owner = await core.tokenOwner(db, body.token);
    if (!owner) { res.status(401).send('Code Siri inconnu ou révoqué. Créez-en un nouveau dans Foyer, onglet Maison.'); return; }
    const names = await core.addItemsServer(db, { ...owner, text: String(body.text || '') });
    res.send(names.length ? `Ajouté aux courses : ${names.join(', ').toLowerCase()}.` : 'Je n’ai rien compris à ajouter. Dites par exemple : du lait et des œufs.');
  } catch (e) {
    console.error(e);
    res.status(500).send('Foyer n’a pas pu ajouter les articles. Réessayez dans un instant.');
  }
});

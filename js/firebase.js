// Initialisation Firebase : SDK modulaire servi en local (vendor/) pour être mis en cache par le service worker.
import { initializeApp } from '../vendor/firebase/firebase-app.js';
import { getAuth, connectAuthEmulator, indexedDBLocalPersistence, browserLocalPersistence, initializeAuth, browserPopupRedirectResolver } from '../vendor/firebase/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
} from '../vendor/firebase/firebase-firestore.js';
import { firebaseConfig, useEmulators, emulatorHost, serverFeatures, functionsRegion } from './firebase-config.js';

const cfg = useEmulators
  ? { ...firebaseConfig, apiKey: 'demo-key', projectId: 'demo-foyer', authDomain: 'demo-foyer.firebaseapp.com' }
  : firebaseConfig;

export const configured = useEmulators || !String(firebaseConfig.apiKey).startsWith('A_REMPLIR');
export const app = initializeApp(cfg);

export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
});
auth.languageCode = 'fr';

// Cache persistant : l'app fonctionne hors connexion et renvoie les écritures au retour du réseau.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (useEmulators) {
  connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, emulatorHost, 8181);
}
export { useEmulators, getAuth };

/** Fonctions serveur : disponibles en local (émulateur) ou une fois déployées (serverFeatures). */
export const server = {
  enabled: useEmulators || serverFeatures,
  url: (name) => (useEmulators
    ? `http://${emulatorHost}:5001/${cfg.projectId}/${functionsRegion}/${name}`
    : `https://${functionsRegion}-${cfg.projectId}.cloudfunctions.net/${name}`),
};

/** Appel authentifié (jeton Firebase de l'utilisateur) d'une fonction HTTP. */
export async function callServer(name, body) {
  if (!server.enabled) throw Object.assign(new Error('Fonction serveur non activée.'), { code: 'server-disabled' });
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw Object.assign(new Error('Non connecté.'), { code: 'unauthenticated' });
  let res;
  try {
    res = await fetch(server.url(name), {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body),
    });
  } catch { throw Object.assign(new Error('Serveur injoignable.'), { code: 'unavailable' }); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Erreur ${res.status}`), { code: data.code || 'server', status: res.status });
  return data;
}

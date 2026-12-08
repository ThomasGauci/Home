// Initialisation Firebase : SDK modulaire servi en local (vendor/) pour être mis en cache par le service worker.
import { initializeApp } from '../vendor/firebase/firebase-app.js';
import { getAuth, connectAuthEmulator, indexedDBLocalPersistence, browserLocalPersistence, initializeAuth, browserPopupRedirectResolver } from '../vendor/firebase/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
} from '../vendor/firebase/firebase-firestore.js';
import { firebaseConfig, useEmulators, emulatorHost } from './firebase-config.js';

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

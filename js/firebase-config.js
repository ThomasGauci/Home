// ============================================================================
//  CONFIGURATION FIREBASE — le seul fichier à remplir.
//  Console Firebase › Paramètres du projet › Vos applications › Application Web
//  › « Configuration du SDK » : copiez les valeurs ci-dessous (voir GUIDE.md, étape 3).
//  Ces valeurs ne sont pas secrètes : la sécurité repose sur les règles Firestore.
// ============================================================================
export const firebaseConfig = {
  apiKey: 'AIzaSyCOzmgGmqTRcPaDzkG1GT-axkISdA5zlQM',
  authDomain: 'home-754d8.firebaseapp.com',
  projectId: 'home-754d8',
  storageBucket: 'home-754d8.firebasestorage.app',
  messagingSenderId: '141863795166',
  appId: '1:141863795166:web:441f7abb3667a4eb2dc54f',
};

// Émulateurs locaux (développement et tests) : activés automatiquement sur localhost / 127.0.0.1,
// ou forcés avec ?emu=1 dans l'adresse. Mettez `false` pour tester en local contre le vrai projet.
const host = location.hostname;
export const useEmulators = new URLSearchParams(location.search).has('emu')
  || host === 'localhost' || host === '127.0.0.1';
export const emulatorHost = '127.0.0.1';

// Connexion Apple : nécessite un compte Apple Developer payant (Services ID + clé).
// Le bouton apparaîtra automatiquement quand vous passerez ceci à true (voir GUIDE.md, annexe).
export const enableAppleSignIn = false;

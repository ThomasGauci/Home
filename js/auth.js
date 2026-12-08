// Connexion sans mot de passe : Google et lien par e-mail. Apple est prévu mais désactivé (compte développeur payant).
import {
  GoogleAuthProvider, OAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, signOut as fbSignOut, onIdTokenChanged,
} from '../vendor/firebase/firebase-auth.js';
import { auth } from './firebase.js';
import { enableAppleSignIn } from './firebase-config.js';

const EMAIL_KEY = 'foyer.emailForSignIn';
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export function onAuth(cb) {
  // onIdTokenChanged signale aussi les jetons révoqués ou expirés (session expirée → user null).
  return onIdTokenChanged(auth, cb);
}

export async function signInGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    return await signInWithPopup(auth, provider);
  } catch (e) {
    // Fenêtre bloquée (certaines PWA installées) : on bascule sur la redirection.
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
      return signInWithRedirect(auth, provider);
    }
    throw e;
  }
}
export const completeRedirect = () => getRedirectResult(auth).catch(() => null);

/** Prévu pour plus tard : nécessite enableAppleSignIn = true et la configuration Apple côté Firebase. */
export const appleAvailable = enableAppleSignIn;
export async function signInApple() {
  if (!enableAppleSignIn) throw new Error('Connexion Apple non activée.');
  const provider = new OAuthProvider('apple.com');
  provider.addScope('email'); provider.addScope('name');
  provider.setCustomParameters({ locale: 'fr' });
  return signInWithPopup(auth, provider);
}

export async function sendLink(email) {
  const url = new URL(location.href);
  url.hash = ''; url.search = '';
  // On garde un éventuel code d'invitation pour l'enchaîner après la connexion.
  const invite = sessionStorage.getItem('foyer.pendingInvite');
  if (invite) url.searchParams.set('invite', invite);
  await sendSignInLinkToEmail(auth, email, { url: url.toString(), handleCodeInApp: true });
  localStorage.setItem(EMAIL_KEY, email);
}

export const isEmailLink = (href = location.href) => isSignInWithEmailLink(auth, href);
export const storedEmail = () => localStorage.getItem(EMAIL_KEY) || '';

export async function completeLink(email, href = location.href) {
  const res = await signInWithEmailLink(auth, email, href);
  localStorage.removeItem(EMAIL_KEY);
  return res;
}

export const signOut = () => fbSignOut(auth);
export const currentUser = () => auth.currentUser;

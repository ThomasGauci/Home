// Point d'entrée : service worker, connexion, choix du foyer, navigation, indicateur de synchronisation.
import { configured } from './firebase.js';
import { onAuth, isEmailLink, completeRedirect } from './auth.js';
import { S, subscribe, listenUser, openHousehold, stopAll, onListenError, membershipOnServer } from './store.js';
import { icon, toast, errMsg, closeAllSheets } from './ui.js';
import { runMigrations, SCHEMA_VERSION } from './migrations.js';
import * as Home from './views/home.js';
import * as Shopping from './views/shopping.js';
import * as Tasks from './views/tasks.js';
import * as Menus from './views/menus.js';
import * as House from './views/house.js';
import * as Onboarding from './views/onboarding.js';
import { hooks, go, routeParams } from './nav.js';
import { addFromText, savePushSubscription } from './actions.js';
import { server } from './firebase.js';

const main = document.getElementById('view');
const tabbar = document.getElementById('tabbar');
const syncbar = document.getElementById('syncbar');

const TABS = [
  { id: 'accueil', label: 'Accueil', icon: 'home', view: Home },
  { id: 'courses', label: 'Courses', icon: 'cart', view: Shopping },
  { id: 'taches', label: 'Tâches', icon: 'tasks', view: Tasks },
  { id: 'menus', label: 'Menus', icon: 'menus', view: Menus },
  { id: 'maison', label: 'Maison', icon: 'house', view: House },
];

// ---------- Invitation dans l'URL (?invite=CODE) ----------
const params = new URLSearchParams(location.search);
if (params.get('invite')) {
  sessionStorage.setItem('foyer.pendingInvite', params.get('invite'));
}

// ---------- Service worker et mises à jour ----------
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const offer = (w) => toast('Une nouvelle version de Foyer est prête.', {
      action: 'Mettre à jour', ms: 15000, onAction: () => w.postMessage('SKIP_WAITING'),
    });
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
  }).catch(() => {});
  // Messages du service worker : ouvrir l'écran d'une notification, réenregistrer un abonnement renouvelé.
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.open) location.href = e.data.open;
    if (e.data?.resubscribe) refreshPush(true);
  });
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; location.reload(); } });
}

// ---------- Machine d'état de l'application ----------
let mode = 'loading';    // loading | onboarding | app | lost
let current = null;      // vue montée
let currentKey = '';
let signedOutByUser = false;
const markSignOut = () => { signedOutByUser = true; };

function routeId() {
  const h = location.hash.replace(/^#\/?/, '').split('?')[0];
  return TABS.some((t) => t.id === h) ? h : 'accueil';
}

function mountView(key, view, ...args) {
  if (currentKey === key && current === view) { view.update?.(new Set(['route'])); return; }
  current?.unmount?.();
  closeAllSheets();
  current = view; currentKey = key;
  main.innerHTML = '';
  main.scrollTop = 0; window.scrollTo(0, 0);
  view.mount(main, ...args);
}

function showApp() {
  mode = 'app';
  queueMicrotask(flushPendingAdd);
  document.body.classList.remove('no-tabbar');
  tabbar.hidden = document.body.classList.contains('store-mode');
  const id = routeId();
  renderTabbar(id);
  mountView('tab:' + id, TABS.find((t) => t.id === id).view);
}

function showOnboarding(step, extra) {
  mode = 'onboarding';
  document.body.classList.add('no-tabbar');
  tabbar.hidden = true;
  current?.unmount?.(); current = null; currentKey = '';
  main.innerHTML = '';
  Onboarding.show(main, step, extra);
}

function renderTabbar(active) {
  const todo = S.items.filter((i) => i.status === 'todo').length;
  tabbar.innerHTML = TABS.map((t) => `
    <button class="tab ${t.id === active ? 'on' : ''}" data-tab="${t.id}" aria-label="${t.label}" ${t.id === active ? 'aria-current="page"' : ''}>
      ${icon(t.icon)}<span>${t.label}</span>
      ${t.id === 'courses' && todo ? `<b class="dot" aria-hidden="true">${todo > 99 ? '99+' : todo}</b>` : ''}
    </button>`).join('');
}
tabbar.addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  if (routeId() === b.dataset.tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  go(b.dataset.tab);
});
addEventListener('hashchange', () => { capturePendingAdd(); if (mode === 'app') showApp(); });

// ---------- Ajout depuis Siri ou un lien : #/courses?add=du lait, des œufs ----------
let pendingAdd = null;
function capturePendingAdd() {
  const add = routeParams().get('add');
  if (!add) return;
  pendingAdd = add.slice(0, 500);
  history.replaceState(null, '', location.pathname + location.search + '#/courses');
}
capturePendingAdd();
async function flushPendingAdd() {
  if (!pendingAdd || mode !== 'app' || !S.loaded.has('lists') || !S.loaded.has('items') || !S.loaded.has('aisles')) return;
  const text = pendingAdd; pendingAdd = null;
  try {
    const names = await addFromText(text);
    toast(names.length ? `Ajouté aux courses : ${names.join(', ')}` : 'Rien à ajouter : dites par exemple « du lait et des œufs ».', { ms: 5000 });
  } catch (e) { toast(errMsg(e), { kind: 'error' }); }
}

// ---------- Indicateur de synchronisation ----------
// N'affiche jamais « synchronisé » sans confirmation : seuls les états hors ligne / en attente sont signalés.
let syncTimer = null;
function renderSync() {
  let html = '', cls = '';
  if (!S.online) {
    cls = 'offline';
    html = `${icon('cloudOff')} Hors ligne${S.pending ? ' · modifications en attente d’envoi' : ' · données enregistrées sur ce téléphone'}`;
  } else if (S.pending) {
    html = `${icon('cloudUp')} Envoi des modifications…`;
  }
  clearTimeout(syncTimer);
  if (html) {
    // Petit délai : pas de clignotement pour un envoi instantané.
    syncTimer = setTimeout(() => { syncbar.innerHTML = `<span>${html}</span>`; syncbar.className = `syncbar show ${cls}`; }, S.online ? 900 : 0);
  } else {
    syncbar.className = 'syncbar';
  }
}

subscribe((kinds) => {
  if (kinds.has('sync')) renderSync();
  if (mode === 'app') {
    if (kinds.has('items')) renderTabbar(routeId());
    if (pendingAdd) flushPendingAdd();
    current?.update?.(kinds);
    // Les éléments modifiés à distance restent mis en évidence le temps de l'animation.
    const ids = [...S.fresh];
    if (ids.length) setTimeout(() => ids.forEach((id) => S.fresh.delete(id)), 1700);
  }
  if (kinds.has('household')) { checkSchema(); refreshPush(); }
});

// ---------- Notifications : garder l'abonnement de cet appareil à jour (une fois par session) ----------
let pushChecked = false;
async function refreshPush(force = false) {
  if ((pushChecked && !force) || !server.enabled || !S.uid || !('PushManager' in window) || Notification.permission !== 'granted') return;
  pushChecked = true;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) await savePushSubscription(sub);
  } catch (e) { console.warn('Notifications', e); }
}

// ---------- Migrations ----------
let migrating = false;
async function checkSchema() {
  const h = S.household; if (!h || migrating) return;
  if ((h.schemaVersion || 1) > SCHEMA_VERSION) {
    toast("Le foyer utilise une version plus récente de l'app : mettez Foyer à jour.", { kind: 'error', ms: 8000 });
    navigator.serviceWorker?.getRegistration().then((r) => r?.update());
    return;
  }
  if ((h.schemaVersion || 1) < SCHEMA_VERSION && S.me?.role === 'admin' && navigator.onLine) {
    migrating = true;
    try { const n = await runMigrations(S.hid, h.schemaVersion || 1, S.uid); if (n) toast('Données du foyer mises à jour.'); }
    catch (e) { console.warn('Migration', e); }
    finally { migrating = false; }
  }
}

// ---------- Erreurs d'écoute : accès retiré, session expirée ----------
// Un refus n'est jamais pris pour définitif sans vérification auprès du serveur.
let verifying = false, retries = 0;
function loseAccess(hid) {
  if (S.accessLost) return;
  S.accessLost = true;
  stopAllButUser();
  showOnboarding('lost', { hid });
}
const reopen = (hid) => openHousehold(hid, (member) => { if (!member) loseAccess(hid); });
onListenError(async (name, err) => {
  if (err.code === 'unauthenticated') { toast('Votre session a expiré. Reconnectez-vous.', { kind: 'error' }); return; }
  if (err.code !== 'permission-denied' || name === 'user' || !S.hid || S.accessLost || verifying) return;
  verifying = true;
  const hid = S.hid;
  const ok = await membershipOnServer(hid);
  verifying = false;
  if (hid !== S.hid || S.accessLost) return;
  if (ok === true && retries < 3) { retries++; reopen(hid); return; }
  if (ok === null) { addEventListener('online', () => { if (S.hid === hid && !S.accessLost) reopen(hid); }, { once: true }); return; }
  loseAccess(hid);
});
function stopAllButUser() { stopAll(); if (S.uid) listenUser(S.uid, onUserDoc); }

// ---------- Connexion ----------
function onUserDoc(u) {
  if (S.accessLost) return;
  const hid = u?.current || null;
  const ob = Onboarding.pendingStep(S.uid);
  if (!hid) {
    if (S.hid) stopAllButUser();
    if (mode !== 'onboarding' || !Onboarding.isActive()) showOnboarding(sessionStorage.getItem('foyer.pendingInvite') ? 'join' : 'household');
    return;
  }
  if (hid !== S.hid) {
    retries = 0;
    reopen(hid);
  }
  if (ob) { if (mode !== 'onboarding' || Onboarding.currentStep() !== ob) showOnboarding(ob); return; }
  if (mode !== 'app') showApp();
}

async function boot() {
  if (!configured) { showOnboarding('setup'); return; }
  if (isEmailLink()) { showOnboarding('emailLink'); }
  completeRedirect().then((r) => { if (r?.user) toast('Connexion réussie.'); });
  onAuth((user) => {
    const was = S.uid;
    if (!user) {
      const expired = was && !signedOutByUser;
      signedOutByUser = false;
      stopAll(); S.user = null; S.uid = null; S.userDoc = null;
      if (mode === 'onboarding' && Onboarding.currentStep() === 'emailLink') return;
      showOnboarding('signin', { expired });
      return;
    }
    if (user.uid === was) { S.user = user; return; }
    if (was) stopAll();
    S.user = user; S.uid = user.uid;
    if (mode === 'loading' || Onboarding.currentStep() === 'signin' || Onboarding.currentStep() === 'emailLink') {
      main.innerHTML = '<div class="spinner" aria-label="Chargement"></div>';
    }
    listenUser(user.uid, onUserDoc);
  });
}

Object.assign(hooks, { showApp, showOnboarding, markSignOut });
window.__foyer = { S }; // pratique pour le débogage dans la console

boot().catch((e) => { main.innerHTML = `<div class="banner danger">${icon('warn')}<div>${errMsg(e)}</div></div>`; });

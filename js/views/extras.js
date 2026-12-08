// Réglages « pratiques » de l'onglet Maison : notifications et ajout aux courses avec Siri.
import { S } from '../store.js';
import { icon, esc, toast, errMsg, openSheet, confirmSheet, timeAgo } from '../ui.js';
import { savePushSubscription, deletePushSubscription, setNotifyPrefs, createSiriToken, mySiriTokens, revokeSiriToken } from '../actions.js';
import { server, callServer } from '../firebase.js';
import { vapidPublicKey } from '../firebase-config.js';
import { isStandalone } from '../auth.js';
import { isIOS } from '../lights.js';

// ============================================================================
// Notifications
// ============================================================================
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function keyBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
async function currentSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

/** Résumé pour la ligne de l'onglet Maison. */
export async function pushSummary() {
  if (!server.enabled) return 'À activer (fonctions serveur)';
  if (!pushSupported()) return isIOS() && !isStandalone() ? 'Installez l’app pour les recevoir' : 'Non disponibles sur cet appareil';
  if (Notification.permission === 'denied') return 'Bloquées dans les réglages';
  return (await currentSubscription()) ? 'Activées sur cet appareil' : 'Désactivées sur cet appareil';
}

const PREFS = [
  ['items', 'Courses', 'Quand quelqu’un ajoute des articles (regroupés toutes les 10 minutes).'],
  ['store', 'Au magasin', 'Quand quelqu’un part faire les courses : il est encore temps d’ajouter.'],
  ['tasks', 'Tâches du jour', 'Chaque matin à 8 h, vos tâches du jour et celles en retard.'],
];

export async function notificationsSheet() {
  const s = openSheet({ title: 'Notifications', cls: 'tall', body: '<div class="skeleton"></div>' });
  const draw = async () => {
    const prefs = { items: true, tasks: true, store: true, ...(S.userDoc?.notify || {}) };
    const sub = await currentSubscription().catch(() => null);
    let top = '';
    if (!server.enabled) {
      top = `<div class="banner warn">${icon('info')}<div>Les notifications sont envoyées par les <b>fonctions serveur</b> de Foyer, qui ne sont pas encore activées. Voir le guide, étape 11.</div></div>`;
    } else if (!pushSupported()) {
      top = isIOS() && !isStandalone()
        ? `<div class="banner">${icon('phone')}<div>Sur iPhone, les notifications ne fonctionnent que dans l’app <b>installée sur l’écran d’accueil</b> (iOS 16.4 ou plus récent). Installez Foyer, puis revenez ici.</div></div>`
        : `<div class="banner">${icon('info')}<div>Ce navigateur ne gère pas les notifications web.</div></div>`;
    } else if (Notification.permission === 'denied') {
      top = `<div class="banner warn">${icon('warn')}<div>Les notifications sont bloquées pour Foyer. Sur iPhone : <b>Réglages › Notifications › Foyer</b>, puis autorisez-les.</div></div>`;
    } else if (sub) {
      top = `<div class="banner accent">${icon('bell')}<div><b>Activées sur cet appareil.</b> Elles arrivent même app fermée.</div></div>
        <div class="row2 mt"><button class="btn" data-sa="test">${icon('bell')} Envoyer un test</button><button class="btn ghost danger" data-sa="off">Désactiver ici</button></div>`;
    } else {
      top = `<p class="muted" style="margin-bottom:12px">Soyez prévenu quand la famille ajoute des courses, quand quelqu’un part au magasin, et chaque matin pour vos tâches.</p>
        <button class="btn primary block" data-sa="on">${icon('bell')} Activer sur cet appareil</button>`;
    }
    s.setBody(`${top}
      <div class="label" style="margin:18px 2px 8px">Me prévenir pour</div>
      <div class="group">${PREFS.map(([k, t, d]) => `<label class="li toggle-row"><div class="li-main"><div class="li-title">${t}</div><div class="li-sub">${d}</div></div>
        <input type="checkbox" class="switch" data-pref="${k}" ${prefs[k] ? 'checked' : ''}></label>`).join('')}</div>
      <p class="hint mt">Ces choix valent pour tous vos appareils. Vous ne recevez jamais de notification pour vos propres ajouts.</p>`);
  };
  s.el.addEventListener('change', async (e) => {
    const k = e.target.dataset?.pref; if (!k) return;
    const prefs = { items: true, tasks: true, store: true, ...(S.userDoc?.notify || {}), [k]: e.target.checked };
    try { await setNotifyPrefs(prefs); } catch (err) { e.target.checked = !e.target.checked; toast(errMsg(err), { kind: 'error' }); }
  });
  s.el.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-sa]')?.dataset.sa;
    try {
      if (a === 'on') {
        // La demande d'autorisation doit suivre directement le toucher (exigence d'iOS).
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') { toast('Notifications refusées.'); await draw(); return; }
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidPublicKey) });
        await savePushSubscription(sub);
        toast('Notifications activées.');
        await draw();
      } else if (a === 'off') {
        const sub = await currentSubscription();
        if (sub) { await deletePushSubscription(sub.endpoint).catch(() => {}); await sub.unsubscribe(); }
        toast('Notifications désactivées sur cet appareil.');
        await draw();
      } else if (a === 'test') {
        const r = await callServer('testPush', {});
        toast(r.sent ? 'Notification de test envoyée.' : 'Aucun appareil joignable : désactivez puis réactivez.', { ms: 5000 });
      }
    } catch (err) { toast(errMsg(err), { kind: 'error' }); }
  });
  await draw();
}

// ============================================================================
// Siri : « Ajoute du lait aux courses »
// ============================================================================
const appUrl = () => `${location.origin}${location.pathname}`;

export async function siriSheet() {
  const s = openSheet({ title: 'Ajouter avec Siri', cls: 'tall', body: '<div class="skeleton"></div>' });
  const step = (n, title, text) => `<div class="guide-step"><span class="n">${n}</span><div><h4>${title}</h4><p>${text}</p></div></div>`;
  let fresh = null; // jeton tout juste créé (affiché une seule fois)
  const draw = async () => {
    let tokens = [];
    if (server.enabled) tokens = await mySiriTokens().catch(() => []);
    const silent = server.enabled ? `
      <div class="label" style="margin:4px 2px 8px">Sans ouvrir l’app (recommandé)</div>
      <p class="muted" style="margin-bottom:10px">Dites « Dis Siri, courses », puis « du lait et des œufs » : Siri les ajoute et répond, même téléphone verrouillé.</p>
      ${fresh ? `<div class="banner accent">${icon('shield')}<div><b>Votre code personnel</b> (affiché une seule fois, gardez-le pour vous) :</div></div>
        <div class="code-box small">${esc(fresh)}</div>
        <div class="row2 mt"><button class="btn" data-sa="copyToken">${icon('copy')} Copier le code</button><button class="btn" data-sa="copyUrl">${icon('link')} Copier l’adresse</button></div>`
        : `<button class="btn primary block" data-sa="newToken">${icon('mic')} Créer mon code Siri</button>`}
      <div class="label" style="margin:16px 2px 4px">Créer le raccourci</div>
      ${step(1, 'Nouveau raccourci', 'App Raccourcis › + › nommez-le « Courses » (c’est la phrase à dire à Siri).')}
      ${step(2, 'Dicter le texte', 'Ajoutez l’action « Dicter le texte » (langue : français).')}
      ${step(3, 'Obtenir le contenu de l’URL', `Ajoutez cette action avec l’adresse copiée ci-dessus. Touchez « Afficher plus » : méthode <b>POST</b>, corps de requête <b>JSON</b>, deux champs texte : <b>token</b> = votre code, <b>text</b> = « Texte dicté ».`)}
      ${step(4, 'Énoncer le texte', 'Ajoutez « Énoncer le texte » avec le résultat : Siri confirme ce qui a été ajouté.')}
      ${tokens.length ? `<div class="label" style="margin:16px 2px 8px">Mes codes Siri</div><div class="group">${tokens.map((t) => `<div class="li"><span class="li-ic">${icon('mic')}</span>
        <div class="li-main"><div class="li-title">${esc(t.label)}</div><div class="li-sub">Créé ${esc(timeAgo(t.createdAt?.toDate?.()))}</div></div>
        <button class="btn sm ghost danger" data-sa="revoke" data-id="${t.id}">Révoquer</button></div>`).join('')}</div>` : ''}
      <div class="label" style="margin:20px 2px 8px">Autre méthode</div>` : '';
    s.setBody(`${silent}
      <p class="muted" style="margin-bottom:10px">${server.enabled ? 'Sans code : le raccourci ouvre Foyer dans Safari, qui ajoute les articles.' : 'Le raccourci ouvre Foyer dans Safari, qui ajoute les articles à la liste principale.'}
        Il faut s’être connecté une fois à Foyer <b>dans Safari</b> (la session de l’app installée n’est pas partagée).</p>
      ${step(server.enabled ? 'A' : 1, 'Dicter le texte', 'App Raccourcis › + › action « Dicter le texte ».')}
      ${step(server.enabled ? 'B' : 2, 'URL', `Action « URL » : collez l’adresse ci-dessous puis ajoutez la variable « Texte dicté » à la fin.`)}
      <div class="code-box small">${esc(appUrl())}#/courses?add=</div>
      <button class="btn sm block mt-s" data-sa="copyAddUrl">${icon('copy')} Copier l’adresse</button>
      ${step(server.enabled ? 'C' : 3, 'Ouvrir les URL', 'Ajoutez l’action « Ouvrir les URL », puis nommez le raccourci « Courses ».')}`);
  };
  const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast('Copie impossible : sélectionnez le texte à la main.'); } };
  s.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-sa]'); if (!b) return;
    try {
      switch (b.dataset.sa) {
        case 'newToken': {
          const label = /iPad/.test(navigator.userAgent) ? 'iPad' : isIOS() ? 'iPhone' : 'Appareil';
          fresh = await createSiriToken(`${label} de ${S.me?.name || 'moi'}`);
          await draw(); break;
        }
        case 'copyToken': await copy(fresh, 'Code copié.'); break;
        case 'copyUrl': await copy(server.url('quickAdd'), 'Adresse copiée.'); break;
        case 'copyAddUrl': await copy(`${appUrl()}#/courses?add=`, 'Adresse copiée.'); break;
        case 'revoke':
          if (!(await confirmSheet({ title: 'Révoquer ce code ?', message: 'Le raccourci Siri qui l’utilise ne fonctionnera plus.', ok: 'Révoquer', danger: true }))) return;
          await revokeSiriToken(b.dataset.id); await draw(); break;
        default: break;
      }
    } catch (err) { toast(errMsg(err), { kind: 'error' }); }
  });
  await draw();
}

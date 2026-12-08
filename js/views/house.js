// Maison : boutons lumières (Raccourcis iOS), famille et invitations, profil, sauvegarde, compte.
import { S, member, isAdmin } from '../store.js';
import { icon, esc, pill, toast, errMsg, openSheet, confirmSheet, promptSheet, MEMBER_COLORS, colorHex, haptic, timeAgo } from '../ui.js';
import {
  saveShortcut, deleteShortcut, logShortcut, createInvite, revokeInvite, formatCode, removeMember, setRole,
  updateMe, renameHousehold, leaveHousehold, exportData, importData, switchHousehold,
} from '../actions.js';
import { providerFor, isIOS, LIGHT_ICONS, ShortcutsProvider } from '../lights.js';
import { migrateExport } from '../migrations.js';
import { signOut, isStandalone } from '../auth.js';
import { hooks, routeParams } from '../nav.js';
import { STARTER_SHORTCUTS } from '../seed.js';
import { notificationsSheet, siriSheet, pushSummary } from './extras.js';

let root, ac;
let ranId = null;

export function mount(el) {
  root = el; ac = new AbortController();
  root.addEventListener('click', onClick, { signal: ac.signal });
  checkReturn();
  update(new Set(['all']));
}
export function unmount() { ac?.abort(); root = null; }
export function update(kinds) {
  if (!root) return;
  if (kinds.has('route')) checkReturn();
  if (!['all', 'route', 'shortcuts', 'members', 'household', 'me', 'user'].some((k) => kinds.has(k))) return;
  render();
}

/** Retour depuis l'app Raccourcis (x-success) : on confirme le lancement, sans prétendre connaître l'état des lampes. */
function checkReturn() {
  const ran = routeParams().get('ran');
  if (ran == null) return;
  const r = routeParams().get('r') || 'ok';
  ranId = r === 'ok' ? ran : null;
  history.replaceState(null, '', location.pathname + location.search + '#/maison');
  if (r === 'ok') toast('Raccourci lancé');
  else if (r === 'cancel') toast('Raccourci annulé');
  else toast('Le raccourci n’a pas pu s’exécuter — vérifiez son nom dans l’app Raccourcis.', { ms: 5000 });
  setTimeout(() => { ranId = null; root?.querySelector('.light.ran')?.classList.remove('ran'); }, 1600);
}

export function lightButton(s, { compact = false } = {}) {
  return `<button class="light ${ranId === s.id ? 'ran' : ''} ${S.fresh.has(s.id) ? 'fresh' : ''}" style="--c:${colorHex(s.color)}" data-a="run" data-id="${s.id}" aria-label="Lancer le raccourci ${esc(s.name)}">
    <span class="l-ic">${icon(s.icon || 'bulb')}</span>
    <span><span class="l-name">${esc(s.name)}</span>${compact ? '' : `<span class="l-sub" style="display:block">Raccourci « ${esc(s.shortcut)} »</span>`}</span>
    ${compact ? '' : `<span class="l-more icon-btn sm ghost" data-a="editLight" data-id="${s.id}" role="button" aria-label="Modifier ${esc(s.name)}">${icon('more')}</span>`}
  </button>`;
}

/** Lancer un bouton lumière (partagé avec l'accueil). */
export function runLight(s, el) {
  haptic();
  if (!isIOS()) {
    toast(`Le raccourci « ${s.shortcut} » ne peut se lancer que depuis un iPhone ou un iPad.`, { ms: 4500 });
    return;
  }
  logShortcut(s);
  if (el) { el.classList.remove('ran'); void el.offsetWidth; el.classList.add('ran'); }
  // « Raccourci lancé » s'affiche au retour (x-success), pas avant : on ne l'affirme qu'une fois iOS l'a confirmé.
  providerFor(s).run(s);
}

function render() {
  const h = S.household;
  const admin = isAdmin();
  const lights = S.shortcuts;
  const hs = S.userDoc?.households || [];
  root.innerHTML = `
    <div class="page-head"><div><div class="eyebrow">${esc(h?.name || 'Votre foyer')}</div><h1>Maison</h1></div>
      <div class="head-actions"><button class="icon-btn" data-a="guide" aria-label="Guide des raccourcis">${icon('info')}</button></div></div>

    <div class="section-head"><h3>${icon('bulb')} Lumières</h3><button class="link-btn" data-a="newLight">${icon('plus')} Bouton</button></div>
    ${lights.length ? `<div class="lights">${lights.map((s) => lightButton(s)).join('')}</div>
      <p class="hint mt">Chaque bouton lance le raccourci du même nom sur l’iPhone de la personne. L’app ne connaît pas l’état des lampes : elle confirme seulement le lancement.</p>`
    : `<div class="card empty"><div class="e-ic">${icon('bulb')}</div><h3>Pilotez vos lumières Hue</h3>
        <p>Créez des boutons qui lancent vos raccourcis iPhone : salon, bonne nuit, tout éteindre…</p>
        <div class="btn-col"><button class="btn primary" data-a="newLight">${icon('plus')} Créer un bouton</button>
        <button class="btn soft" data-a="starterLights">${icon('sparkle')} Ajouter 4 exemples</button>
        <button class="btn ghost" data-a="guide">Comment créer un raccourci Hue ?</button></div></div>`}

    <div class="section-head"><h3>${icon('users')} Famille</h3>${admin ? `<button class="link-btn" data-a="invite">${icon('plus')} Inviter</button>` : ''}</div>
    <div class="group">${S.members.map((m) => `<button class="li" data-a="member" data-id="${m.id}">${pill(m, 'lg')}
      <div class="li-main"><div class="li-title">${esc(m.name)}${m.id === S.uid ? ' <span class="dim">(moi)</span>' : ''}</div><div class="li-sub">${m.role === 'admin' ? 'Administrateur' : 'Membre'}</div></div>
      ${icon('chevR', 'sm')}</button>`).join('')}</div>
    ${admin && S.members.length < 2 ? `<div class="banner">${icon('users')}<div>Invitez votre famille : chacun aura sa couleur, et tout se synchronise en temps réel. <button class="link-btn" data-a="invite">Inviter un membre</button></div></div>` : ''}
    ${!admin ? '<p class="hint">Seuls les administrateurs peuvent inviter ou retirer des membres.</p>' : ''}

    <div class="section-head"><h3>${icon('sparkle')} Pratique</h3></div>
    <div class="group">
      <button class="li" data-a="notifs"><span class="li-ic">${icon('bell')}</span><div class="li-main"><div class="li-title">Notifications</div><div class="li-sub" id="push-sum">…</div></div>${icon('chevR', 'sm')}</button>
      <button class="li" data-a="siri"><span class="li-ic">${icon('mic')}</span><div class="li-main"><div class="li-title">Ajouter aux courses avec Siri</div><div class="li-sub">« Dis Siri, courses : du lait et des œufs »</div></div>${icon('chevR', 'sm')}</button>
    </div>

    <div class="section-head"><h3>${icon('house')} Foyer</h3></div>
    <div class="group">
      ${admin ? `<button class="li" data-a="rename"><span class="li-ic">${icon('edit')}</span><div class="li-main"><div class="li-title">Nom du foyer</div><div class="li-sub">${esc(h?.name || '')}</div></div>${icon('chevR', 'sm')}</button>` : ''}
      <button class="li" data-a="export"><span class="li-ic">${icon('download')}</span><div class="li-main"><div class="li-title">Exporter les données</div><div class="li-sub">Fichier JSON complet du foyer</div></div></button>
      ${admin ? `<button class="li" data-a="import"><span class="li-ic">${icon('upload')}</span><div class="li-main"><div class="li-title">Restaurer une sauvegarde</div><div class="li-sub">Remplace les données par celles du fichier</div></div></button>` : ''}
      ${hs.length > 1 ? `<button class="li" data-a="switch"><span class="li-ic">${icon('refresh')}</span><div class="li-main"><div class="li-title">Changer de foyer</div><div class="li-sub">${hs.length} foyers</div></div>${icon('chevR', 'sm')}</button>` : ''}
    </div>

    <div class="section-head"><h3>${icon('user')} Compte</h3></div>
    <div class="group">
      <button class="li" data-a="profile">${pill(S.me, 'lg')}<div class="li-main"><div class="li-title">Mon prénom et ma couleur</div><div class="li-sub">${esc(S.user?.email || '')}</div></div>${icon('chevR', 'sm')}</button>
      ${isStandalone() ? '' : `<button class="li" data-a="install"><span class="li-ic">${icon('phone')}</span><div class="li-main"><div class="li-title">Installer sur l’écran d’accueil</div></div>${icon('chevR', 'sm')}</button>`}
      <button class="li" data-a="leave"><span class="li-ic">${icon('logout')}</span><div class="li-main"><div class="li-title">Quitter ce foyer</div></div></button>
      <button class="li" data-a="signout"><span class="li-ic">${icon('logout')}</span><div class="li-main"><div class="li-title">Se déconnecter</div></div></button>
    </div>
    <p class="hint center mt">Foyer · thème ${matchMedia('(prefers-color-scheme: light)').matches ? 'clair' : 'sombre'} (suit le réglage de l’iPhone)<br><span id="ver"></span></p>`;
  navigator.serviceWorker?.controller?.postMessage('VERSION');
  pushSummary().then((t) => { const el = root?.querySelector('#push-sum'); if (el) el.textContent = t; }).catch(() => {});
}
navigator.serviceWorker?.addEventListener('message', (e) => {
  if (e.data?.version) { const v = document.getElementById('ver'); if (v) v.textContent = `Version ${e.data.version}`; }
});

async function onClick(e) {
  const t = e.target.closest('[data-a]');
  if (!t || !root.contains(t)) return;
  const id = t.dataset.id;
  try {
    switch (t.dataset.a) {
      case 'run': runLight(S.shortcuts.find((s) => s.id === id), t); break;
      case 'editLight': e.stopPropagation(); editLight(S.shortcuts.find((s) => s.id === id)); break;
      case 'newLight': editLight(null); break;
      case 'starterLights': for (const [i, s] of STARTER_SHORTCUTS.entries()) await saveShortcut({ ...s, order: i }); toast('4 boutons ajoutés : créez les raccourcis du même nom sur l’iPhone.'); break;
      case 'guide': guideSheet(); break;
      case 'notifs': await notificationsSheet(); break;
      case 'siri': await siriSheet(); break;
      case 'invite': inviteSheet(); break;
      case 'member': memberSheet(member(id)); break;
      case 'profile': profileSheet(); break;
      case 'rename': {
        const n = await promptSheet({ title: 'Renommer le foyer', label: 'Nom du foyer', value: S.household?.name || '' });
        if (n) await renameHousehold(n);
        break;
      }
      case 'export': await doExport(); break;
      case 'import': doImport(); break;
      case 'switch': switchSheet(); break;
      case 'install': hooks.showOnboarding('install'); break;
      case 'leave': {
        const admins = S.members.filter((m) => m.role === 'admin');
        if (isAdmin() && admins.length === 1 && S.members.length > 1) { toast('Nommez d’abord un autre administrateur.', { kind: 'error' }); break; }
        if (!(await confirmSheet({ title: 'Quitter ce foyer ?', message: 'Vous n’aurez plus accès à ses courses, tâches et menus. Il faudra une nouvelle invitation pour revenir.', ok: 'Quitter', danger: true }))) break;
        await leaveHousehold();
        break;
      }
      case 'signout':
        if (S.pending && !(await confirmSheet({ title: 'Modifications en attente', message: 'Certaines modifications n’ont pas encore été envoyées. Elles seront perdues si vous vous déconnectez maintenant.', ok: 'Se déconnecter quand même', danger: true }))) break;
        hooks.markSignOut(); await signOut();
        break;
      default: break;
    }
  } catch (err) { toast(errMsg(err), { kind: 'error' }); }
}

function editLight(s) {
  const d = s ? { ...s } : { name: '', shortcut: '', icon: 'bulb', color: 'apricot', favorite: true };
  const s2 = openSheet({
    title: s ? 'Modifier le bouton' : 'Nouveau bouton lumière', cls: 'tall',
    body: `<form id="lf">
      <label class="field"><span>Nom affiché</span><input class="input" name="name" value="${esc(d.name)}" maxlength="40" placeholder="Salon" required></label>
      <label class="field"><span>Nom exact du raccourci sur l’iPhone</span><input class="input" name="shortcut" value="${esc(d.shortcut)}" maxlength="80" placeholder="Salon allumer" autocapitalize="sentences">
        <span class="hint">Chaque membre crée un raccourci portant exactement ce nom dans l’app Raccourcis.</span></label>
      <div class="field"><span>Icône</span><div class="icon-pick" id="lf-ic">${LIGHT_ICONS.map((i) => `<button type="button" class="${i === d.icon ? 'on' : ''}" data-sa="ic" data-i="${i}" aria-label="${i}">${icon(i)}</button>`).join('')}</div></div>
      <div class="field"><span>Couleur</span><div class="colors">${MEMBER_COLORS.map((c) => `<button type="button" class="color-dot ${c.id === d.color ? 'on' : ''}" style="--c:${c.hex}" data-sa="col" data-c="${c.id}" aria-label="${c.name}"></button>`).join('')}</div></div>
      <button type="button" class="li toggle-li" data-sa="fav" style="padding-left:0"><span class="check ${d.favorite ? 'on' : ''}" id="lf-fav"><i>${icon('check')}</i></span><div class="li-main"><div class="li-title">Raccourci favori</div><div class="li-sub">Affiché sur l’accueil</div></div></button>
      <p class="hint mt">Fournisseur : ${ShortcutsProvider.label}. Le pilotage direct Philips Hue (cloud) pourra être branché plus tard.</p>
    </form>`,
    footer: s ? `<div class="row2"><button class="btn danger" data-sa="del">${icon('trash')} Supprimer</button><button class="btn primary" data-sa="save">Enregistrer</button></div>` : `<button class="btn primary block" data-sa="save">Créer le bouton</button>`,
    actions: {
      ic: (b) => { d.icon = b.dataset.i; s2.$$('#lf-ic button').forEach((x) => x.classList.toggle('on', x === b)); },
      col: (b) => { d.color = b.dataset.c; s2.$$('.color-dot').forEach((x) => x.classList.toggle('on', x === b)); },
      fav: () => { d.favorite = !d.favorite; s2.$('#lf-fav').classList.toggle('on', d.favorite); },
      save: async () => {
        const f = Object.fromEntries(new FormData(s2.$('#lf')));
        if (!f.name.trim()) { s2.$('[name=name]').focus(); return; }
        try { await saveShortcut({ ...d, name: f.name.trim(), shortcut: (f.shortcut || f.name).trim() }); s2.close(); } catch (err) { toast(errMsg(err), { kind: 'error' }); }
      },
      del: async () => { s2.close(); await deleteShortcut(s.id); },
    },
  });
  s2.$('#lf').addEventListener('submit', (e) => { e.preventDefault(); s2.$('[data-sa=save]').click(); });
}

function guideSheet() {
  const step = (n, title, text) => `<div class="guide-step"><span class="n">${n}</span><div><h4>${title}</h4><p>${text}</p></div></div>`;
  openSheet({
    title: 'Lumières Hue sur iPhone', cls: 'tall',
    body: `<div class="banner">${icon('info')}<div>Foyer lance des <b>raccourcis</b> de l’app Raccourcis d’Apple, qui pilotent vos lampes Hue via l’app <b>Maison</b>. L’app Raccourcis s’ouvre brièvement, puis vous revenez dans Foyer.</div></div>
      <div class="label" style="margin:14px 2px 4px">Une seule fois : relier Hue à l’app Maison</div>
      ${step(1, 'Ajoutez le pont Hue à Maison', 'Dans l’app Philips Hue, ouvrez les réglages, rubrique Apple Home (HomeKit), et suivez les étapes : le code HomeKit est imprimé au dos du pont.')}
      ${step(2, 'Vérifiez les pièces', 'Dans l’app Maison, vos lampes apparaissent. Rangez-les par pièce et créez au besoin des scènes (ex. « Soirée film »).')}
      ${step(3, 'Invitez la famille dans Maison', 'App Maison › bouton « … » › Réglages de la maison › Inviter des personnes. Chaque membre accepte l’invitation sur son iPhone.')}
      <div class="label" style="margin:14px 2px 4px">Créer un raccourci (sur chaque iPhone)</div>
      ${step(4, 'Nouveau raccourci', 'Ouvrez Raccourcis › + › Ajouter une action › cherchez « Contrôler ma maison » (Maison).')}
      ${step(5, 'Choisissez la pièce ou la scène', 'Sélectionnez la pièce (ex. Salon) et l’action : allumer, éteindre, luminosité, ou une scène.')}
      ${step(6, 'Nommez-le exactement', 'Touchez le nom en haut et saisissez le même nom que le bouton Foyer (ex. « Salon allumer »). Majuscules et accents comptent.')}
      ${step(7, 'Essayez', 'Revenez dans Foyer › Maison et touchez le bouton : Raccourcis s’ouvre, exécute, puis vous ramène ici.')}
      <div class="label" style="margin:14px 2px 6px">Bon à savoir</div>
      <div class="banner warn">${icon('warn')}<div><b>Hors de la maison</b>, la commande à distance demande un concentrateur Apple : HomePod, HomePod mini ou Apple TV restés chez vous.</div></div>
      <div class="banner">${icon('info')}<div>Foyer ne peut pas lire l’état des lampes : il affiche « Raccourci lancé », jamais « allumé » ou « éteint ». Les boutons sont partagés dans le foyer, mais chaque membre doit créer les raccourcis sur son propre iPhone.</div></div>`,
  });
}

async function inviteSheet() {
  const s = openSheet({ title: 'Inviter un membre', body: '<div class="skeleton"></div>' });
  const draw = (code, createdAt) => {
    const exp = new Date((createdAt?.getTime?.() || Date.now()) + 48 * 3600 * 1000);
    const url = `${location.origin}${location.pathname}?invite=${code}`;
    s.setBody(`<p class="muted" style="margin-bottom:12px">Envoyez ce lien ou ce code à un proche. Il le saisit après s’être connecté, choisit son prénom et sa couleur.</p>
      <div class="code-box">${formatCode(code)}</div>
      <p class="hint center mt">Valable jusqu’au ${exp.toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. Un seul code actif à la fois.</p>
      <div class="btn-col mt">
        ${navigator.share ? `<button class="btn primary" data-sa="share">${icon('share')} Partager le lien</button>` : ''}
        <button class="btn" data-sa="copyLink">${icon('link')} Copier le lien</button>
        <button class="btn" data-sa="copyCode">${icon('copy')} Copier le code</button>
        <div class="row2"><button class="btn ghost" data-sa="renew">${icon('refresh')} Nouveau code</button><button class="btn ghost danger" data-sa="revoke">Désactiver</button></div>
      </div>`);
    s.url = url; s.code = code;
  };
  const make = async () => { const code = await createInvite(); draw(code, new Date()); };
  Object.assign(s, {});
  s.wrap.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-sa]'); if (!b) return;
    try {
      if (b.dataset.sa === 'share') await navigator.share({ title: `Rejoindre ${S.household?.name || 'notre foyer'} sur Foyer`, text: `Code : ${formatCode(s.code)}`, url: s.url });
      if (b.dataset.sa === 'copyLink') { await navigator.clipboard.writeText(s.url); toast('Lien copié'); }
      if (b.dataset.sa === 'copyCode') { await navigator.clipboard.writeText(s.code); toast('Code copié'); }
      if (b.dataset.sa === 'renew') await make();
      if (b.dataset.sa === 'revoke') { await revokeInvite(); s.close(); toast('Invitation désactivée'); }
    } catch (err) { if (err.name !== 'AbortError') toast(errMsg(err), { kind: 'error' }); }
  });
  try {
    if (!navigator.onLine) { s.setBody(`<div class="banner warn">${icon('cloudOff')}<div>Créer une invitation demande une connexion.</div></div>`); return; }
    const a = S.household?.activeInvite;
    const fresh = a?.code && a.createdAt && Date.now() - a.createdAt.getTime() < 47 * 3600 * 1000;
    if (fresh) draw(a.code, a.createdAt); else await make();
  } catch (err) { s.setBody(`<div class="banner danger">${icon('warn')}<div>${esc(errMsg(err))}</div></div>`); }
}

function memberSheet(m) {
  if (!m) return;
  const me = m.id === S.uid;
  const admin = isAdmin();
  const s = openSheet({
    title: m.name,
    body: `<div class="center" style="margin-bottom:16px">${pill(m, 'xl')}<p class="muted mt">${m.role === 'admin' ? 'Administrateur' : 'Membre'}${m.joinedAt ? ` · arrivé ${timeAgo(m.joinedAt)}` : ''}</p></div>`,
    footer: `<div class="btn-col">
      ${me ? `<button class="btn" data-sa="profile">${icon('edit')} Modifier mon prénom et ma couleur</button>` : ''}
      ${admin && !me ? `<button class="btn" data-sa="role">${m.role === 'admin' ? 'Retirer les droits d’administrateur' : 'Nommer administrateur'}</button>
        <button class="btn danger" data-sa="remove">${icon('trash')} Retirer du foyer</button>` : ''}</div>`,
    actions: {
      profile: () => { s.close(); profileSheet(); },
      role: async () => { try { await setRole(m, m.role === 'admin' ? 'member' : 'admin'); s.close(); } catch (err) { toast(errMsg(err), { kind: 'error' }); } },
      remove: async () => {
        if (!(await confirmSheet({ title: `Retirer ${m.name} ?`, message: `${m.name} n’aura plus accès aux données du foyer. Il faudra une nouvelle invitation pour revenir.`, ok: 'Retirer', danger: true }))) return;
        try { await removeMember(m); s.close(); toast(`${m.name} a été retiré du foyer`); } catch (err) { toast(errMsg(err), { kind: 'error' }); }
      },
    },
  });
}

function profileSheet() {
  let color = S.me?.color || 'apricot';
  const s = openSheet({
    title: 'Mon profil',
    body: `<div class="preview-pill" id="pf-prev">${pill(S.me, 'xl')}</div>
      <form id="pf"><label class="field"><span>Prénom</span><input class="input" name="name" value="${esc(S.me?.name || '')}" maxlength="30" required></label>
      <div class="field"><span>Couleur</span><div class="colors">${MEMBER_COLORS.map((c) => `<button type="button" class="color-dot ${c.id === color ? 'on' : ''}" style="--c:${c.hex}" data-sa="col" data-c="${c.id}" aria-label="${c.name}"></button>`).join('')}</div></div></form>`,
    footer: `<button class="btn primary block" data-sa="save">Enregistrer</button>`,
    actions: {
      col: (b) => { color = b.dataset.c; s.$$('.color-dot').forEach((x) => x.classList.toggle('on', x === b)); s.$('#pf-prev').innerHTML = pill({ name: s.$('[name=name]').value, color }, 'xl'); },
      save: async () => {
        const name = s.$('[name=name]').value.trim(); if (!name) return;
        try { await updateMe({ name, color }); s.close(); } catch (err) { toast(errMsg(err), { kind: 'error' }); }
      },
    },
  });
}

function switchSheet() {
  const hs = S.userDoc?.households || [];
  const s = openSheet({
    title: 'Changer de foyer',
    body: `<div class="group">${hs.map((h) => `<button class="li" data-sa="go" data-id="${h}"><span class="li-ic">${icon('house')}</span><div class="li-main"><div class="li-title">${h === S.hid ? esc(S.household?.name || h) : 'Foyer ' + esc(h.slice(0, 6))}</div><div class="li-sub">${h === S.hid ? 'Foyer actuel' : ''}</div></div></button>`).join('')}</div>
      <button class="btn block mt" data-sa="new">${icon('plus')} Créer ou rejoindre un autre foyer</button>`,
    actions: {
      go: async (b) => { s.close(); if (b.dataset.id !== S.hid) await switchHousehold(b.dataset.id); },
      new: () => { s.close(); hooks.showOnboarding('household'); },
    },
  });
}

async function doExport() {
  toast('Préparation de l’export…', { ms: 1500 });
  const data = await exportData();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const name = `foyer-${(S.household?.name || 'export').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-')}-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); } catch (e) { if (e.name !== 'AbortError') throw e; }
  } else {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  // Jamais de faux succès : on précise si les données viennent seulement de ce téléphone.
  toast(data.verified ? 'Export complet prêt.' : 'Export réalisé hors connexion : copie des données de ce téléphone, non vérifiée avec le serveur.', { ms: data.verified ? 3000 : 7000 });
}

function doImport() {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'application/json,.json';
  input.onchange = async () => {
    const f = input.files?.[0]; if (!f) return;
    try {
      const json = JSON.parse(await f.text());
      const n = Object.values(json.collections || {}).reduce((a, l) => a + l.length, 0);
      if (!(await confirmSheet({ title: 'Restaurer cette sauvegarde ?', message: `Les courses, tâches, recettes, menus et boutons actuels seront remplacés par ceux du fichier (${n} éléments, ${json.exportedAt?.slice(0, 10) || 'date inconnue'}). Les membres actuels sont conservés.`, ok: 'Restaurer', danger: true }))) return;
      const done = await importData(json, { migrate: migrateExport });
      toast(`Restauration terminée (${done} écritures confirmées par le serveur).`);
    } catch (err) { toast(errMsg(err), { kind: 'error', ms: 6000 }); }
  };
  input.click();
}

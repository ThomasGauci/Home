// Première utilisation : connexion → créer ou rejoindre un foyer → prénom et couleur
// → contenus de départ (suggestions) → installation sur l'écran d'accueil.
import { S } from '../store.js';
import { icon, esc, pill, toast, errMsg, MEMBER_COLORS, colorHex, GOOGLE_LOGO, LOGO_SVG, openSheet } from '../ui.js';
import { signInGoogle, sendLink, isEmailLink, storedEmail, completeLink, isStandalone, appleAvailable, signInApple, signOut } from '../auth.js';
import { createHousehold, lookupInvite, joinHousehold, applyStarter, cleanCode, formatCode, forgetHousehold } from '../actions.js';
import { STARTER_AISLES, STARTER_CATALOG, STARTER_TASKS, STARTER_RECIPES, STARTER_SHORTCUTS, OTHER_AISLE } from '../seed.js';
import { describe as describeRec } from '../recurrence.js';
import { isIOS } from '../lights.js';
import { hooks } from '../nav.js';

let root = null;
let step = null;
let ctx = {};
let ac = null;

const KEY = (uid) => `foyer.ob.${uid}`;
export const pendingStep = (uid) => (uid ? localStorage.getItem(KEY(uid)) : null);
const setPending = (s) => (s ? localStorage.setItem(KEY(S.uid), s) : localStorage.removeItem(KEY(S.uid)));
export const isActive = () => !!root && root.isConnected && step != null;
export const currentStep = () => step;

const STEP_INDEX = { household: 0, join: 0, profile: 1, starter: 2, install: 3 };

export function show(el, s, extra = {}) {
  root = el; step = s; ctx = { ...ctx, ...extra };
  ac?.abort(); ac = new AbortController();
  root.addEventListener('click', onClick, { signal: ac.signal });
  root.addEventListener('submit', onSubmit, { signal: ac.signal });
  // L'aperçu de la pastille suit le prénom saisi.
  root.addEventListener('input', (e) => {
    if (e.target.name !== 'name') return;
    const prev = root.querySelector('#ob-preview');
    if (prev) prev.innerHTML = pill({ name: e.target.value.trim() || '?', color: ctx.color }, 'xl');
  }, { signal: ac.signal });
  render();
}

function frame(body, { back = false, foot = '' } = {}) {
  const idx = STEP_INDEX[step];
  return `<div class="ob pop">
    ${idx != null ? `<div class="ob-top">
      ${back ? `<button class="icon-btn ghost" data-a="back" aria-label="Retour">${icon('chevL')}</button>` : '<span style="width:44px"></span>'}
      <div class="ob-steps" aria-label="Étape ${idx + 1} sur 4">${[0, 1, 2, 3].map((i) => `<i class="${i <= idx ? 'on' : ''}"></i>`).join('')}</div>
      <span style="width:44px"></span></div>` : ''}
    <div class="ob-body">${body}</div>
    ${foot ? `<div class="ob-foot">${foot}</div>` : ''}
  </div>`;
}

function hero(ic, title, text) {
  return `<div class="ob-hero"><div class="ob-logo">${ic === 'house' ? LOGO_SVG : icon(ic)}</div><h1>${title}</h1>${text ? `<p>${text}</p>` : ''}</div>`;
}

function render() {
  const R = RENDER[step];
  root.innerHTML = R ? R() : '';
  root.querySelector('[autofocus]')?.focus({ preventScroll: true });
}

const RENDER = {
  setup: () => frame(`${hero('house', 'Presque prêt', 'Foyer doit être relié à votre projet Firebase.')}
    <div class="card"><ol class="steps-list">
      <li><div>Créez le projet Firebase (région Europe) en suivant <b>GUIDE.md</b>.</div></li>
      <li><div>Copiez la configuration Web dans <b>js/firebase-config.js</b>.</div></li>
      <li><div>Publiez à nouveau le site, puis rechargez cette page.</div></li>
    </ol></div>`),

  signin: () => {
    const invite = sessionStorage.getItem('foyer.pendingInvite');
    return frame(`${hero('house', 'Foyer', 'Les courses, les tâches, les menus et les lumières de la maison, partagés avec toute la famille.')}
      ${ctx.expired ? `<div class="banner warn">${icon('info')}<div>Votre session a expiré. Reconnectez-vous : vos données sont intactes.</div></div>` : ''}
      ${invite ? `<div class="banner">${icon('users')}<div>Vous avez reçu une invitation. Connectez-vous pour rejoindre le foyer.</div></div>` : ''}
      <div class="btn-col">
        <button class="btn lg block" data-a="google">${GOOGLE_LOGO} Continuer avec Google</button>
        ${appleAvailable ? `<button class="btn lg block" data-a="apple">Continuer avec Apple</button>` : ''}
      </div>
      <div class="divider">ou par e-mail, sans mot de passe</div>
      ${ctx.sentTo ? `
        <div class="card">
          <div class="row">${icon('mail')}<div class="grow"><b>Lien envoyé à ${esc(ctx.sentTo)}</b><div class="hint">Ouvrez l'e-mail sur ce téléphone et touchez le lien. Pensez aux courriers indésirables.</div></div></div>
          ${isStandalone() ? `<div class="hint mt">Sur iPhone, le lien s'ouvre dans Safari. Pour vous connecter dans l'app installée, copiez le lien de l'e-mail (appui long › Copier) puis collez-le ici :</div>
          <form data-f="paste" class="stack mt"><input class="input" name="link" placeholder="Coller le lien de connexion" autocomplete="off" inputmode="url"><button class="btn soft block">Me connecter avec ce lien</button></form>` : ''}
          <button class="link-btn mt" data-a="resend">Changer d'adresse ou renvoyer</button>
        </div>` : `
        <form data-f="email" class="stack">
          <label class="vh" for="ob-email">Adresse e-mail</label>
          <input id="ob-email" class="input" type="email" name="email" placeholder="prenom@exemple.fr" autocomplete="email" inputmode="email" required>
          <button class="btn primary lg block">${icon('mail')} Recevoir un lien de connexion</button>
        </form>`}
      <p class="hint center mt-l">${icon('shield', 'sm')} Vos données ne sont visibles que par les membres de votre foyer.</p>`);
  },

  emailLink: () => {
    const email = storedEmail();
    const showCopy = isIOS() && !isStandalone();
    return frame(`${hero('mail', 'Connexion', email ? `Connexion de <b>${esc(email)}</b>.` : 'Confirmez l’adresse e-mail à laquelle le lien a été envoyé.')}
      <form data-f="confirmLink" class="stack">
        <input class="input" type="email" name="email" value="${esc(email)}" placeholder="prenom@exemple.fr" autocomplete="email" required ${email ? '' : 'autofocus'}>
        <button class="btn primary lg block">Me connecter${showCopy ? ' dans Safari' : ''}</button>
      </form>
      ${showCopy ? `<div class="card mt-l"><div class="row">${icon('phone')}<div class="grow"><b>Vous utilisez l'app installée ?</b>
        <div class="hint">Sur iPhone, l'app de l'écran d'accueil et Safari sont séparées. Copiez ce lien, ouvrez Foyer depuis l'écran d'accueil et collez-le à l'écran de connexion.</div></div></div>
        <button class="btn soft block mt" data-a="copyLink">${icon('copy')} Copier le lien pour l'app</button></div>` : ''}`);
  },

  household: () => frame(`${hero('house', 'Votre foyer', 'Créez l’espace de la famille, ou rejoignez celui d’un proche avec son code d’invitation.')}
    <div class="btn-col">
      <button class="card" data-a="create"><div class="recipe-card"><span class="rc-ic">${icon('plus')}</span><div class="grow"><b>Créer notre foyer</b><div class="hint">Vous en serez l’administrateur et pourrez inviter la famille.</div></div>${icon('chevR')}</div></button>
      <button class="card" data-a="toJoin"><div class="recipe-card"><span class="rc-ic">${icon('users')}</span><div class="grow"><b>Rejoindre un foyer</b><div class="hint">Avec un code ou un lien reçu d’un membre.</div></div>${icon('chevR')}</div></button>
    </div>
    <button class="link-btn mt-l" data-a="signout">${icon('logout')} Changer de compte</button>`),

  join: () => frame(`${hero('users', 'Rejoindre un foyer', 'Saisissez le code reçu. Il est valable 48 heures.')}
    <form data-f="join" class="stack">
      <input class="input code-input" name="code" value="${esc(formatCode(cleanCode(ctx.code || sessionStorage.getItem('foyer.pendingInvite') || '')))}" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" required>
      ${ctx.joinError ? `<div class="banner danger">${icon('warn')}<div>${esc(ctx.joinError)}</div></div>` : ''}
      <button class="btn primary lg block">Continuer</button>
    </form>`, { back: true }),

  profile: () => {
    const joining = !!ctx.invite;
    ctx.color ||= MEMBER_COLORS[0].id;
    const name = ctx.name || (S.user?.displayName || '').split(' ')[0] || '';
    return frame(`<div class="ob-hero" style="margin-top:3vh"><h1>${joining ? `Rejoindre « ${esc(ctx.invite.householdName)} »` : 'Qui êtes-vous ?'}</h1>
        <p>Votre prénom et votre couleur vous suivront partout : courses ajoutées, tâches, activité.</p></div>
      <div class="preview-pill" id="ob-preview">${pill({ name: name || '?', color: ctx.color }, 'xl')}</div>
      <form data-f="profile" id="ob-profile">
        <label class="field"><span>Votre prénom</span><input class="input" name="name" value="${esc(name)}" maxlength="30" autocomplete="given-name" required></label>
        <div class="field"><span>Votre couleur</span><div class="colors">${MEMBER_COLORS.map((c) => `<button type="button" class="color-dot ${c.id === ctx.color ? 'on' : ''}" style="--c:${c.hex}" data-a="color" data-id="${c.id}" aria-label="${c.name}" aria-pressed="${c.id === ctx.color}"></button>`).join('')}</div></div>
        ${joining ? '' : `<label class="field"><span>Nom du foyer</span><input class="input" name="household" value="${esc(ctx.householdName || (name ? `Chez ${name}` : 'Notre maison'))}" maxlength="60" required></label>`}
      </form>`, { back: true, foot: `<button class="btn primary lg block" type="submit" form="ob-profile" ${ctx.busy ? 'disabled' : ''}>${joining ? 'Rejoindre le foyer' : 'Créer le foyer'}</button>` });
  },

  starter: () => {
    ctx.starter ||= {
      aisles: true,
      catalog: STARTER_CATALOG.map((c) => ({ ...c })),
      useCatalog: true,
      tasks: new Set([0, 2, 4, 5, 6]),
      recipes: new Set(STARTER_RECIPES.map((_, i) => i)),
      lights: false,
    };
    const st = ctx.starter;
    const tog = (on) => `<span class="check ${on ? 'on' : ''}"><i>${icon('check')}</i></span>`;
    return frame(`<div class="ob-hero" style="margin:2vh 0 16px"><h1>Pour bien démarrer</h1>
        <p>Des suggestions pour que tout soit prêt dès aujourd’hui. Gardez, modifiez ou retirez ce que vous voulez.</p></div>
      <div class="suggestion-note">${icon('sparkle')}<div>Ce sont des <b>suggestions</b>, pas vos données : rien n’est ajouté au foyer sans votre accord, et tout reste modifiable ensuite.</div></div>

      <div class="section-head"><h3>${icon('basket')} Rayons du magasin</h3></div>
      <div class="group"><button class="li toggle-li" data-a="tAisles">${tog(st.aisles)}<div class="li-main"><div class="li-title">${STARTER_AISLES.length} rayons</div><div class="li-sub">${STARTER_AISLES.map((a) => a.name).join(', ')}</div></div></button></div>

      <div class="section-head"><h3>${icon('list')} Catalogue d’articles</h3></div>
      <div class="group"><button class="li toggle-li" data-a="tCatalog">${tog(st.useCatalog)}<div class="li-main"><div class="li-title">${st.catalog.length} articles courants</div><div class="li-sub">Pour l’ajout rapide et l’autocomplétion, rangés par rayon</div></div></button>
        <button class="li" data-a="editCatalog"><span class="li-ic">${icon('edit')}</span><div class="li-main"><div class="li-title">Voir et modifier le catalogue</div></div>${icon('chevR', 'sm')}</button></div>

      <div class="section-head"><h3>${icon('repeat')} Tâches récurrentes</h3><span class="count">${st.tasks.size}/${STARTER_TASKS.length}</span></div>
      <div class="group">${STARTER_TASKS.map((t, i) => `<button class="li toggle-li" data-a="tTask" data-i="${i}">${tog(st.tasks.has(i))}<div class="li-main"><div class="li-title">${esc(t.title)}</div><div class="li-sub">${icon('repeat')} ${describeRec(t.recurrence)}</div></div></button>`).join('')}</div>

      <div class="section-head"><h3>${icon('book')} Recettes familiales</h3><span class="count">${st.recipes.size}/${STARTER_RECIPES.length}</span></div>
      <div class="group">${STARTER_RECIPES.map((r, i) => `<button class="li toggle-li" data-a="tRecipe" data-i="${i}">${tog(st.recipes.has(i))}<div class="li-main"><div class="li-title">${esc(r.name)}</div><div class="li-sub">${icon('clock')} ${r.prepTime} min · ${r.ingredients.length} ingrédients${r.tags.length ? ' · ' + r.tags.join(', ') : ''}</div></div></button>`).join('')}</div>

      <div class="section-head"><h3>${icon('bulb')} Boutons lumières</h3></div>
      <div class="group"><button class="li toggle-li" data-a="tLights">${tog(st.lights)}<div class="li-main"><div class="li-title">4 exemples de boutons</div><div class="li-sub">${STARTER_SHORTCUTS.map((s) => s.name).join(', ')} — à relier à vos raccourcis iPhone</div></div></button></div>`,
    { foot: `<button class="btn primary lg block" data-a="applyStarter" ${ctx.busy ? 'disabled' : ''}>${ctx.busy ? 'Préparation…' : 'Ajouter la sélection'}</button><button class="btn ghost block" data-a="skipStarter">Commencer sans suggestions</button>` });
  },

  install: () => {
    const ios = isIOS();
    return frame(`${hero('phone', 'Sur l’écran d’accueil', 'Installez Foyer comme une vraie app : plein écran, ouverture instantanée, fonctionne hors connexion.')}
      ${isStandalone() ? `<div class="banner">${icon('check')}<div>Foyer est déjà installée sur cet appareil.</div></div>` : `
      <div class="card"><ol class="steps-list">
        ${ios ? `<li><div>Dans Safari, touchez <span class="kbd">${icon('share')} Partager</span> en bas de l’écran.</div></li>
        <li><div>Faites défiler et choisissez <span class="kbd">${icon('plus')} Sur l’écran d’accueil</span>.</div></li>
        <li><div>Touchez <b>Ajouter</b>, puis ouvrez Foyer depuis l’écran d’accueil.</div></li>`
        : `<li><div>Ouvrez le menu du navigateur.</div></li><li><div>Choisissez <b>Installer l’application</b> ou <b>Ajouter à l’écran d’accueil</b>.</div></li>`}
      </ol></div>
      <p class="hint">Dans l’app installée, reconnectez-vous une fois : sur iPhone, Safari et l’écran d’accueil ne partagent pas la session.</p>`}`,
    { foot: `<button class="btn primary lg block" data-a="finish">${isStandalone() ? 'C’est parti' : 'C’est fait'}</button>${isStandalone() ? '' : '<button class="btn ghost block" data-a="finish">Plus tard</button>'}` });
  },

  lost: () => frame(`${hero('users', 'Accès au foyer retiré', 'Vous ne faites plus partie de ce foyer, ou il a été supprimé. Les données de la famille restent chez elle.')}
    <div class="btn-col"><button class="btn primary lg block" data-a="lostNext">Créer ou rejoindre un foyer</button><button class="btn ghost block" data-a="signout">${icon('logout')} Se déconnecter</button></div>`),
};

// ---------- Actions ----------
async function onClick(e) {
  const t = e.target.closest('[data-a]');
  if (!t) return;
  const a = t.dataset.a;
  const st = ctx.starter;
  try {
    switch (a) {
      case 'google': t.disabled = true; await signInGoogle(); break;
      case 'apple': await signInApple(); break;
      case 'resend': ctx.sentTo = null; render(); break;
      case 'copyLink':
        await navigator.clipboard.writeText(location.href);
        toast('Lien copié. Ouvrez Foyer depuis l’écran d’accueil et collez-le.');
        break;
      case 'create': ctx.invite = null; step = 'profile'; render(); break;
      case 'toJoin': ctx.joinError = null; step = 'join'; render(); break;
      case 'back': step = step === 'profile' && ctx.invite ? 'join' : 'household'; render(); break;
      case 'signout': hooks.markSignOut(); await signOut(); break;
      case 'color': {
        ctx.color = t.dataset.id;
        root.querySelectorAll('.color-dot').forEach((b) => { b.classList.toggle('on', b === t); b.setAttribute('aria-pressed', b === t); });
        const name = root.querySelector('[name=name]')?.value || '?';
        root.querySelector('#ob-preview').innerHTML = pill({ name, color: ctx.color }, 'xl');
        break;
      }
      case 'tAisles': st.aisles = !st.aisles; render(); break;
      case 'tCatalog': st.useCatalog = !st.useCatalog; render(); break;
      case 'tLights': st.lights = !st.lights; render(); break;
      case 'tTask': { const i = +t.dataset.i; st.tasks.has(i) ? st.tasks.delete(i) : st.tasks.add(i); render(); break; }
      case 'tRecipe': { const i = +t.dataset.i; st.recipes.has(i) ? st.recipes.delete(i) : st.recipes.add(i); render(); break; }
      case 'editCatalog': editCatalog(); break;
      case 'applyStarter': {
        ctx.busy = true; render();
        await applyStarter({
          aisles: st.aisles ? [...STARTER_AISLES] : [],
          catalog: st.useCatalog ? st.catalog.filter((c) => st.aisles || c.a === OTHER_AISLE.id).map((c) => (st.aisles ? c : { ...c, a: OTHER_AISLE.id })) : [],
          tasks: STARTER_TASKS.filter((_, i) => st.tasks.has(i)),
          recipes: STARTER_RECIPES.filter((_, i) => st.recipes.has(i)),
          shortcuts: st.lights ? STARTER_SHORTCUTS : [],
        });
        ctx.busy = false;
        next('install');
        break;
      }
      case 'skipStarter': next('install'); break;
      case 'finish': setPending(null); step = null; ctx = {}; hooks.showApp(); break;
      case 'lostNext':
        await forgetHousehold(ctx.hid).catch(() => {});
        S.accessLost = false; step = 'household'; render();
        break;
      default: break;
    }
  } catch (err) {
    ctx.busy = false;
    toast(errMsg(err), { kind: 'error' });
    if (step === 'starter' || step === 'profile') render();
    if (a === 'google') t.disabled = false;
  }
}

function next(s) {
  if (s === 'install' && isStandalone()) { setPending(null); step = null; ctx = {}; hooks.showApp(); return; }
  setPending(s); step = s; render(); window.scrollTo(0, 0);
}

async function onSubmit(e) {
  e.preventDefault();
  const f = e.target;
  const data = Object.fromEntries(new FormData(f));
  const btn = f.querySelector('button:not([type=button])') || document.querySelector(`[form="${f.id}"]`);
  if (btn) btn.disabled = true;
  try {
    switch (f.dataset.f) {
      case 'email': {
        const email = data.email.trim();
        await sendLink(email);
        ctx.sentTo = email; render();
        break;
      }
      case 'paste': {
        const link = data.link.trim();
        if (!isEmailLink(link)) { toast('Ce lien n’est pas un lien de connexion Foyer.', { kind: 'error' }); break; }
        await completeLink(ctx.sentTo || storedEmail(), link);
        break;
      }
      case 'confirmLink': {
        await completeLink(data.email.trim());
        history.replaceState(null, '', location.pathname + (sessionStorage.getItem('foyer.pendingInvite') ? `?invite=${sessionStorage.getItem('foyer.pendingInvite')}` : ''));
        step = null;
        break;
      }
      case 'join': {
        const code = cleanCode(data.code);
        ctx.code = code;
        if (code.length < 20) { ctx.joinError = 'Le code complet comporte 20 caractères.'; render(); break; }
        const inv = await lookupInvite(code);
        if (!inv.ok) {
          ctx.joinError = inv.reason === 'expired' ? 'Ce code a expiré. Demandez-en un nouveau à un membre du foyer.' : 'Code inconnu. Vérifiez-le ou demandez un nouveau lien.';
          render(); break;
        }
        ctx.invite = inv; ctx.joinError = null; step = 'profile'; render();
        break;
      }
      case 'profile': {
        ctx.name = data.name.trim();
        if (!ctx.name) break;
        ctx.busy = true;
        if (ctx.invite) {
          setPending('install');
          await joinHousehold(ctx.invite, { memberName: ctx.name, color: ctx.color });
          sessionStorage.removeItem('foyer.pendingInvite');
          if (location.search.includes('invite=')) history.replaceState(null, '', location.pathname + location.hash);
          if (isStandalone()) setPending(null);
        } else {
          ctx.householdName = data.household.trim();
          setPending('starter');
          await createHousehold({ name: ctx.householdName, memberName: ctx.name, color: ctx.color });
        }
        ctx.busy = false;
        break;
      }
      default: break;
    }
  } catch (err) {
    ctx.busy = false;
    if (f.dataset.f === 'profile') setPending(null);
    toast(errMsg(err), { kind: 'error' });
  } finally {
    if (btn && btn.isConnected) btn.disabled = false;
  }
}

function editCatalog() {
  const st = ctx.starter;
  const body = () => STARTER_AISLES.map((a) => {
    const items = st.catalog.filter((c) => c.a === a.id);
    if (!items.length) return '';
    return `<div class="aisle-head">${icon(a.icon)} ${esc(a.name)}<span class="n">${items.length}</span></div>
      <div class="chips wrap">${items.map((c) => `<button class="chip" data-sa="rm" data-n="${esc(c.n)}">${esc(c.n)} ${icon('x')}</button>`).join('')}</div>`;
  }).join('') + `<form class="row mt-l" data-sform="add"><input class="input" name="n" placeholder="Ajouter un article au catalogue"><button class="icon-btn accent" aria-label="Ajouter">${icon('plus')}</button></form>`;
  const s = openSheet({
    title: 'Catalogue suggéré', cls: 'tall', body: body(),
    actions: { rm: (b) => { st.catalog = st.catalog.filter((c) => c.n !== b.dataset.n); s.setBody(body()); } },
    onClose: render,
  });
  s.el.addEventListener('submit', (e) => {
    e.preventDefault();
    const n = new FormData(e.target).get('n').trim();
    if (n) { st.catalog.push({ n, a: 'epicerie' }); s.setBody(body()); }
  });
}

export function unmount() { ac?.abort(); root = null; step = null; }

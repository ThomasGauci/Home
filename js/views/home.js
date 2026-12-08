// Accueil : le tableau de bord du jour, vivant même au premier jour.
import { S, member, shoppers, myPresence } from '../store.js';
import { icon, esc, pill, today, fmtDate, timeAgo, plural, toast } from '../ui.js';
import { mealId, frequentItems } from '../actions.js';
import { bucket, mineFilter, taskRow, doComplete, editTask } from './tasks.js';
import { lightButton, runLight } from './house.js';
import { go } from '../nav.js';
import { sinceText } from './shopping.js';

let root, ac;

export function mount(el) {
  root = el; ac = new AbortController();
  root.addEventListener('click', onClick, { signal: ac.signal });
  update(new Set(['all']));
  // Le message d'accueil change avec l'heure.
  const t = setInterval(() => root && render(), 5 * 60 * 1000);
  ac.signal.addEventListener('abort', () => clearInterval(t));
}
export function unmount() { ac?.abort(); root = null; }
export function update(kinds) {
  if (!root || kinds.size === 1 && kinds.has('sync')) return;
  render();
}

function greeting() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'Bonjour';
  if (h >= 12 && h < 18) return 'Bon après-midi';
  if (h >= 18 && h < 22) return 'Bonsoir';
  return 'Bonne nuit';
}

function storeBanner() {
  if (myPresence()) return `<button class="banner accent store-banner block-btn" data-a="go" data-to="courses">${icon('store')}<div><b>Vous êtes au magasin.</b> Reprendre la liste</div>${icon('chevR', 'sm')}</button>`;
  const o = shoppers();
  if (!o.length) return '';
  return `<button class="banner accent store-banner block-btn" data-a="go" data-to="courses">${icon('store')}<div><b>${esc(o.map((p) => member(p.id).name).join(' et '))} ${o.length > 1 ? 'sont' : 'est'} au magasin</b> ${esc(sinceText(o[0].since))} : il est encore temps d’ajouter ce qui manque.</div>${icon('chevR', 'sm')}</button>`;
}

function render() {
  const t0 = today();
  const name = S.me?.name || '';
  const lunch = S.meals.get(mealId(t0, 'lunch'));
  const dinner = S.meals.get(mealId(t0, 'dinner'));
  const toBuy = S.items.filter((i) => i.status === 'todo');
  const B = bucket(S.tasks.filter(mineFilter));
  const myTasks = [...B.late, ...B.today];
  const houseToday = S.tasks.filter((t) => t.due <= t0).length;
  const favs = S.shortcuts.filter((s) => s.favorite);
  const doneToday = S.doneTasks.filter((t) => t.doneAt && t.doneAt.toDateString() === new Date().toDateString()).length;

  root.innerHTML = `
    <div class="page-head hello"><div><div class="eyebrow">${fmtDate(t0, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
      <h1>${greeting()}${name ? `, ${esc(name)}` : ''}</h1></div>
      <div class="head-actions">${pill(S.me, 'lg')}</div></div>
    ${storeBanner()}

    <div class="today-grid">
      ${mealTile('Midi', 'sun', lunch)}
      ${mealTile('Soir', 'moon', dinner)}
      <button class="tile ${toBuy.length ? '' : 'empty'}" data-a="go" data-to="courses">
        <span class="tile-k">${icon('cart')} Courses</span>
        ${toBuy.length ? `<span class="tile-v big">${toBuy.length}</span><span class="tile-s">${toBuy.length > 1 ? 'articles à acheter' : 'article à acheter'}</span>`
          : `<span class="tile-v">Liste à jour</span><span class="tile-s">${frequentItems(null, 1).length ? 'Ajouter un article fréquent' : 'Rien à acheter'}</span>`}
      </button>
      <button class="tile ${houseToday ? '' : 'empty'}" data-a="go" data-to="taches">
        <span class="tile-k">${icon('tasks')} Foyer</span>
        ${houseToday ? `<span class="tile-v big">${houseToday}</span><span class="tile-s">${houseToday > 1 ? 'tâches pour aujourd’hui' : 'tâche pour aujourd’hui'}</span>`
          : `<span class="tile-v">Tout est fait</span><span class="tile-s">${doneToday ? `${plural(doneToday, 'tâche terminée', 'tâches terminées')} aujourd’hui` : 'Profitez-en'}</span>`}
      </button>
    </div>

    <div class="section-head"><h3>${icon('check')} Mes tâches du jour ${myTasks.length ? `<span class="count">${myTasks.length}</span>` : ''}</h3>
      <button class="link-btn" data-a="go" data-to="taches">Tout voir</button></div>
    ${myTasks.length ? `<div class="group">${myTasks.slice(0, 6).map((t) => taskRow(t)).join('')}</div>
      ${myTasks.length > 6 ? `<button class="btn sm block" data-a="go" data-to="taches">${plural(myTasks.length - 6, 'autre tâche', 'autres tâches')}</button>` : ''}`
      : `<div class="card tight row"><span class="li-ic" style="color:var(--ok)">${icon('check')}</span><div class="grow"><b>Rien pour vous aujourd’hui.</b><div class="hint">${B.week.length ? `${plural(B.week.length, 'tâche', 'tâches')} plus tard cette semaine.` : 'Une idée de tâche pour la maison ?'}</div></div>
        <button class="btn sm soft" data-a="newTask">${icon('plus')} Tâche</button></div>`}

    <div class="section-head"><h3>${icon('bulb')} Lumières</h3><button class="link-btn" data-a="go" data-to="maison">${favs.length ? 'Tous les boutons' : 'Configurer'}</button></div>
    ${favs.length ? `<div class="lights compact">${favs.slice(0, 4).map((s) => lightButton(s, { compact: true })).join('')}</div>`
      : `<button class="card tight row" data-a="go" data-to="maison" style="width:100%"><span class="li-ic">${icon('bulb')}</span><div class="grow" style="text-align:left"><b>Vos lumières Hue en un toucher</b><div class="hint">Créez des boutons reliés à vos raccourcis iPhone.</div></div>${icon('chevR', 'sm')}</button>`}

    <div class="section-head"><h3>${icon('heart')} Dans la maison</h3></div>
    ${activity()}`;
}

function mealTile(label, ic, m) {
  const r = m?.recipeId && S.recipes.find((x) => x.id === m.recipeId);
  return `<button class="tile ${m ? '' : 'empty'}" data-a="go" data-to="menus">
    <span class="tile-k">${icon(ic)} ${label}</span>
    ${m ? `<span class="tile-v">${esc(m.title)}</span><span class="tile-s">${r?.prepTime ? `${r.prepTime} min · ` : ''}${m.servings ? `${m.servings} pers.` : ''}</span>`
      : `<span class="tile-v">Rien de prévu</span><span class="tile-s" style="color:var(--accent-text)">Choisir un plat</span>`}
  </button>`;
}

function activity() {
  if (!S.activity.length) {
    return `<div class="card tight"><p class="muted small">Ici s’afficheront les nouvelles de la maison : « ${esc(S.me?.name || 'Julie')} a ajouté du lait », « une tâche terminée »… Invitez la famille depuis l’onglet Maison.</p></div>`;
  }
  return `<div class="group activity">${S.activity.slice(0, 8).map((a) => {
    const m = member(a.by);
    return `<div class="li ${S.fresh.has(a.id) ? 'fresh' : ''}">${pill(m, 'sm')}<div class="li-main"><div class="li-title">${esc(a.text)}</div><div class="li-sub">${timeAgo(a.at)}</div></div></div>`;
  }).join('')}</div>`;
}

async function onClick(e) {
  const t = e.target.closest('[data-a]');
  if (!t || !root.contains(t)) return;
  switch (t.dataset.a) {
    case 'go': go(t.dataset.to); break;
    case 'done': await doComplete(S.tasks.find((x) => x.id === t.dataset.id), t); break;
    case 'edit': editTask(S.tasks.find((x) => x.id === t.dataset.id)); break;
    case 'newTask': editTask(null, { assignee: S.uid }); break;
    case 'run': runLight(S.shortcuts.find((s) => s.id === t.dataset.id), t); break;
    default: break;
  }
  void toast;
}

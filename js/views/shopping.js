// Courses : liste partagée en temps réel, rangée par rayon dans l'ordre du magasin.
import { S, member, defaultList, aisle as aisleById } from '../store.js';
import { icon, esc, pill, toast, errMsg, openSheet, confirmSheet, promptSheet, fmtQty, parseNum, haptic, plural } from '../ui.js';
import {
  addItem, updateItem, deleteItem, setItemStatus, clearCart, suggestions, frequentItems, guessAisle,
  saveAisles, addAisle, restoreStarterAisles, addList, renameList, deleteList, setDefaultList,
} from '../actions.js';
import { STARTER_CATALOG, OTHER_AISLE } from '../seed.js';
import { go } from '../nav.js';

let root, ac, listId = null;
const UNITS = ['', 'g', 'kg', 'ml', 'cl', 'L', 'pièce(s)', 'paquet(s)', 'boîte(s)', 'bouteille(s)', 'botte(s)'];

const currentList = () => S.lists.find((l) => l.id === listId) || defaultList();

export function mount(el) {
  root = el; ac = new AbortController();
  listId = sessionStorage.getItem('foyer.list') || null;
  root.innerHTML = `
    <div id="sh-head"></div>
    <form class="addbar" id="sh-add" autocomplete="off">
      <div class="addbar-box">${icon('plus')}
        <label class="vh" for="sh-input">Ajouter un article</label>
        <input id="sh-input" name="q" placeholder="Ajouter un article…" enterkeyhint="done" autocapitalize="sentences" maxlength="80">
        <button class="icon-btn accent sm" aria-label="Ajouter">${icon('plus')}</button>
      </div>
      <div class="suggest" id="sh-suggest" hidden></div>
    </form>
    <div id="sh-body"></div>`;
  const input = root.querySelector('#sh-input');
  input.addEventListener('input', renderSuggest, { signal: ac.signal });
  input.addEventListener('blur', () => setTimeout(() => { root?.querySelector('#sh-suggest')?.setAttribute('hidden', ''); }, 180), { signal: ac.signal });
  root.querySelector('#sh-add').addEventListener('submit', onAdd, { signal: ac.signal });
  root.addEventListener('click', onClick, { signal: ac.signal });
  update(new Set(['all']));
}
export function unmount() { ac?.abort(); root = null; }

export function update(kinds) {
  if (!root) return;
  if (!['all', 'route', 'items', 'lists', 'aisles', 'history', 'catalog', 'members'].some((k) => kinds.has(k))) return;
  renderHead();
  renderBody();
}

function renderHead() {
  const list = currentList();
  const todo = S.items.filter((i) => i.listId === list?.id && i.status === 'todo').length;
  root.querySelector('#sh-head').innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow">${todo ? plural(todo, 'article à acheter', 'articles à acheter') : 'Tout est acheté'}</div><h1>Courses</h1></div>
      <div class="head-actions"><button class="icon-btn" data-a="settings" aria-label="Rayons et listes">${icon('sliders')}</button></div>
    </div>
    ${S.lists.length > 1 ? `<div class="chips scroll" role="tablist" style="margin-bottom:12px">${S.lists.map((l) => {
      const n = S.items.filter((i) => i.listId === l.id && i.status === 'todo').length;
      return `<button class="chip ${l.id === list?.id ? 'on' : ''}" role="tab" aria-selected="${l.id === list?.id}" data-a="list" data-id="${l.id}">${esc(l.name)}${n ? ` · ${n}` : ''}</button>`;
    }).join('')}<button class="chip add" data-a="newList">${icon('plus')} Liste</button></div>` : ''}`;
}

function itemRow(it) {
  const by = member(it.addedBy);
  const meta = [];
  if (it.note) meta.push(`<span>${icon('note')} ${esc(it.note)}</span>`);
  if (it.sources?.length) meta.push(`<span>${icon('book')} ${esc(it.sources.map((s) => s.name).join(', '))}</span>`);
  if (it.status === 'cart' && it.checkedBy && it.checkedBy !== S.uid) meta.push(`par ${esc(member(it.checkedBy)?.name || '…')}`);
  const q = fmtQty(it.qty, it.unit);
  return `<div class="li ${it.status === 'cart' ? 'done' : ''} ${S.fresh.has(it.id) ? 'fresh' : ''}" data-id="${it.id}">
    <button class="check ${it.status === 'cart' ? 'on' : ''}" data-a="toggle" data-id="${it.id}" aria-label="${it.status === 'cart' ? 'Remettre dans la liste' : 'Mettre dans le panier'} : ${esc(it.name)}"><i>${icon('check')}</i></button>
    <button class="li-main" data-a="edit" data-id="${it.id}" style="background:none;border:0;padding:0;text-align:left;min-height:40px">
      <div class="li-title">${esc(it.name)}</div>${meta.length ? `<div class="li-sub">${meta.join(' · ')}</div>` : ''}
    </button>
    ${q ? `<span class="qty-badge">${esc(q)}</span>` : ''}
    ${by ? pill(by, 'sm') : ''}
  </div>`;
}

function renderBody() {
  const list = currentList();
  const body = root.querySelector('#sh-body');
  if (!S.loaded.has('items') || !list) { body.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>'; return; }
  const items = S.items.filter((i) => i.listId === list.id);
  const todo = items.filter((i) => i.status === 'todo');
  const cart = items.filter((i) => i.status === 'cart').sort((a, b) => (b.checkedAt || 0) - (a.checkedAt || 0));
  const freq = frequentItems(list.id, 10);
  let html = '';

  // Articles fréquents : en haut, ajout en un toucher
  if (freq.length && todo.length) {
    html += `<div class="label" style="margin:4px 2px 8px">Articles fréquents</div>
      <div class="chips scroll">${freq.map((h) => `<button class="chip add" data-a="quick" data-n="${esc(h.name)}" data-aisle="${esc(h.aisleId)}">${icon('plus')} ${esc(h.name)}</button>`).join('')}</div>`;
  }

  if (!todo.length) {
    html += emptyState(list, freq, cart.length);
  } else {
    const order = [...S.aisles];
    const known = new Set(order.map((a) => a.id));
    const groups = new Map(order.map((a) => [a.id, []]));
    for (const it of todo) {
      const k = known.has(it.aisleId) ? it.aisleId : OTHER_AISLE.id;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(it);
    }
    for (const [aid, its] of groups) {
      if (!its.length) continue;
      const a = aisleById(aid) || OTHER_AISLE;
      its.sort((x, y) => x.name.localeCompare(y.name, 'fr'));
      html += `<div class="aisle-head">${icon(a.icon || 'tag')} ${esc(a.name)}<span class="n">${its.length}</span></div>
        <div class="group">${its.map(itemRow).join('')}</div>`;
    }
  }

  if (cart.length) {
    html += `<div class="section-head"><h3>${icon('cart')} Dans le panier <span class="count">${cart.length}</span></h3>
        <button class="btn sm soft" data-a="clearCart">${icon('check')} Vider le panier</button></div>
      <div class="group cart-sec">${cart.map(itemRow).join('')}</div>
      <p class="hint center">« Vider le panier » termine les courses : les articles cochés quittent la liste.</p>`;
  }
  body.innerHTML = html;
}

function emptyState(list, freq, cartCount) {
  const pool = freq.length ? freq.map((h) => ({ n: h.name, a: h.aisleId })) : (S.catalog.length ? S.catalog : STARTER_CATALOG).filter((_, i) => i % 9 === 0).slice(0, 10);
  const hasMeals = [...S.meals.values()].some((m) => m.recipeId);
  return `<div class="card empty pop">
    <div class="e-ic">${icon(cartCount ? 'check' : 'basket')}</div>
    <h3>${cartCount ? 'Tout est dans le panier' : `La liste « ${esc(list.name)} » est vide`}</h3>
    <p>${cartCount ? 'Videz le panier en sortant du magasin pour terminer les courses.' : 'Tapez un article ci-dessus, ou ajoutez-en un en un toucher :'}</p>
    <div class="label" style="margin-bottom:8px">${freq.length ? 'Articles fréquents' : 'Suggestions'}</div>
    <div class="chips wrap">${pool.map((c) => `<button class="chip add" data-a="quick" data-n="${esc(c.n)}" data-aisle="${esc(c.a)}">${icon('plus')} ${esc(c.n)}</button>`).join('')}</div>
    ${hasMeals ? `<button class="btn soft block mt" data-a="toMenus">${icon('menus')} Ajouter les ingrédients des menus</button>` : ''}
  </div>`;
}

function renderSuggest() {
  const box = root.querySelector('#sh-suggest');
  const q = root.querySelector('#sh-input').value;
  const parsed = parseEntry(q);
  const list = suggestions(parsed.name, currentList()?.id);
  if (!q.trim() || !list.length) { box.hidden = true; return; }
  box.innerHTML = list.map((s) => {
    const a = aisleById(s.aisleId);
    return `<button type="button" class="li" data-a="pick" data-n="${esc(s.name)}" data-aisle="${esc(s.aisleId)}">
      <span class="li-ic">${icon(a?.icon || 'tag')}</span>
      <div class="li-main"><div class="li-title">${esc(s.name)}${parsed.qty != null ? ` <span class="dim">· ${esc(fmtQty(parsed.qty, parsed.unit))}</span>` : ''}</div><div class="li-sub">${esc(a?.name || 'Autres')}${s.from === 'history' ? ' · déjà acheté' : ''}</div></div>
      ${icon('plus', 'sm')}</button>`;
  }).join('');
  box.hidden = false;
}

/** « 2 kg pommes », « pommes 2kg », « 6 œufs » → quantité, unité, nom. */
export function parseEntry(raw) {
  const s = raw.trim();
  const U = '(kg|g|l|cl|ml|x)';
  let m = s.match(new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*${U}?\\s+(.+)$`, 'i'));
  if (m) return { qty: parseNum(m[1]), unit: unitOf(m[2]), name: m[3] };
  m = s.match(new RegExp(`^(.+?)\\s+(\\d+(?:[.,]\\d+)?)\\s*${U}?$`, 'i'));
  if (m) return { qty: parseNum(m[2]), unit: unitOf(m[3]), name: m[1] };
  return { qty: null, unit: '', name: s };
}
const unitOf = (u) => (!u || u.toLowerCase() === 'x' ? '' : (u.toLowerCase() === 'l' ? 'L' : u.toLowerCase()));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

async function onAdd(e) {
  e.preventDefault();
  const input = root.querySelector('#sh-input');
  const p = parseEntry(input.value);
  if (!p.name.trim()) return;
  input.value = '';
  root.querySelector('#sh-suggest').hidden = true;
  await doAdd({ name: cap(p.name.trim()), qty: p.qty, unit: p.unit });
  input.focus({ preventScroll: true });
}

async function doAdd(data) {
  try {
    haptic();
    await addItem({ ...data, listId: currentList()?.id });
  } catch (err) { toast(errMsg(err), { kind: 'error' }); }
}

async function onClick(e) {
  const t = e.target.closest('[data-a]');
  if (!t || !root.contains(t)) return;
  const id = t.dataset.id;
  switch (t.dataset.a) {
    case 'pick': {
      e.preventDefault();
      const input = root.querySelector('#sh-input');
      const p = parseEntry(input.value);
      input.value = ''; root.querySelector('#sh-suggest').hidden = true;
      await doAdd({ name: t.dataset.n, aisleId: t.dataset.aisle, qty: p.qty, unit: p.unit });
      input.focus({ preventScroll: true });
      break;
    }
    case 'quick': t.disabled = true; await doAdd({ name: t.dataset.n, aisleId: t.dataset.aisle || undefined }); break;
    case 'toggle': {
      const it = S.items.find((i) => i.id === id); if (!it) return;
      const to = it.status === 'cart' ? 'todo' : 'cart';
      haptic();
      t.classList.toggle('on', to === 'cart');
      try {
        const r = await setItemStatus(it, to);
        if (r === 'same' && to === 'cart') toast(`${it.name} : déjà dans le panier de ${member(S.items.find((i) => i.id === id)?.checkedBy)?.name || 'quelqu’un'}.`);
        else if (to === 'cart') toast(`${it.name} dans le panier`, { action: 'Annuler', onAction: () => setItemStatus({ ...it, status: 'cart' }, 'todo').catch(() => {}) });
      } catch (err) { toast(errMsg(err), { kind: 'error' }); }
      break;
    }
    case 'edit': editItem(S.items.find((i) => i.id === id)); break;
    case 'clearCart': {
      const n = S.items.filter((i) => i.listId === currentList()?.id && i.status === 'cart').length;
      if (!(await confirmSheet({ title: 'Terminer les courses ?', message: `${plural(n, 'article coché quitte', 'articles cochés quittent')} la liste. Les articles restés à acheter sont conservés.`, ok: 'Vider le panier' }))) return;
      try { await clearCart(currentList().id); toast('Courses terminées. Merci !'); } catch (err) { toast(errMsg(err), { kind: 'error' }); }
      break;
    }
    case 'list': listId = id; sessionStorage.setItem('foyer.list', id); update(new Set(['all'])); break;
    case 'newList': newListSheet(); break;
    case 'settings': settingsSheet(); break;
    case 'toMenus': go('menus'); break;
    default: break;
  }
}

function editItem(it) {
  if (!it) return;
  const by = member(it.addedBy);
  const s = openSheet({
    title: it.name,
    body: `<form id="ei">
      <label class="field"><span>Article</span><input class="input" name="name" value="${esc(it.name)}" maxlength="80" required></label>
      <div class="field-row">
        <label class="field"><span>Quantité</span><input class="input" name="qty" value="${it.qty ?? ''}" inputmode="decimal" placeholder="Facultatif"></label>
        <label class="field"><span>Unité</span><select class="input" name="unit">${[...new Set([...UNITS, it.unit || ''])].map((u) => `<option value="${esc(u)}" ${u === (it.unit || '') ? 'selected' : ''}>${u || '—'}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>Rayon</span><select class="input" name="aisleId">${S.aisles.map((a) => `<option value="${a.id}" ${a.id === it.aisleId ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
      ${S.lists.length > 1 ? `<label class="field"><span>Liste</span><select class="input" name="listId">${S.lists.map((l) => `<option value="${l.id}" ${l.id === it.listId ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>` : ''}
      <label class="field"><span>Note</span><input class="input" name="note" value="${esc(it.note || '')}" maxlength="200" placeholder="Marque, taille, bio…"></label>
      <p class="hint row">${pill(by, 'sm')} Ajouté par ${esc(by?.name || 'un membre')}${it.sources?.length ? ` · pour ${esc(it.sources.map((x) => x.name).join(', '))}` : ''}</p>
    </form>`,
    footer: `<div class="row2"><button class="btn danger" data-sa="del">${icon('trash')} Retirer</button><button class="btn primary" data-sa="save">Enregistrer</button></div>`,
    actions: {
      save: async () => {
        const f = Object.fromEntries(new FormData(s.$('#ei')));
        if (!f.name.trim()) return;
        try {
          await updateItem(it.id, { name: f.name.trim(), qty: parseNum(f.qty), unit: f.unit, aisleId: f.aisleId, note: f.note, ...(f.listId ? { listId: f.listId } : {}) });
          s.close();
        } catch (err) { toast(errMsg(err), { kind: 'error' }); }
      },
      del: async () => {
        s.close();
        try {
          await deleteItem(it.id);
          toast(`${it.name} retiré`, { action: 'Annuler', onAction: () => addItem({ name: it.name, qty: it.qty, unit: it.unit, note: it.note, aisleId: it.aisleId, listId: it.listId, sources: it.sources || [] }, { log: false }) });
        } catch (err) { toast(errMsg(err), { kind: 'error' }); }
      },
    },
  });
  s.$('#ei').addEventListener('submit', (e) => { e.preventDefault(); s.$('[data-sa=save]').click(); });
}

function newListSheet() {
  const s = openSheet({
    title: 'Nouvelle liste',
    body: `<form id="nl"><label class="field"><span>Nom</span><input class="input" name="name" placeholder="Pharmacie, Marché, Bricolage…" maxlength="40" required></label>
      <div class="chips wrap">${['Pharmacie', 'Marché', 'Bricolage', 'Drive'].map((n) => `<button type="button" class="chip" data-sa="fill" data-n="${n}">${n}</button>`).join('')}</div></form>`,
    footer: `<button class="btn primary block" data-sa="ok">Créer la liste</button>`,
    actions: {
      fill: (b) => { s.$('[name=name]').value = b.dataset.n; },
      ok: async () => {
        const name = s.$('[name=name]').value.trim(); if (!name) return;
        try { const id = await addList(name); listId = id; sessionStorage.setItem('foyer.list', id); s.close(); update(new Set(['all'])); } catch (err) { toast(errMsg(err), { kind: 'error' }); }
      },
    },
  });
  s.$('#nl').addEventListener('submit', (e) => { e.preventDefault(); s.$('[data-sa=ok]').click(); });
}

function settingsSheet() {
  let order = S.aisles.filter((a) => a.id !== OTHER_AISLE.id).map((a) => ({ ...a }));
  const other = S.aisles.find((a) => a.id === OTHER_AISLE.id);
  const body = () => `
    <div class="label" style="margin:0 2px 8px">Ordre des rayons dans votre magasin</div>
    ${order.length ? '' : `<div class="banner">${icon('info')}<div>Aucun rayon. <button class="link-btn" data-sa="starter">Ajouter les rayons suggérés</button></div></div>`}
    <div class="group">${order.map((a, i) => `<div class="li"><span class="li-ic">${icon(a.icon || 'tag')}</span>
      <div class="li-main"><input class="input" style="min-height:40px" data-i="${i}" value="${esc(a.name)}" maxlength="40" aria-label="Nom du rayon"></div>
      <button class="icon-btn sm ghost" data-sa="up" data-i="${i}" aria-label="Monter" ${i ? '' : 'disabled'}>${icon('up')}</button>
      <button class="icon-btn sm ghost" data-sa="down" data-i="${i}" aria-label="Descendre" ${i < order.length - 1 ? '' : 'disabled'}>${icon('down')}</button></div>`).join('')}
      ${other ? `<div class="li"><span class="li-ic">${icon('tag')}</span><div class="li-main"><div class="li-title">${esc(other.name)}</div><div class="li-sub">Toujours en dernier</div></div></div>` : ''}</div>
    <form class="row" data-sform="aisle"><input class="input" name="n" placeholder="Nouveau rayon" maxlength="40"><button class="icon-btn accent" aria-label="Ajouter le rayon">${icon('plus')}</button></form>
    <div class="section-head"><h3>Listes</h3></div>
    <div class="group">${S.lists.map((l) => `<div class="li"><span class="li-ic">${icon('list')}</span>
      <div class="li-main"><div class="li-title">${esc(l.name)}</div><div class="li-sub">${l.isDefault ? 'Liste principale' : `<button class="link-btn" style="min-height:0;padding:0" data-sa="def" data-id="${l.id}">Définir comme principale</button>`}</div></div>
      <button class="icon-btn sm ghost" data-sa="ren" data-id="${l.id}" aria-label="Renommer">${icon('edit')}</button>
      ${l.isDefault ? '' : `<button class="icon-btn sm ghost" data-sa="delList" data-id="${l.id}" aria-label="Supprimer">${icon('trash')}</button>`}</div>`).join('')}</div>
    <button class="btn block" data-sa="newList">${icon('plus')} Nouvelle liste</button>`;
  const readNames = () => s.$$('input[data-i]').forEach((inp) => { order[+inp.dataset.i].name = inp.value; });
  const s = openSheet({
    title: 'Rayons et listes', cls: 'tall', body: body(),
    footer: `<button class="btn primary block" data-sa="save">Enregistrer l’ordre des rayons</button>`,
    actions: {
      up: (b) => { readNames(); const i = +b.dataset.i; [order[i - 1], order[i]] = [order[i], order[i - 1]]; s.setBody(body()); },
      down: (b) => { readNames(); const i = +b.dataset.i; [order[i + 1], order[i]] = [order[i], order[i + 1]]; s.setBody(body()); },
      starter: async () => { await restoreStarterAisles(); s.close(); },
      save: async () => { readNames(); try { await saveAisles([...order, ...(other ? [other] : [])]); toast('Ordre des rayons enregistré'); s.close(); } catch (err) { toast(errMsg(err), { kind: 'error' }); } },
      def: async (b) => { await setDefaultList(b.dataset.id); s.close(); },
      ren: async (b) => {
        const l = S.lists.find((x) => x.id === b.dataset.id);
        const name = await promptSheet({ title: 'Renommer la liste', label: 'Nom de la liste', value: l.name, maxlength: 40 });
        if (name) { await renameList(l.id, name); s.close(); }
      },
      delList: async (b) => {
        const l = S.lists.find((x) => x.id === b.dataset.id);
        if (!(await confirmSheet({ title: `Supprimer « ${l.name} » ?`, message: 'La liste et ses articles seront supprimés pour toute la famille.', ok: 'Supprimer', danger: true }))) return;
        await deleteList(l.id); if (listId === l.id) { listId = null; sessionStorage.removeItem('foyer.list'); }
        s.close();
      },
      newList: () => { s.close(); newListSheet(); },
    },
  });
  s.el.addEventListener('submit', async (e) => {
    e.preventDefault();
    const n = new FormData(e.target).get('n')?.trim();
    if (n) { await addAisle(n); toast(`Rayon « ${n} » ajouté`); s.close(); settingsSheet(); }
  });
}

export { guessAisle };

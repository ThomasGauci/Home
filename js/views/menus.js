// Menus : planning de la semaine (midi et soir), recettes, idées, ingrédients vers les courses.
import { S, watchMeals, defaultList, member } from '../store.js';
import { icon, esc, toast, errMsg, openSheet, confirmSheet, today, addDays, weekStart, fmtDate, parseNum, fmtQty, plural, normalize, reducedMotion } from '../ui.js';
import { setMeal, clearMeal, moveMeal, mealId, weekIngredients, sendIngredients, describeIngredient, saveRecipe, deleteRecipe, ideas, guessAisle } from '../actions.js';
import { STARTER_RECIPES } from '../seed.js';
import { parseLine, recipeFromText } from '../parse.js';
import { server, callServer } from '../firebase.js';
import { go } from '../nav.js';

let root, ac;
let tab = 'plan';
let ws = weekStart(today());
const SLOTS = [['lunch', 'Midi'], ['dinner', 'Soir']];
const TAGS = ['rapide', 'végétarien', 'enfants', 'week-end', 'fête', 'classique', 'batch cooking'];

export function mount(el) {
  root = el; ac = new AbortController();
  root.addEventListener('click', onClick, { signal: ac.signal });
  setupDrag();
  update(new Set(['all']));
}
export function unmount() { ac?.abort(); root = null; }
export function update(kinds) {
  if (!root || !['all', 'route', 'meals', 'recipes', 'lists'].some((k) => kinds.has(k))) return;
  render();
}

function weekLabel() {
  const end = addDays(ws, 6);
  const cur = weekStart(today());
  const rel = ws === cur ? 'Cette semaine' : ws === addDays(cur, 7) ? 'Semaine prochaine' : ws === addDays(cur, -7) ? 'Semaine dernière' : `Semaine du ${fmtDate(ws, { day: 'numeric', month: 'long' })}`;
  return { rel, range: `${fmtDate(ws, { day: 'numeric', month: 'short' })} – ${fmtDate(end, { day: 'numeric', month: 'short' })}` };
}

function render() {
  const { rel, range } = weekLabel();
  root.innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow">${tab === 'plan' ? esc(rel) : plural(S.recipes.length, 'recette', 'recettes')}</div><h1>Menus</h1></div>
      <div class="head-actions"><button class="icon-btn accent" data-a="newRecipe" aria-label="Nouvelle recette">${icon('plus')}</button></div>
    </div>
    <div class="seg" role="tablist">${[['plan', 'Planning'], ['recipes', 'Recettes'], ['ideas', 'Idées']].map(([k, l]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-a="tab" data-t="${k}">${l}</button>`).join('')}</div>
    ${tab === 'plan' ? plan(rel, range) : tab === 'recipes' ? recipes() : ideasView()}`;
}

function plan(rel, range) {
  const cur = weekStart(today());
  let filled = 0;
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(ws, i);
    const isToday = date === today();
    return `<div class="card day ${isToday ? 'today' : ''}">
      <div class="day-head"><h4>${fmtDate(date, { weekday: 'long', day: 'numeric' })}</h4>${isToday ? '<span class="now">Aujourd’hui</span>' : ''}</div>
      <div class="slots">${SLOTS.map(([slot, label]) => {
        const m = S.meals.get(mealId(date, slot));
        if (m) filled++;
        const r = m?.recipeId && S.recipes.find((x) => x.id === m.recipeId);
        return m ? `<button class="slot filled ${S.fresh.has(m.id) ? 'fresh' : ''}" data-a="slot" data-id="${mealId(date, slot)}" data-drag="${mealId(date, slot)}">
            <span class="s-k">${label}</span><span class="s-v">${esc(m.title)}</span>${r ? `<span class="small dim">${m.servings || r.servings} pers.</span>` : ''}</button>`
          : `<button class="slot empty" data-a="slot" data-id="${mealId(date, slot)}" data-drop="1"><span class="s-k">${label}</span><span class="s-v">${icon('plus')} Choisir</span></button>`;
      }).join('')}</div></div>`;
  }).join('');
  const ing = weekIngredients(ws);
  return `<div class="week-nav">
      <button class="icon-btn" data-a="prev" aria-label="Semaine précédente">${icon('chevL')}</button>
      <div class="wk">${esc(range)}<small>${filled ? `${filled} repas prévu${filled > 1 ? 's' : ''}` : 'Rien de prévu'}</small></div>
      <button class="icon-btn" data-a="next" aria-label="Semaine suivante">${icon('chevR')}</button>
    </div>
    ${ws !== cur ? `<button class="btn sm block" style="margin-bottom:12px" data-a="thisWeek">Revenir à cette semaine</button>` : ''}
    ${!filled && S.recipes.length ? `<div class="suggestion-note">${icon('sparkle')}<div>Touchez un créneau pour choisir une recette. Maintenez un plat puis glissez-le pour le déplacer.</div></div>` : ''}
    ${days}
    <button class="btn ${ing.length ? 'primary' : ''} lg block mt" data-a="toShop" ${ing.length ? '' : 'disabled'}>${icon('cart')} Ajouter les ingrédients de la semaine aux courses</button>
    <p class="hint center mt">${ing.length ? `${plural(ing.length, 'ingrédient', 'ingrédients')} regroupés, quantités ajustées aux portions.` : 'Choisissez des recettes pour remplir la liste automatiquement.'}</p>`;
}

function recipeRow(r) {
  return `<button class="li" data-a="recipe" data-id="${r.id}">
    <span class="li-ic">${icon(r.tags?.includes('végétarien') ? 'leaf' : r.tags?.includes('rapide') ? 'bolt' : 'utensils')}</span>
    <div class="li-main"><div class="li-title">${esc(r.name)}</div>
      <div class="li-sub">${r.prepTime ? `${icon('clock')} ${r.prepTime} min · ` : ''}${r.servings} pers. · ${plural(r.ingredients?.length || 0, 'ingrédient', 'ingrédients')}${r.tags?.length ? ' · ' + esc(r.tags.join(', ')) : ''}</div></div>
    ${icon('chevR', 'sm')}</button>`;
}

function recipes() {
  const names = new Set(S.recipes.map((r) => normalize(r.name)));
  const sugg = STARTER_RECIPES.filter((r) => !names.has(normalize(r.name)));
  if (!S.recipes.length) {
    return `<div class="card empty pop"><div class="e-ic">${icon('book')}</div><h3>Pas encore de recettes</h3>
      <p>Ajoutez les plats de la famille, ou partez d’une recette suggérée :</p>
      <div class="chips wrap">${sugg.slice(0, 8).map((r) => `<button class="chip add" data-a="addSuggested" data-n="${esc(r.name)}">${icon('plus')} ${esc(r.name)}</button>`).join('')}</div>
      <button class="btn primary block mt" data-a="newRecipe">${icon('plus')} Nouvelle recette</button></div>`;
  }
  return `<div class="group">${S.recipes.map(recipeRow).join('')}</div>
    ${sugg.length ? `<div class="section-head"><h3>${icon('sparkle')} Ajouter une recette suggérée</h3></div>
      <div class="chips wrap">${sugg.map((r) => `<button class="chip add" data-a="addSuggested" data-n="${esc(r.name)}">${icon('plus')} ${esc(r.name)}</button>`).join('')}</div>` : ''}`;
}

function ideasView() {
  const list = ideas(8);
  if (!S.recipes.length) return recipes();
  return `<p class="muted" style="margin:0 2px 12px">Des recettes que vous n’avez pas cuisinées depuis un moment.</p>
    ${list.length ? `<div class="group">${list.map(({ r, age }) => `<div class="li">
      <span class="li-ic">${icon('sparkle')}</span>
      <button class="li-main" data-a="recipe" data-id="${r.id}" style="background:none;border:0;padding:0;text-align:left"><div class="li-title">${esc(r.name)}</div>
        <div class="li-sub">${age > 999 ? 'Jamais planifiée' : `Il y a ${Math.round(age)} jours`}${r.prepTime ? ` · ${r.prepTime} min` : ''}</div></button>
      <button class="btn sm soft" data-a="planRecipe" data-id="${r.id}">Planifier</button></div>`).join('')}</div>`
    : `<div class="card empty"><div class="e-ic">${icon('check')}</div><h3>Tout a été cuisiné récemment</h3><p>Bravo pour la variété ! Ajoutez une recette pour élargir les idées.</p></div>`}`;
}

async function onClick(e) {
  if (dragState?.active) return;
  const t = e.target.closest('[data-a]');
  if (!t || !root.contains(t)) return;
  const id = t.dataset.id;
  switch (t.dataset.a) {
    case 'tab': tab = t.dataset.t; render(); break;
    case 'prev': ws = addDays(ws, -7); watchMeals(ws); render(); break;
    case 'next': ws = addDays(ws, 7); watchMeals(ws); render(); break;
    case 'thisWeek': ws = weekStart(today()); watchMeals(ws); render(); break;
    case 'slot': {
      if (dragJustEnded) return;
      const [date, slot] = id.split('_');
      const m = S.meals.get(id);
      if (m) mealSheet(m); else pickRecipe(date, slot);
      break;
    }
    case 'toShop': shopSheet(); break;
    case 'newRecipe': editRecipe(null); break;
    case 'recipe': recipeSheet(S.recipes.find((r) => r.id === id)); break;
    case 'addSuggested': {
      const r = STARTER_RECIPES.find((x) => x.name === t.dataset.n);
      t.disabled = true;
      try { await saveRecipe({ ...r, source: 'suggestion' }); toast(`« ${r.name} » ajoutée aux recettes`); } catch (err) { toast(errMsg(err), { kind: 'error' }); }
      break;
    }
    case 'planRecipe': planRecipeSheet(S.recipes.find((r) => r.id === id)); break;
    default: break;
  }
}

// ---------- Choisir un plat ----------
function pickRecipe(date, slot) {
  const label = `${fmtDate(date, { weekday: 'long', day: 'numeric' })} · ${slot === 'lunch' ? 'midi' : 'soir'}`;
  let q = '';
  const idea = new Set(ideas(4).map((x) => x.r.id));
  const body = () => {
    const n = normalize(q);
    const list = S.recipes.filter((r) => !n || normalize(r.name).includes(n));
    return `<div class="group">${list.map((r) => `<button class="li" data-sa="choose" data-id="${r.id}"><span class="li-ic">${icon(idea.has(r.id) ? 'sparkle' : 'utensils')}</span>
        <div class="li-main"><div class="li-title">${esc(r.name)}</div><div class="li-sub">${idea.has(r.id) ? 'Idée · pas cuisinée récemment · ' : ''}${r.prepTime ? `${r.prepTime} min` : ''}</div></div></button>`).join('')
      || `<div class="li"><div class="li-main"><div class="li-title dim">Aucune recette « ${esc(q)} »</div></div></div>`}</div>
      ${q.trim() ? `<button class="btn block" data-sa="free">${icon('edit')} Noter « ${esc(q.trim())} » sans recette</button>` : `<p class="hint">Plat sans recette (restes, resto…) : tapez son nom.</p>`}`;
  };
  const s = openSheet({
    title: label.charAt(0).toUpperCase() + label.slice(1), cls: 'tall',
    body: `<div class="search addbar-box" style="margin-bottom:12px">${icon('search')}<input id="pk-q" placeholder="Chercher ou noter un plat" maxlength="80" style="flex:1;border:0;background:none;outline:none;min-height:44px;font-size:17px"></div><div id="pk-list">${body()}</div>`,
    actions: {
      choose: async (b) => { const r = S.recipes.find((x) => x.id === b.dataset.id); s.close(); try { await setMeal(date, slot, { recipe: r }); } catch (err) { toast(errMsg(err), { kind: 'error' }); } },
      free: async () => { s.close(); try { await setMeal(date, slot, { title: q.trim() }); } catch (err) { toast(errMsg(err), { kind: 'error' }); } },
    },
  });
  s.$('#pk-q').addEventListener('input', (e) => { q = e.target.value; s.$('#pk-list').innerHTML = body(); });
}

function mealSheet(m) {
  const r = m.recipeId && S.recipes.find((x) => x.id === m.recipeId);
  let servings = m.servings || r?.servings || 4;
  const s = openSheet({
    title: m.title,
    body: `<p class="muted" style="margin-bottom:14px">${fmtDate(m.date, { weekday: 'long', day: 'numeric', month: 'long' })} · ${m.slot === 'lunch' ? 'midi' : 'soir'}${m.by ? ` · prévu par ${esc(member(m.by)?.name || '…')}` : ''}</p>
      ${r ? `<div class="card tight row between"><span>Portions</span><div class="row"><button class="icon-btn sm" data-sa="less" aria-label="Moins">−</button><b id="ms-n" style="min-width:28px;text-align:center">${servings}</b><button class="icon-btn sm" data-sa="more" aria-label="Plus">+</button></div></div>
      <div class="label" style="margin:14px 2px 8px">Ingrédients pour ${servings} pers.</div>
      <div class="group" id="ms-ing">${ingList(r, servings)}</div>` : `<p class="hint">Plat sans recette : rien n’est ajouté aux courses.</p>`}`,
    footer: `<div class="btn-col">${r ? `<button class="btn" data-sa="open">${icon('book')} Voir la recette</button>` : ''}
      <div class="row2"><button class="btn danger" data-sa="clear">${icon('trash')} Retirer</button><button class="btn" data-sa="change">Changer</button></div></div>`,
    actions: {
      less: () => { servings = Math.max(1, servings - 1); refresh(); },
      more: () => { servings = Math.min(50, servings + 1); refresh(); },
      open: () => { s.close(); recipeSheet(r); },
      clear: async () => { s.close(); await clearMeal(m.date, m.slot); toast('Repas retiré', { action: 'Annuler', onAction: () => setMeal(m.date, m.slot, { recipe: r || null, title: m.title, servings: m.servings }) }); },
      change: () => { s.close(); pickRecipe(m.date, m.slot); },
    },
    onClose: () => { if (r && servings !== (m.servings || r.servings)) setMeal(m.date, m.slot, { recipe: r, servings }).catch((e) => toast(errMsg(e), { kind: 'error' })); },
  });
  function refresh() { s.$('#ms-n').textContent = servings; s.$('#ms-ing').innerHTML = ingList(r, servings); s.$('.label').textContent = `Ingrédients pour ${servings} pers.`; }
}

function ingList(r, servings) {
  const f = servings / (r.servings || 1);
  return (r.ingredients || []).map((i) => `<div class="li"><div class="li-main"><div class="li-title">${esc(i.name)}</div></div>${i.qty != null ? `<span class="qty-badge">${esc(fmtQty(Math.round(i.qty * f * 100) / 100, i.unit))}</span>` : ''}</div>`).join('') || '<div class="li"><span class="dim">Aucun ingrédient</span></div>';
}

function planRecipeSheet(r) {
  const opts = [];
  for (let i = 0; i < 14; i++) {
    const d = addDays(today(), i);
    for (const [slot, label] of SLOTS) if (!S.meals.get(mealId(d, slot))) opts.push({ d, slot, label });
  }
  const s = openSheet({
    title: `Planifier : ${r.name}`,
    body: `<div class="group">${opts.slice(0, 10).map((o) => `<button class="li" data-sa="at" data-d="${o.d}" data-s="${o.slot}"><span class="li-ic">${icon(o.slot === 'lunch' ? 'sun' : 'moon')}</span><div class="li-main"><div class="li-title" style="text-transform:capitalize">${fmtDate(o.d, { weekday: 'long', day: 'numeric' })}</div><div class="li-sub">${o.label}</div></div></button>`).join('') || '<div class="li dim">Tous les créneaux des deux semaines sont pris.</div>'}</div>`,
    actions: { at: async (b) => { s.close(); await setMeal(b.dataset.d, b.dataset.s, { recipe: r }); toast(`${r.name} prévu ${fmtDate(b.dataset.d, { weekday: 'long' })}`); } },
  });
}

// ---------- Ingrédients vers les courses ----------
function shopSheet() {
  const list = weekIngredients(ws);
  const off = new Set();
  const lists = S.lists;
  let target = defaultList()?.id;
  const body = () => `<p class="muted" style="margin-bottom:12px">Décochez ce que vous avez déjà. Les ingrédients identiques sont regroupés et les quantités ajustées aux portions.</p>
    ${lists.length > 1 ? `<div class="chips scroll" style="margin-bottom:10px">${lists.map((l) => `<button class="chip ${l.id === target ? 'on' : ''}" data-sa="list" data-id="${l.id}">${esc(l.name)}</button>`).join('')}</div>` : ''}
    <div class="group">${list.map((g, i) => `<button class="li" data-sa="t" data-i="${i}"><span class="check ${off.has(i) ? '' : 'on'}"><i>${icon('check')}</i></span>
      <div class="li-main"><div class="li-title">${esc(g.name)}</div><div class="li-sub"><span>${icon('book')} ${esc(g.sources.map((x) => x.name).join(', '))}</span></div></div>
      ${g.qty != null ? `<span class="qty-badge">${esc(fmtQty(g.qty, g.unit))}</span>` : ''}</button>`).join('')}</div>`;
  const foot = () => `<button class="btn primary block lg" data-sa="go" ${list.length - off.size ? '' : 'disabled'}>${icon('cart')} Ajouter ${plural(list.length - off.size, 'article', 'articles')}</button>`;
  const s = openSheet({
    title: 'Courses de la semaine', cls: 'tall', body: body(), footer: foot(),
    actions: {
      t: (b) => { const i = +b.dataset.i; off.has(i) ? off.delete(i) : off.add(i); s.setBody(body()); s.setFooter(foot()); },
      list: (b) => { target = b.dataset.id; s.setBody(body()); },
      go: async () => {
        const chosen = list.filter((_, i) => !off.has(i));
        s.close();
        try {
          await sendIngredients(chosen, target);
          toast(`${plural(chosen.length, 'ingrédient ajouté', 'ingrédients ajoutés')} aux courses`, { action: 'Voir', onAction: () => go('courses') });
        } catch (err) { toast(errMsg(err), { kind: 'error' }); }
      },
    },
  });
}

// ---------- Recettes ----------
function recipeSheet(r) {
  if (!r) return;
  const s = openSheet({
    title: r.name, cls: 'tall',
    body: `<div class="chips wrap" style="margin-bottom:14px">
        <span class="tagline">${icon('users')} ${r.servings} pers.</span>${r.prepTime ? `<span class="tagline">${icon('clock')} ${r.prepTime} min</span>` : ''}
        ${(r.tags || []).map((t) => `<span class="tagline">${esc(t)}</span>`).join('')}
        ${r.lastPlanned ? `<span class="tagline">Dernière fois : ${fmtDate(r.lastPlanned, { day: 'numeric', month: 'short' })}</span>` : ''}</div>
      ${r.source === 'suggestion' ? `<div class="suggestion-note">${icon('sparkle')}<div>Recette suggérée au départ : adaptez-la à votre façon.</div></div>` : ''}
      <div class="label" style="margin:0 2px 8px">Ingrédients</div>
      <div class="group">${ingList(r, r.servings)}</div>
      ${r.steps?.length ? `<div class="label" style="margin:16px 2px 8px">Étapes</div><ol class="steps-list">${r.steps.map((x) => `<li><div>${esc(x)}</div></li>`).join('')}</ol>` : ''}
      ${r.url ? `<a class="btn sm block mt" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${icon('link')} Voir la recette d’origine</a>` : ''}`,
    footer: `<div class="row2"><button class="btn" data-sa="edit">${icon('edit')} Modifier</button><button class="btn primary" data-sa="plan">Planifier</button></div>`,
    actions: { edit: () => { s.close(); editRecipe(r); }, plan: () => { s.close(); planRecipeSheet(r); } },
  });
}

/** Recette importée (lien ou texte collé) → brouillon prêt à relire dans l'éditeur. */
function draftFrom(x, url = null) {
  const ingredients = (x.ingredients || []).map((l) => parseLine(l)).filter((i) => i.name)
    .map((i) => ({ name: i.note ? `${i.name} (${i.note})`.slice(0, 80) : i.name, qty: i.qty, unit: i.unit }));
  const kw = (x.keywords || []).map((k) => k.toLowerCase());
  return {
    name: x.name || '', servings: x.servings || 4, prepTime: x.prepTime || null,
    tags: TAGS.filter((t) => kw.some((k) => k.includes(t))).concat(x.prepTime && x.prepTime <= 30 ? ['rapide'] : []),
    ingredients: ingredients.length ? ingredients : [{ name: '', qty: null, unit: '' }],
    steps: x.steps || [], url, source: url ? 'web' : 'famille',
  };
}

function pasteSheet(onDone) {
  const s = openSheet({
    title: 'Coller une recette', cls: 'tall',
    body: `<p class="muted" style="margin-bottom:10px">Collez la liste des ingrédients (une ligne par ingrédient), et si vous le souhaitez les étapes après une ligne « Préparation ».</p>
      <textarea class="input" id="ps-t" rows="12" placeholder="200 g de farine&#10;3 œufs&#10;50 cl de lait&#10;&#10;Préparation&#10;Mélanger la farine et les œufs…"></textarea>`,
    footer: `<button class="btn primary block" data-sa="ok">Remplir la recette</button>`,
    actions: {
      ok: () => {
        const x = recipeFromText(s.$('#ps-t').value);
        if (!x.ingredients.length && !x.steps.length) { s.$('#ps-t').focus(); return; }
        s.close(); onDone(x);
      },
    },
    onMount: (api) => api.$('#ps-t').focus(),
  });
}

function editRecipe(r, prefill = null) {
  const d = r ? JSON.parse(JSON.stringify({ ...r, lastPlanned: r.lastPlanned || null }))
    : prefill || { name: '', servings: 4, prepTime: null, tags: [], ingredients: [{ name: '', qty: null, unit: '' }], steps: [] };
  const tags = new Set(d.tags || []);
  const ingRow = (i, k) => `<div class="row" style="margin-bottom:8px" data-row="${k}">
      <input class="input" style="width:70px;text-align:center" data-f="qty" value="${i.qty ?? ''}" inputmode="decimal" placeholder="Qté" aria-label="Quantité">
      <input class="input" style="width:74px" data-f="unit" value="${esc(i.unit || '')}" placeholder="unité" aria-label="Unité">
      <input class="input grow" data-f="name" value="${esc(i.name)}" placeholder="Ingrédient" aria-label="Ingrédient">
      <button type="button" class="icon-btn sm ghost" data-sa="rmIng" data-k="${k}" aria-label="Retirer">${icon('x')}</button></div>`;
  const s = openSheet({
    title: r ? 'Modifier la recette' : 'Nouvelle recette', cls: 'tall',
    body: `${r || prefill ? '' : `<div class="import-box">
        <div class="label" style="margin:0 2px 8px">Importer une recette</div>
        ${server.enabled ? `<form class="row" id="rf-url"><input class="input grow" name="url" type="url" inputmode="url" placeholder="Lien d’une recette (Marmiton, blog…)" autocomplete="off"><button class="btn soft" data-sa="importUrl">Importer</button></form>` : ''}
        <button type="button" class="btn sm block ${server.enabled ? 'mt-s' : ''}" data-sa="paste">${icon('note')} Coller le texte d’une recette</button>
      </div>`}
      ${prefill?.url ? `<div class="suggestion-note">${icon('sparkle')}<div>Recette importée : relisez les ingrédients avant d’enregistrer.</div></div>` : ''}
      <form id="rf">
      <label class="field"><span>Nom</span><input class="input" name="name" value="${esc(d.name)}" maxlength="80" required placeholder="Gratin dauphinois"></label>
      <div class="field-row"><label class="field"><span>Portions</span><input class="input" name="servings" inputmode="numeric" value="${d.servings}"></label>
        <label class="field"><span>Préparation (min)</span><input class="input" name="prepTime" inputmode="numeric" value="${d.prepTime ?? ''}" placeholder="30"></label></div>
      <div class="field"><span>Étiquettes</span><div class="chips wrap" id="rf-tags">${TAGS.map((t) => `<button type="button" class="chip ${tags.has(t) ? 'on' : ''}" data-sa="tag" data-t="${t}">${t}</button>`).join('')}</div></div>
      <div class="field"><span>Ingrédients (pour ces portions)</span><div id="rf-ing">${d.ingredients.map(ingRow).join('')}</div>
        <button type="button" class="btn sm" data-sa="addIng">${icon('plus')} Ingrédient</button></div>
      <label class="field"><span>Étapes (une par ligne, facultatif)</span><textarea class="input" name="steps" rows="4">${esc((d.steps || []).join('\n'))}</textarea></label>
    </form>`,
    footer: r ? `<div class="row2"><button class="btn danger" data-sa="del">${icon('trash')} Supprimer</button><button class="btn primary" data-sa="save">Enregistrer</button></div>` : `<button class="btn primary block" data-sa="save">Créer la recette</button>`,
    actions: {
      paste: () => pasteSheet((x) => { const nm = s.$('[name=name]').value.trim(); s.close(); editRecipe(null, { ...draftFrom(x), name: nm }); }),
      importUrl: async (b) => {
        const url = s.$('#rf-url [name=url]').value.trim();
        if (!/^https?:\/\//i.test(url)) { s.$('#rf-url [name=url]').focus(); toast('Collez l’adresse complète de la recette (https://…).'); return; }
        b.disabled = true; b.textContent = 'Import…';
        try {
          const res = await callServer('importRecipe', { url });
          s.close(); editRecipe(null, draftFrom(res.recipe, url));
        } catch (err) {
          b.disabled = false; b.textContent = 'Importer';
          toast(err.status === 422 ? 'Aucune recette trouvée sur cette page : essayez « Coller le texte ».' : errMsg(err), { kind: 'error', ms: 6000 });
        }
      },
      tag: (b) => { const t = b.dataset.t; tags.has(t) ? tags.delete(t) : tags.add(t); b.classList.toggle('on'); },
      addIng: () => { const box = s.$('#rf-ing'); box.insertAdjacentHTML('beforeend', ingRow({ name: '', qty: null, unit: '' }, box.children.length + Date.now())); box.lastElementChild.querySelector('[data-f=name]').focus(); },
      rmIng: (b) => b.closest('[data-row]').remove(),
      save: async () => {
        const f = Object.fromEntries(new FormData(s.$('#rf')));
        if (!f.name.trim()) { s.$('[name=name]').focus(); return; }
        const ingredients = s.$$('[data-row]').map((row) => {
          const name = row.querySelector('[data-f=name]').value.trim();
          const prev = d.ingredients.find((x) => x.name === name);
          return { name, qty: parseNum(row.querySelector('[data-f=qty]').value), unit: row.querySelector('[data-f=unit]').value.trim(), aisleId: prev?.aisleId || guessAisle(name) };
        }).filter((i) => i.name);
        try {
          await saveRecipe({ id: r?.id, name: f.name.trim(), servings: parseInt(f.servings, 10) || 4, prepTime: parseInt(f.prepTime, 10) || null, tags: [...tags], ingredients, steps: f.steps.split('\n'), lastPlanned: d.lastPlanned, source: r?.source || d.source || 'famille', url: d.url || null });
          s.close(); toast(r ? 'Recette enregistrée' : 'Recette ajoutée');
        } catch (err) { toast(errMsg(err), { kind: 'error' }); }
      },
      del: async () => {
        if (!(await confirmSheet({ title: `Supprimer « ${r.name} » ?`, message: 'Les repas déjà planifiés gardent leur nom.', ok: 'Supprimer', danger: true }))) return;
        s.close(); await deleteRecipe(r.id);
      },
    },
  });
  s.$('#rf').addEventListener('submit', (e) => e.preventDefault());
  s.$('#rf-url')?.addEventListener('submit', (e) => { e.preventDefault(); s.$('[data-sa=importUrl]').click(); });
}

// ---------- Glisser-déposer des repas (maintien puis glissement) ----------
let dragState = null;
let dragJustEnded = false;
function setupDrag() {
  const opts = { signal: ac.signal };
  const start = (x, y, target) => {
    const slot = target.closest('[data-drag]');
    if (!slot || !root.contains(slot)) return;
    dragState = { from: slot.dataset.drag, x0: x, y0: y, active: false, slot, over: null };
    dragState.timer = setTimeout(() => {
      if (!dragState) return;
      dragState.active = true;
      slot.classList.add('dragging');
      const g = document.createElement('div');
      g.className = 'drag-ghost'; g.textContent = slot.querySelector('.s-v')?.textContent || '';
      document.body.append(g); dragState.ghost = g;
      moveGhost(x, y);
      try { navigator.vibrate?.(12); } catch { /* */ }
    }, 380);
  };
  const moveGhost = (x, y) => {
    if (!dragState?.ghost) return;
    dragState.ghost.style.left = x + 'px'; dragState.ghost.style.top = y + 'px';
    const el = document.elementFromPoint(x, y)?.closest('.slot');
    root.querySelectorAll('.slot.drop').forEach((n) => n.classList.remove('drop'));
    if (el && el !== dragState.slot) { el.classList.add('drop'); dragState.over = el.dataset.id; } else dragState.over = null;
  };
  const move = (x, y, e) => {
    if (!dragState) return;
    if (!dragState.active) {
      if (Math.hypot(x - dragState.x0, y - dragState.y0) > 8) { clearTimeout(dragState.timer); dragState = null; }
      return;
    }
    e.preventDefault();
    moveGhost(x, y);
  };
  const end = async () => {
    if (!dragState) return;
    clearTimeout(dragState.timer);
    const { active, from, over, ghost, slot } = dragState;
    dragState = null;
    if (!active) return;
    ghost?.remove(); slot.classList.remove('dragging');
    root?.querySelectorAll('.slot.drop').forEach((n) => n.classList.remove('drop'));
    dragJustEnded = true; setTimeout(() => { dragJustEnded = false; }, 350);
    if (over) { try { await moveMeal(from, over); if (!reducedMotion()) navigator.vibrate?.(8); } catch (err) { toast(errMsg(err), { kind: 'error' }); } }
  };
  root.addEventListener('touchstart', (e) => start(e.touches[0].clientX, e.touches[0].clientY, e.target), { passive: true, ...opts });
  document.addEventListener('touchmove', (e) => move(e.touches[0].clientX, e.touches[0].clientY, e), { passive: false, ...opts });
  document.addEventListener('touchend', end, opts);
  document.addEventListener('touchcancel', end, opts);
  root.addEventListener('mousedown', (e) => { if (e.button === 0) start(e.clientX, e.clientY, e.target); }, opts);
  document.addEventListener('mousemove', (e) => move(e.clientX, e.clientY, e), opts);
  document.addEventListener('mouseup', end, opts);
  root.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-drag]')) e.preventDefault(); }, opts);
}

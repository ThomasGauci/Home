// Tâches : récurrence, vues « Mes tâches », « Tout le foyer », « Par personne », récapitulatif bienveillant.
import { S, member } from '../store.js';
import { icon, esc, pill, toast, errMsg, openSheet, confirmSheet, today, addDays, relDay, diffDays, parseDay, haptic, plural, colorHex, timeAgo } from '../ui.js';
import { addTask, updateTask, deleteTask, completeTask, reopenTask } from '../actions.js';
import { describe as describeRec, firstDue } from '../recurrence.js';
import { STARTER_TASKS } from '../seed.js';
import { routeParams } from '../nav.js';

let root, ac;
let view = localStorage.getItem('foyer.tasksView') || 'mine';
let person = null;

export function mount(el) {
  root = el; ac = new AbortController();
  root.addEventListener('click', onClick, { signal: ac.signal });
  update(new Set(['all']));
  if (routeParams().get('new')) editTask(null);
}
export function unmount() { ac?.abort(); root = null; }

export function update(kinds) {
  if (!root || !['all', 'route', 'tasks', 'doneTasks', 'members', 'me'].some((k) => kinds.has(k))) return;
  render();
}

/** Sections En retard / Aujourd'hui / Cette semaine / Plus tard. */
export function bucket(tasks) {
  const t0 = today(), wEnd = addDays(t0, 7 - ((parseDay(t0).getDay() + 6) % 7) - 1);
  const B = { late: [], today: [], week: [], later: [] };
  for (const t of tasks) {
    if (t.due < t0) B.late.push(t);
    else if (t.due === t0) B.today.push(t);
    else if (t.due <= wEnd) B.week.push(t);
    else B.later.push(t);
  }
  Object.values(B).forEach((l) => l.sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title, 'fr')));
  return B;
}
export const mineFilter = (t) => !t.assignee || t.assignee === S.uid;

export function taskRow(t, { showWho = true } = {}) {
  const who = t.assignee ? member(t.assignee) : null;
  const late = t.due < today();
  return `<div class="li ${S.fresh.has(t.id) ? 'fresh' : ''}" data-id="${t.id}">
    <button class="check" data-a="done" data-id="${t.id}" aria-label="Terminer : ${esc(t.title)}"><i>${icon('check')}</i></button>
    <button class="li-main" data-a="edit" data-id="${t.id}" style="background:none;border:0;padding:0;text-align:left;min-height:40px">
      <div class="li-title">${esc(t.title)}</div>
      <div class="li-sub"><span class="tagline ${late ? 'late' : ''}">${icon('clock')} ${relDay(t.due)}</span>
        ${t.recurrence ? `<span class="tagline">${icon('repeat')} ${describeRec(t.recurrence)}</span>` : ''}
        ${t.note ? icon('note') : ''}</div>
    </button>
    ${showWho ? pill(who, 'sm') : ''}
  </div>`;
}

function render() {
  const mine = S.tasks.filter(mineFilter);
  const todayCount = mine.filter((t) => t.due <= today()).length;
  let list = S.tasks;
  if (view === 'mine') list = mine;
  if (view === 'person') {
    person ||= S.uid;
    list = S.tasks.filter((t) => (person === '_any' ? !t.assignee : t.assignee === person));
  }
  const B = bucket(list);
  const sec = (key, title, ic) => (B[key].length ? `<div class="section-head"><h3>${icon(ic)} ${title} <span class="count">${B[key].length}</span></h3></div>
    <div class="group">${B[key].map((t) => taskRow(t, { showWho: view !== 'person' })).join('')}</div>` : '');

  const doneToday = S.doneTasks.filter((t) => t.doneAt && sameDay(t.doneAt, new Date()))
    .filter((t) => view === 'all' || (view === 'mine' ? t.doneBy === S.uid || mineFilter(t) : (person === '_any' ? !t.assignee : t.doneBy === person || t.assignee === person)))
    .sort((a, b) => b.doneAt - a.doneAt);

  root.innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow">${todayCount ? `${plural(todayCount, 'tâche', 'tâches')} pour vous aujourd’hui` : 'Rien d’urgent pour vous'}</div><h1>Tâches</h1></div>
      <div class="head-actions"><button class="icon-btn accent" data-a="new" aria-label="Nouvelle tâche">${icon('plus')}</button></div>
    </div>
    <div class="seg" role="tablist">
      ${[['mine', 'Mes tâches'], ['all', 'Tout le foyer'], ['person', 'Par personne']].map(([k, l]) => `<button role="tab" aria-selected="${view === k}" class="${view === k ? 'on' : ''}" data-a="view" data-v="${k}">${l}</button>`).join('')}
    </div>
    ${view === 'person' ? `<div class="chips scroll" style="margin-bottom:6px">${S.members.map((m) => `<button class="chip ${person === m.id ? 'on' : ''}" data-a="person" data-id="${m.id}">${pill(m, 'sm')} ${esc(m.name)}</button>`).join('')}
      <button class="chip ${person === '_any' ? 'on' : ''}" data-a="person" data-id="_any">${pill(null, 'sm')} N’importe qui</button></div>` : ''}
    ${!S.loaded.has('tasks') ? '<div class="skeleton"></div><div class="skeleton"></div>' : (list.length ? sec('late', 'En retard', 'warn') + sec('today', 'Aujourd’hui', 'sun') + sec('week', 'Cette semaine', 'clock') + sec('later', 'Plus tard', 'list') : emptyState())}
    ${doneToday.length ? `<div class="section-head"><h3>${icon('check')} Fait aujourd’hui <span class="count">${doneToday.length}</span></h3></div>
      <div class="group">${doneToday.map((t) => `<div class="li done"><button class="check on" data-a="reopen" data-id="${t.id}" aria-label="Rouvrir : ${esc(t.title)}"><i>${icon('check')}</i></button>
        <div class="li-main"><div class="li-title">${esc(t.title)}</div><div class="li-sub">par ${esc(member(t.doneBy)?.name || '…')} · ${timeAgo(t.doneAt)}</div></div>${pill(member(t.doneBy), 'sm')}</div>`).join('')}</div>` : ''}
    ${recap()}`;
}

const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

function emptyState() {
  const existing = new Set(S.tasks.map((t) => t.title));
  const sugg = STARTER_TASKS.filter((t) => !existing.has(t.title)).slice(0, 6);
  const msg = view === 'mine' ? 'Rien pour vous en ce moment.' : view === 'person' ? 'Aucune tâche pour cette personne.' : 'Aucune tâche en cours dans le foyer.';
  return `<div class="card empty pop"><div class="e-ic">${icon('tasks')}</div><h3>${msg}</h3>
    <p>Ajoutez une tâche, ou choisissez une tâche récurrente suggérée :</p>
    <div class="chips wrap">${sugg.map((t) => `<button class="chip add" data-a="suggest" data-t="${esc(t.title)}">${icon('plus')} ${esc(t.title)}</button>`).join('')}</div>
    <button class="btn primary block mt" data-a="new">${icon('plus')} Nouvelle tâche</button></div>`;
}

/** Récapitulatif de la semaine : encourageant, sans classement (ordre fixe des membres). */
function recap() {
  const since = Date.now() - 7 * 86400000;
  const done = S.doneTasks.filter((t) => t.doneAt && t.doneAt.getTime() >= since);
  if (!done.length) {
    return `<div class="section-head"><h3>${icon('heart')} Cette semaine</h3></div>
      <div class="card tight"><p class="muted small">Chaque tâche terminée apparaîtra ici, pour voir tout ce que la famille fait ensemble.</p></div>`;
  }
  const max = Math.max(1, ...S.members.map((m) => done.filter((t) => t.doneBy === m.id).length));
  const lines = S.members.map((m) => {
    const n = done.filter((t) => t.doneBy === m.id).length;
    return `<div class="recap-row">${pill(m, 'sm')}<span style="width:76px" class="ellipsis small">${esc(m.name)}</span>
      <div class="recap-bar" style="--c:${colorHex(m.color)}"><i style="width:${n ? Math.max(8, (n / max) * 100) : 0}%"></i></div>
      <span class="small muted" style="width:62px;text-align:right">${n ? plural(n, 'tâche', 'tâches') : '—'}</span></div>`;
  }).join('');
  return `<div class="section-head"><h3>${icon('heart')} Cette semaine</h3></div>
    <div class="card"><p style="margin-bottom:12px"><b>${plural(done.length, 'tâche faite', 'tâches faites')} ensemble.</b> <span class="muted">Merci à chacun pour sa part !</span></p>
    <div class="recap">${lines}</div></div>`;
}

async function onClick(e) {
  const t = e.target.closest('[data-a]');
  if (!t || !root.contains(t)) return;
  const id = t.dataset.id;
  switch (t.dataset.a) {
    case 'view': view = t.dataset.v; localStorage.setItem('foyer.tasksView', view); render(); break;
    case 'person': person = id; render(); break;
    case 'new': editTask(null); break;
    case 'edit': editTask(S.tasks.find((x) => x.id === id)); break;
    case 'suggest': {
      const tpl = STARTER_TASKS.find((x) => x.title === t.dataset.t);
      t.disabled = true;
      try { await addTask({ title: tpl.title, recurrence: tpl.recurrence, due: firstDue(tpl.recurrence, today()), assignee: null }); toast(`« ${tpl.title} » ajoutée`); } catch (err) { toast(errMsg(err), { kind: 'error' }); }
      break;
    }
    case 'done': await doComplete(S.tasks.find((x) => x.id === id), t); break;
    case 'reopen': {
      const task = S.doneTasks.find((x) => x.id === id);
      try { await reopenTask(task); } catch (err) { toast(errMsg(err), { kind: 'error' }); }
      break;
    }
    default: break;
  }
}

export async function doComplete(task, btn) {
  if (!task) return;
  haptic();
  btn?.classList.add('on');
  btn?.closest('.li')?.classList.add('done');
  try {
    const r = await completeTask(task);
    if (!r.ok && r.reason === 'already') { toast(`Déjà fait par ${member(r.by)?.name || 'quelqu’un'}.`); return; }
    toast(r.nextDue ? `Bravo ! Prochaine fois : ${relDay(r.nextDue).toLowerCase()}` : 'Bravo, c’est fait !', {
      action: 'Annuler', onAction: () => reopenTask({ ...task, nextId: r.nextDue ? `${task.seriesId || task.id}_${r.nextDue}` : null }).catch(() => {}),
    });
  } catch (err) {
    btn?.classList.remove('on'); btn?.closest('.li')?.classList.remove('done');
    toast(errMsg(err), { kind: 'error' });
  }
}

const WD = [[1, 'L'], [2, 'M'], [3, 'M'], [4, 'J'], [5, 'V'], [6, 'S'], [0, 'D']];
const WD_FULL = { 0: 'dimanche', 1: 'lundi', 2: 'mardi', 3: 'mercredi', 4: 'jeudi', 5: 'vendredi', 6: 'samedi' };

export function editTask(task, preset = {}) {
  const t = task ? { ...task } : { title: '', assignee: null, due: today(), note: '', recurrence: null, ...preset };
  let rec = t.recurrence ? { ...t.recurrence } : null;
  let assignee = t.assignee || null;
  const recBody = () => {
    const type = rec?.type || 'none';
    return `<div class="seg" style="margin-bottom:10px">${[['none', 'Une fois'], ['daily', 'Jour'], ['weekly', 'Semaine'], ['monthly', 'Mois'], ['interval', 'Tous les N j']].map(([k, l]) => `<button type="button" class="${type === k ? 'on' : ''}" data-sa="rec" data-k="${k}">${l}</button>`).join('')}</div>
      ${type === 'weekly' ? `<div class="chips" style="justify-content:space-between">${WD.map(([d, l]) => `<button type="button" class="chip ${rec.days?.includes(d) ? 'on' : ''}" style="width:40px;justify-content:center;padding:0" data-sa="wd" data-d="${d}" aria-label="${WD_FULL[d]}" aria-pressed="${!!rec.days?.includes(d)}">${l}</button>`).join('')}</div>` : ''}
      ${type === 'interval' ? `<label class="row"><span class="muted">Tous les</span><input class="input" style="width:90px;text-align:center" name="every" inputmode="numeric" value="${rec.every || 3}"><span class="muted">jours</span></label>` : ''}
      ${type === 'monthly' ? `<p class="hint">Le ${parseDay(t.due).getDate()} de chaque mois.</p>` : ''}`;
  };
  const whoBody = () => `<div class="chips scroll">
      <button type="button" class="chip ${!assignee ? 'on' : ''}" data-sa="who" data-id="">${pill(null, 'sm')} N’importe qui</button>
      ${S.members.map((m) => `<button type="button" class="chip ${assignee === m.id ? 'on' : ''}" data-sa="who" data-id="${m.id}">${pill(m, 'sm')} ${esc(m.name)}${m.id === S.uid ? ' (moi)' : ''}</button>`).join('')}</div>`;
  const weekend = (() => { const d = parseDay(today()).getDay(); return addDays(today(), d === 6 ? 0 : d === 0 ? 6 : 6 - d); })();
  const s = openSheet({
    title: task ? 'Modifier la tâche' : 'Nouvelle tâche',
    body: `<form id="tf">
      <label class="field"><span>Tâche</span><input class="input" name="title" value="${esc(t.title)}" maxlength="120" placeholder="Sortir les poubelles…" required ${task ? '' : 'autofocus'}></label>
      <div class="field"><span>Qui s’en occupe ?</span><div id="tf-who">${whoBody()}</div></div>
      <div class="field"><span>Échéance</span>
        <div class="chips" style="margin-bottom:8px">${[[today(), 'Aujourd’hui'], [addDays(today(), 1), 'Demain'], [weekend, 'Ce week-end']].map(([d, l]) => `<button type="button" class="chip" data-sa="due" data-d="${d}">${l}</button>`).join('')}</div>
        <input class="input" type="date" name="due" value="${t.due}" required></div>
      <div class="field"><span>Répétition</span><div id="tf-rec">${recBody()}</div></div>
      <label class="field"><span>Note</span><textarea class="input" name="note" maxlength="500" placeholder="Facultatif">${esc(t.note || '')}</textarea></label>
      ${task && task.createdBy ? `<p class="hint">Créée par ${esc(member(task.createdBy)?.name || 'un membre')}</p>` : ''}
    </form>`,
    footer: task ? `<div class="row2"><button class="btn danger" data-sa="del">${icon('trash')} Supprimer</button><button class="btn primary" data-sa="save">Enregistrer</button></div>`
      : `<button class="btn primary block" data-sa="save">Ajouter la tâche</button>`,
    actions: {
      who: (b) => { assignee = b.dataset.id || null; s.$('#tf-who').innerHTML = whoBody(); },
      due: (b) => { s.$('[name=due]').value = b.dataset.d; },
      rec: (b) => {
        const k = b.dataset.k;
        if (k === 'none') rec = null;
        else if (k === 'weekly') rec = { type: 'weekly', days: rec?.days?.length ? rec.days : [parseDay(s.$('[name=due]').value || today()).getDay()] };
        else if (k === 'interval') rec = { type: 'interval', every: rec?.every || 3 };
        else rec = { type: k };
        s.$('#tf-rec').innerHTML = recBody();
      },
      wd: (b) => {
        const d = +b.dataset.d; const days = new Set(rec.days || []);
        days.has(d) ? days.delete(d) : days.add(d);
        if (!days.size) return;
        rec.days = [...days].sort(); s.$('#tf-rec').innerHTML = recBody();
      },
      save: async () => {
        const f = Object.fromEntries(new FormData(s.$('#tf')));
        if (!f.title.trim()) { s.$('[name=title]').focus(); return; }
        if (rec?.type === 'interval') rec.every = Math.max(1, Math.min(365, parseInt(f.every, 10) || 1));
        const data = { title: f.title.trim(), assignee, due: f.due || today(), note: f.note, recurrence: rec };
        try {
          if (task) await updateTask(task.id, data); else await addTask(data);
          s.close();
          if (!task) toast('Tâche ajoutée');
        } catch (err) { toast(errMsg(err), { kind: 'error' }); }
      },
      del: async () => {
        if (!(await confirmSheet({ title: 'Supprimer la tâche ?', message: task.recurrence ? 'Les prochaines occurrences ne seront plus créées.' : 'Elle disparaîtra pour toute la famille.', ok: 'Supprimer', danger: true }))) return;
        try { await deleteTask(task.id); s.close(); } catch (err) { toast(errMsg(err), { kind: 'error' }); }
      },
    },
  });
  s.$('#tf').addEventListener('submit', (e) => { e.preventDefault(); s.$('[data-sa=save]').click(); });
  s.$('[autofocus]')?.focus();
}

export { diffDays };

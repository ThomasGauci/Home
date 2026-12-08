// Récurrence des tâches. Les dates sont des chaînes AAAA-MM-JJ (heure locale).
// recurrence = null | { type: 'daily' } | { type: 'weekly', days: [0..6] (0 = dimanche) }
//            | { type: 'monthly' } (même jour du mois que l'échéance) | { type: 'interval', every: N }
import { addDays, parseDay, dayKey } from './ui.js';

const DAY_NAMES = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

/** Prochaine échéance strictement après `from` (et jamais dans le passé par rapport à `today`). */
export function nextDue(rec, from, today) {
  if (!rec) return null;
  // On repart de la date la plus tardive entre l'échéance et aujourd'hui : jamais de nouvelle tâche déjà en retard.
  const base = from > today ? from : today;
  switch (rec.type) {
    case 'daily': return addDays(base, 1);
    case 'interval': {
      const n = Math.max(1, rec.every | 0);
      // Terminée en retard : la suivante tombe N jours après aujourd'hui.
      return addDays(base, n);
    }
    case 'weekly': {
      const days = rec.days?.length ? rec.days : [parseDay(from).getDay()];
      for (let i = 1; i <= 7; i++) {
        const d = addDays(base, i);
        if (days.includes(parseDay(d).getDay())) return d;
      }
      return addDays(base, 7);
    }
    case 'monthly': {
      const f = parseDay(from);
      const dom = f.getDate();
      let y = f.getFullYear(), m = f.getMonth() + 1;
      for (;;) {
        const last = new Date(y, m + 1, 0).getDate();
        const cand = dayKey(new Date(y, m, Math.min(dom, last)));
        if (cand > base) return cand;
        m++; if (m > 11) { m = 0; y++; }
      }
    }
    default: return null;
  }
}

/** Première échéance d'une tâche récurrente qui démarre aujourd'hui. */
export function firstDue(rec, today) {
  if (!rec || rec.type !== 'weekly') return today;
  const days = rec.days || [];
  if (!days.length || days.includes(parseDay(today).getDay())) return today;
  return nextDue(rec, today, today);
}

export function describe(rec) {
  if (!rec) return '';
  switch (rec.type) {
    case 'daily': return 'Tous les jours';
    case 'interval': return rec.every === 1 ? 'Tous les jours' : `Tous les ${rec.every} jours`;
    case 'weekly': {
      const d = [...(rec.days || [])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
      if (d.length === 7) return 'Tous les jours';
      return 'Chaque ' + d.map((x) => DAY_NAMES[x]).join(', ');
    }
    case 'monthly': return 'Tous les mois';
    default: return '';
  }
}

// Migrations de données. Chaque foyer porte `schemaVersion`.
// Pour faire évoluer le modèle :
//   1. incrémentez SCHEMA_VERSION ;
//   2. ajoutez une entrée dans MIGRATIONS ({ to, describe, run(ctx) }) ;
//   3. ajoutez si besoin une conversion des fichiers d'export dans migrateExport.
// Les migrations s'exécutent une seule fois, en ligne, par un administrateur du foyer ;
// les autres membres continuent à lire les données (le code doit tolérer l'ancien format).
import { doc, collection, getDocs, writeBatch, updateDoc, serverTimestamp } from '../vendor/firebase/firebase-firestore.js';
import { db } from './firebase.js';

export const SCHEMA_VERSION = 1;

const MIGRATIONS = [
  // Exemple pour une future version :
  // { to: 2, describe: 'Ajoute le champ « pinned » aux recettes', async run({ hid, each }) {
  //     await each('recipes', (d) => ('pinned' in d ? null : { pinned: false }));
  // } },
];

export async function runMigrations(hid, from, uid) {
  const todo = MIGRATIONS.filter((m) => m.to > from && m.to <= SCHEMA_VERSION).sort((a, b) => a.to - b.to);
  if (!todo.length && from >= SCHEMA_VERSION) return 0;
  const each = async (col, fn) => {
    const snap = await getDocs(collection(db, 'households', hid, col));
    let b = writeBatch(db), n = 0;
    for (const d of snap.docs) {
      const patch = fn(d.data());
      if (!patch) continue;
      b.update(d.ref, { ...patch, by: uid, updatedAt: serverTimestamp() });
      if (++n % 400 === 0) { await b.commit(); b = writeBatch(db); }
    }
    await b.commit();
  };
  for (const m of todo) {
    await m.run({ hid, each, uid });
    await updateDoc(doc(db, 'households', hid), { schemaVersion: m.to, by: uid, updatedAt: serverTimestamp() });
  }
  if (from < SCHEMA_VERSION && !todo.some((m) => m.to === SCHEMA_VERSION)) {
    await updateDoc(doc(db, 'households', hid), { schemaVersion: SCHEMA_VERSION, by: uid, updatedAt: serverTimestamp() });
  }
  return todo.length;
}

/** Convertit un fichier d'export ancien vers le format courant avant restauration. */
export function migrateExport(json) {
  const v = json.schemaVersion || 1;
  if (v > SCHEMA_VERSION) throw new Error("Cette sauvegarde vient d'une version plus récente de l'application. Mettez l'app à jour d'abord.");
  // if (v < 2) { ... }
  return { ...json, schemaVersion: SCHEMA_VERSION };
}

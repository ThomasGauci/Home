// Analyse de texte partagée entre l'app et les fonctions serveur (copiée dans functions/ au déploiement).
// Aucune dépendance au navigateur : ce module tourne aussi dans Node.

export const normalize = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
export const keyOf = (s) => normalize(s).replace(/s\b/g, '').slice(0, 80) || 'x';
export const cap = (s) => { s = String(s || '').trim(); return s.charAt(0).toUpperCase() + s.slice(1); };

const FRACTIONS = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
const NUMBER_WORDS = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, douze: 12, quinze: 15, vingt: 20, trente: 30 };

/** « 1,5 » → 1.5 ; « 1/2 » → 0.5 ; « ½ » → 0.5 ; « deux » → 2. */
export function parseNumber(v) {
  if (v == null) return null;
  const s = String(v).trim().toLowerCase();
  if (!s) return null;
  if (FRACTIONS[s] != null) return FRACTIONS[s];
  if (NUMBER_WORDS[s] != null) return NUMBER_WORDS[s];
  const mixed = s.match(/^(\d+)\s*([½¼¾⅓⅔])$/);
  if (mixed) return +mixed[1] + FRACTIONS[mixed[2]];
  const frac = s.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac && +frac[2]) return Math.round((+frac[1] / +frac[2]) * 100) / 100;
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

// Unités reconnues → forme affichée. L'ordre compte : les plus longues d'abord.
const UNITS = [
  [/^(kilogrammes?|kilos?|kg)$/, 'kg'], [/^(grammes?|gr?)$/, 'g'], [/^(milligrammes?|mg)$/, 'mg'],
  [/^(litres?|l)$/, 'L'], [/^(centilitres?|cl)$/, 'cl'], [/^(millilitres?|ml)$/, 'ml'], [/^(decilitres?|dl)$/, 'dl'],
  [/^(cuilleres? a soupe|c a soupe|cas|cs|c\.?\s?a\.?\s?s\.?|cuil\.? a soupe)$/, 'c. à soupe'],
  [/^(cuilleres? a cafe|c a cafe|cac|cc|c\.?\s?a\.?\s?c\.?|cuil\.? a cafe)$/, 'c. à café'],
  [/^(pincees?)$/, 'pincée(s)'], [/^(gousses?)$/, 'gousse(s)'], [/^(tranches?)$/, 'tranche(s)'],
  [/^(boites?)$/, 'boîte(s)'], [/^(sachets?)$/, 'sachet(s)'], [/^(paquets?)$/, 'paquet(s)'], [/^(bottes?)$/, 'botte(s)'],
  [/^(brins?)$/, 'brin(s)'], [/^(feuilles?)$/, 'feuille(s)'], [/^(verres?)$/, 'verre(s)'], [/^(tasses?)$/, 'tasse(s)'],
  [/^(pots?)$/, 'pot(s)'], [/^(bouteilles?)$/, 'bouteille(s)'], [/^(briques?)$/, 'brique(s)'], [/^(filets?)$/, 'filet(s)'],
  [/^(morceaux?)$/, 'morceau(x)'], [/^(poignees?)$/, 'poignée(s)'], [/^(noix)$/, 'noix'], [/^(x)$/, ''],
];
const UNIT_WORDS = '(?:kilogrammes?|kilos?|kg|grammes?|gr?|milligrammes?|mg|litres?|l|centilitres?|cl|millilitres?|ml|decilitres?|dl'
  + '|cuill[eè]res?\\s+[aà]\\s+(?:soupe|caf[eé])|cuil\\.?\\s+[aà]\\s+(?:soupe|caf[eé])|c\\.?\\s*[aà]\\s*(?:soupe|caf[eé])|c\\.\\s?[aà]\\.?\\s?(?:s|c)\\.?|cas|cac|cs|cc'
  + '|pinc[eé]es?|gousses?|tranches?|bo[iî]tes?|sachets?|paquets?|bottes?|brins?|feuilles?|verres?|tasses?|pots?|bouteilles?|briques?|filets?|morceaux?|poign[eé]es?|x)';

function unitOf(u) {
  if (!u) return '';
  const n = normalize(u.replace(/\./g, ' ')).replace(/\s+/g, ' ');
  for (const [re, out] of UNITS) if (re.test(n) || re.test(n.replace(/ /g, ''))) return out;
  return u.trim();
}
const NUM = '(\\d+(?:[.,]\\d+)?(?:\\s*\\/\\s*\\d+)?|\\d*\\s*[½¼¾⅓⅔]|(?:une|un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|douze|quinze|vingt|trente)(?=\\s))';
const stripOf = (s) => s.replace(/^(d'|d’|de la |de l'|de l’|du |des |de )/i, '').trim();

/**
 * Une ligne d'ingrédient ou d'article : « 200 g de farine », « 2 cuillères à soupe d'huile d'olive »,
 * « 3 œufs », « ½ citron », « sel, poivre », « pommes 2 kg ». → { qty, unit, name, note }
 */
export function parseLine(raw) {
  let s = String(raw || '').replace(/\s+/g, ' ').replace(/^[-•*·–\s]+/, '').trim();
  if (!s) return { qty: null, unit: '', name: '', note: '' };
  let note = '';
  const paren = s.match(/\(([^)]*)\)/);
  if (paren) { note = paren[1].trim(); s = s.replace(paren[0], ' ').replace(/\s+/g, ' ').trim(); }
  // Fin d'unité : espace, point, virgule ou fin (\b ne connaît pas les lettres accentuées).
  const END = '(?=[\\s.,]|$)\\.?';
  let m = s.match(new RegExp(`^${NUM}\\s*(?:${UNIT_WORDS}${END})?\\s*(.*)$`, 'i'));
  if (m && m[2] !== undefined) {
    const unitMatch = s.slice(m[1].length).trim().match(new RegExp(`^${UNIT_WORDS}${END}`, 'i'));
    const unit = unitMatch ? unitOf(unitMatch[0]) : '';
    const rest = unitMatch ? s.slice(m[1].length).trim().slice(unitMatch[0].length).trim() : m[2];
    const name = stripOf(rest);
    if (name) return { qty: parseNumber(m[1]), unit, name: cap(name), note };
  }
  m = s.match(new RegExp(`^(.+?)\\s+${NUM}\\s*(${UNIT_WORDS})?\\.?$`, 'i'));
  if (m) return { qty: parseNumber(m[2]), unit: unitOf(m[3]), name: cap(m[1]), note };
  return { qty: null, unit: '', name: cap(stripOf(s) || s), note };
}

/** Rétrocompatibilité avec la saisie des courses : « 2 kg pommes ». */
export const parseEntry = (raw) => { const p = parseLine(raw); return { qty: p.qty, unit: p.unit, name: p.name }; };

/**
 * Dictée ou saisie libre → plusieurs articles : « du lait, des œufs et 2 kg de pommes ».
 * Sépare sur virgules, points-virgules, retours à la ligne et « et » (sans couper « sel et poivre »… tant pis : 2 articles).
 */
export function splitEntries(text) {
  return String(text || '')
    .replace(/^(ajoute[rz]?|rajoute[rz]?|mets?|il faut|acheter)\s+/i, '')
    .replace(/\s+(aux|à la liste des|dans les) courses\.?$/i, '')
    .split(/\s*(?:[,;\n]|\bet\b|\bpuis\b|\bplus\b)\s*/i)
    .map((x) => x.trim()).filter((x) => x.length > 1)
    .map(parseLine).filter((p) => p.name)
    .slice(0, 30);
}

// ---------- Rayon d'un article ----------
export const AISLE_RULES = [
  [/(pomme|banane|salade|tomate|carotte|oignon|echalote|legume|fruit|citron|orange|herbe|persil|basilic|courgette|poivron|aubergine|poireau|champignon|avocat|fraise|raisin|poire|kiwi|epinard|brocoli|chou|ail\b|pomme de terre)/, 'fruits'],
  [/(pain|baguette|brioche|croissant|viennoiserie)/, 'boulangerie'],
  [/(lait|yaourt|fromage|creme|beurre|oeuf|jambon|lardon|mozzarella|emmental|parmesan|comte|feta|ricotta|chevre)/, 'frais'],
  [/(poulet|boeuf|porc|veau|agneau|dinde|viande|steak|saucisse|poisson|saumon|cabillaud|thon frais|crevette|hache)/, 'boucherie'],
  [/(surgele|glace|congel)/, 'surgeles'],
  [/(eau|jus|biere|vin|soda|sirop|cafe|the\b)/, 'boissons'],
  [/(shampo|savon|dentifrice|deodorant|gel douche|coton|rasoir|mouchoir)/, 'hygiene'],
  [/(lessive|eponge|nettoyant|javel|sac poubelle|vaisselle|essuie tout|papier toilette)/, 'entretien'],
  [/(couche|bebe|lingette|biberon)/, 'bebe'],
  [/(pate|riz|farine|sucre|huile|vinaigre|sel\b|poivre|epice|conserve|sauce|moutarde|lentille|pois chiche|semoule|cereale|chocolat|biscuit|confiture|miel)/, 'epicerie'],
];

/**
 * Devine le rayon : historique du foyer, puis catalogue, puis mots-clés.
 * ctx = { history: [{id|key, aisleId}], catalog: [{n, a}], aisleIds: Set, otherId }
 */
export function guessAisleFrom(name, { history = [], catalog = [], aisleIds = new Set(), otherId = 'autre' } = {}) {
  const k = keyOf(name);
  const has = (id) => id && aisleIds.has(id);
  const h = history.find((x) => (x.id || x.key) === k);
  if (has(h?.aisleId)) return h.aisleId;
  const n = normalize(name);
  const c = catalog.find((x) => keyOf(x.n) === k) || catalog.find((x) => normalize(x.n).startsWith(n) || n.startsWith(normalize(x.n)));
  if (c && has(c.a)) return c.a;
  for (const [re, id] of AISLE_RULES) if (re.test(n) && has(id)) return id;
  return has(otherId) ? otherId : ([...aisleIds][0] || otherId);
}

// ---------- Recettes publiées sur le web (schema.org/Recipe en JSON-LD) ----------
/** Durée ISO 8601 (« PT1H15M ») → minutes. */
export function isoMinutes(v) {
  const m = String(v || '').match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/i);
  if (!m) return null;
  const min = (+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0);
  return min || null;
}

const decode = (s) => String(s ?? '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&#x27;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/\s+/g, ' ').trim();

function findRecipe(node, depth = 0) {
  if (!node || depth > 6) return null;
  if (Array.isArray(node)) { for (const x of node) { const r = findRecipe(x, depth + 1); if (r) return r; } return null; }
  if (typeof node !== 'object') return null;
  const t = node['@type'];
  if (t === 'Recipe' || (Array.isArray(t) && t.includes('Recipe'))) return node;
  return findRecipe(node['@graph'], depth + 1) || findRecipe(node.mainEntity, depth + 1);
}

function stepsOf(ins) {
  if (!ins) return [];
  if (typeof ins === 'string') return ins.split(/\n+|(?<=\.)\s+(?=[A-ZÀ-Ý])/).map(decode).filter(Boolean);
  if (Array.isArray(ins)) return ins.flatMap(stepsOf);
  if (typeof ins === 'object') {
    if (ins.itemListElement) return stepsOf(ins.itemListElement);
    return [decode(ins.text || ins.name || '')].filter(Boolean);
  }
  return [];
}

/** Extrait la recette d'une page HTML (balises JSON-LD). Renvoie null s'il n'y en a pas. */
export function recipeFromHtml(html) {
  const blocks = [...String(html).matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const [, json] of blocks) {
    let data;
    try { data = JSON.parse(json.trim().replace(/^<!\[CDATA\[|\]\]>$/g, '')); } catch { continue; }
    const r = findRecipe(data);
    if (r) return recipeFromJsonLd(r);
  }
  return null;
}

export function recipeFromJsonLd(r) {
  const yieldRaw = Array.isArray(r.recipeYield) ? r.recipeYield.find((y) => /\d/.test(String(y))) ?? r.recipeYield[0] : r.recipeYield;
  const servings = parseInt(String(yieldRaw ?? '').match(/\d+/)?.[0] || '', 10) || null;
  const prep = isoMinutes(r.totalTime) || ((isoMinutes(r.prepTime) || 0) + (isoMinutes(r.cookTime) || 0)) || null;
  const kw = Array.isArray(r.keywords) ? r.keywords : String(r.keywords || '').split(',');
  const ingredients = (Array.isArray(r.recipeIngredient) ? r.recipeIngredient : (r.ingredients || []))
    .map(decode).filter(Boolean).slice(0, 60);
  return {
    name: decode(r.name).slice(0, 80) || 'Recette importée',
    servings: servings && servings <= 50 ? servings : null,
    prepTime: prep && prep <= 1440 ? prep : null,
    ingredients,
    steps: stepsOf(r.recipeInstructions).map((s) => s.slice(0, 500)).slice(0, 40),
    keywords: kw.map(decode).filter(Boolean).slice(0, 10),
  };
}

/** Texte collé (« Ingrédients … Préparation … ») → ingrédients et étapes. */
export function recipeFromText(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const ingredients = [], steps = [];
  let zone = 'ing';
  for (const l of lines) {
    const n = normalize(l);
    if (/^(ingredients?|il vous faut|pour \d+ personnes?)\b/.test(n) && l.length < 40) { zone = 'ing'; continue; }
    if (/^(preparation|etapes?|instructions?|recette|deroulement)\b/.test(n) && l.length < 40) { zone = 'steps'; continue; }
    if (zone === 'steps' || /^\d+[.)]\s+\S/.test(l) && l.length > 50) steps.push(l.replace(/^(etape\s*)?\d+[.)\s:-]+/i, '').trim());
    else ingredients.push(l);
  }
  return { ingredients: ingredients.slice(0, 60), steps: steps.filter(Boolean).slice(0, 40) };
}

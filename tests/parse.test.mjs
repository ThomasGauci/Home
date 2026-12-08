// Analyse de texte partagée (app + serveur) : npm run test:server
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLine, splitEntries, guessAisleFrom, recipeFromHtml, recipeFromText, isoMinutes } from '../js/parse.js';

const p = (s) => { const r = parseLine(s); return [r.qty, r.unit, r.name]; };

test('lignes d’ingrédients courantes', () => {
  assert.deepEqual(p('200 g de farine'), [200, 'g', 'Farine']);
  assert.deepEqual(p('2 cuillères à soupe d’huile d’olive'), [2, 'c. à soupe', 'Huile d’olive']);
  assert.deepEqual(p('1 c. à café de sel'), [1, 'c. à café', 'Sel']);
  assert.deepEqual(p('2 c.à.s de sucre'), [2, 'c. à soupe', 'Sucre']);
  assert.deepEqual(p('3 œufs'), [3, '', 'Œufs']);
  assert.deepEqual(p('½ citron'), [0.5, '', 'Citron']);
  assert.deepEqual(p('1/2 litre de lait'), [0.5, 'L', 'Lait']);
  assert.deepEqual(p('Une pincée de muscade'), [1, 'pincée(s)', 'Muscade']);
  assert.deepEqual(p('4 gousses d’ail'), [4, 'gousse(s)', 'Ail']);
  assert.deepEqual(p('pommes 2 kg'), [2, 'kg', 'Pommes']);
  assert.deepEqual(p('2 gruyère'), [2, '', 'Gruyère']);
  assert.equal(parseLine('100 g de beurre (doux)').note, 'doux');
});

test('dictée Siri → plusieurs articles', () => {
  const r = splitEntries('Ajoute du lait, des œufs et 2 kg de pommes aux courses');
  assert.deepEqual(r.map((x) => [x.name, x.qty, x.unit]), [['Lait', null, ''], ['Œufs', null, ''], ['Pommes', 2, 'kg']]);
  assert.deepEqual(splitEntries(''), []);
});

test('rayon deviné : historique, puis catalogue, puis mots-clés', () => {
  const aisleIds = new Set(['fruits', 'frais', 'epicerie', 'autre', 'perso']);
  assert.equal(guessAisleFrom('Lait', { history: [{ id: 'lait', aisleId: 'perso' }], aisleIds }), 'perso');
  assert.equal(guessAisleFrom('Quinoa', { catalog: [{ n: 'Quinoa', a: 'epicerie' }], aisleIds }), 'epicerie');
  assert.equal(guessAisleFrom('Pommes de terre', { aisleIds }), 'fruits');
  assert.equal(guessAisleFrom('Truc inconnu', { aisleIds }), 'autre');
});

test('recette publiée en JSON-LD (schema.org)', () => {
  const html = `<html><head><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},
    {"@type":"Recipe","name":"Crêpes &amp; sucre","recipeYield":["4","4 personnes"],"totalTime":"PT1H5M",
     "recipeIngredient":["250 g de farine","4 œufs","50 cl de lait"],
     "recipeInstructions":[{"@type":"HowToSection","itemListElement":[{"@type":"HowToStep","text":"Mélanger."},{"@type":"HowToStep","text":"Cuire."}]}],
     "keywords":"rapide, dessert"}]}</script></head></html>`;
  const r = recipeFromHtml(html);
  assert.equal(r.name, 'Crêpes & sucre');
  assert.equal(r.servings, 4);
  assert.equal(r.prepTime, 65);
  assert.deepEqual(r.ingredients, ['250 g de farine', '4 œufs', '50 cl de lait']);
  assert.deepEqual(r.steps, ['Mélanger.', 'Cuire.']);
  assert.equal(recipeFromHtml('<html>rien</html>'), null);
  assert.equal(isoMinutes('PT20M'), 20);
});

test('recette collée en texte', () => {
  const r = recipeFromText('Ingrédients\n200 g de farine\n3 œufs\n\nPréparation\n1. Mélanger\n2. Cuire 20 minutes');
  assert.deepEqual(r.ingredients, ['200 g de farine', '3 œufs']);
  assert.deepEqual(r.steps, ['Mélanger', 'Cuire 20 minutes']);
});

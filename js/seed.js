// Contenus de départ proposés à la création du foyer.
// Ce sont des SUGGESTIONS : rien n'est écrit dans le foyer tant que la famille ne les a pas acceptées.

export const STARTER_AISLES = [
  { id: 'fruits', name: 'Fruits et légumes', icon: 'apple' },
  { id: 'boulangerie', name: 'Boulangerie', icon: 'bread' },
  { id: 'frais', name: 'Frais', icon: 'milk' },
  { id: 'boucherie', name: 'Boucherie et poisson', icon: 'meat' },
  { id: 'epicerie', name: 'Épicerie', icon: 'jar' },
  { id: 'surgeles', name: 'Surgelés', icon: 'snow' },
  { id: 'boissons', name: 'Boissons', icon: 'bottle' },
  { id: 'hygiene', name: 'Hygiène', icon: 'drop' },
  { id: 'entretien', name: 'Entretien', icon: 'spray' },
  { id: 'bebe', name: 'Bébé', icon: 'baby' },
];
export const OTHER_AISLE = { id: 'autre', name: 'Autres', icon: 'tag' };

const C = (aisle, names) => names.split('|').map((n) => ({ n, a: aisle }));

/** Environ 150 articles courants, rangés par rayon. */
export const STARTER_CATALOG = [
  ...C('fruits', 'Pommes|Bananes|Poires|Oranges|Clémentines|Citrons|Kiwis|Raisin|Fraises|Avocats|Tomates|Tomates cerises|Concombre|Courgettes|Aubergines|Poivrons|Carottes|Pommes de terre|Oignons|Échalotes|Ail|Salade|Épinards|Brocoli|Chou-fleur|Champignons|Haricots verts|Poireaux|Patate douce|Persil|Basilic|Ciboulette|Gingembre'),
  ...C('boulangerie', 'Baguette|Pain de mie|Pain complet|Brioche|Croissants|Biscottes'),
  ...C('frais', 'Lait|Beurre|Œufs|Yaourts nature|Yaourts aux fruits|Fromage blanc|Crème fraîche|Emmental râpé|Comté|Mozzarella|Parmesan|Chèvre|Jambon blanc|Lardons|Pâte feuilletée|Pâte brisée|Houmous|Compotes|Crème dessert|Jus d\'orange frais'),
  ...C('boucherie', 'Poulet (filets)|Poulet entier|Steaks hachés|Bœuf haché|Rôti de porc|Saucisses|Côtelettes d\'agneau|Saumon|Cabillaud|Crevettes|Thon frais|Dinde (escalopes)'),
  ...C('epicerie', 'Pâtes|Spaghetti|Riz|Semoule|Quinoa|Lentilles|Pois chiches|Farine|Sucre|Sel|Poivre|Huile d\'olive|Huile de tournesol|Vinaigre|Moutarde|Mayonnaise|Ketchup|Sauce tomate|Tomates concassées|Concentré de tomate|Bouillon cube|Thon en boîte|Maïs|Céréales|Flocons d\'avoine|Confiture|Miel|Pâte à tartiner|Chocolat|Biscuits|Café|Thé|Levure chimique|Herbes de Provence|Curry|Paprika|Cumin|Lait de coco|Chips|Fruits secs'),
  ...C('surgeles', 'Petits pois|Haricots verts surgelés|Épinards surgelés|Frites|Pizza|Glaces|Poisson pané|Légumes pour poêlée|Fruits rouges surgelés'),
  ...C('boissons', 'Eau plate|Eau gazeuse|Jus de pomme|Jus d\'orange|Sirop|Lait végétal|Bière|Vin rouge|Vin blanc|Soda'),
  ...C('hygiene', 'Papier toilette|Mouchoirs|Dentifrice|Brosses à dents|Shampoing|Gel douche|Savon|Déodorant|Cotons|Coton-tiges|Rasoirs|Serviettes hygiéniques|Crème solaire|Pansements'),
  ...C('entretien', 'Liquide vaisselle|Tablettes lave-vaisselle|Lessive|Adoucissant|Éponges|Essuie-tout|Sacs poubelle|Nettoyant multi-usage|Javel|Papier aluminium|Film alimentaire|Sacs congélation|Piles|Ampoules'),
  ...C('bebe', 'Couches|Lingettes|Lait infantile|Petits pots|Liniment|Sérum physiologique'),
];

/** Modèles de tâches récurrentes. recurrence : voir js/recurrence.js */
export const STARTER_TASKS = [
  { title: 'Sortir les poubelles', recurrence: { type: 'weekly', days: [1, 4] } },
  { title: 'Sortir le tri sélectif', recurrence: { type: 'weekly', days: [3] } },
  { title: 'Lancer une machine de linge', recurrence: { type: 'interval', every: 3 } },
  { title: 'Étendre et plier le linge', recurrence: { type: 'interval', every: 3 } },
  { title: "Passer l'aspirateur", recurrence: { type: 'weekly', days: [6] } },
  { title: 'Vider le lave-vaisselle', recurrence: { type: 'daily' } },
  { title: 'Arroser les plantes', recurrence: { type: 'interval', every: 4 } },
  { title: 'Changer les draps', recurrence: { type: 'interval', every: 14 } },
  { title: 'Nettoyer la salle de bain', recurrence: { type: 'weekly', days: [0] } },
  { title: 'Vider le frigo des restes', recurrence: { type: 'weekly', days: [5] } },
  { title: 'Payer la cantine', recurrence: { type: 'monthly' } },
];

const I = (name, qty, unit, aisleId) => ({ name, qty, unit, aisleId });

/** Une dizaine de recettes familiales simples. Quantités pour `servings` personnes. */
export const STARTER_RECIPES = [
  { name: 'Pâtes à la bolognaise', servings: 4, prepTime: 35, tags: ['classique'],
    ingredients: [I('Spaghetti', 400, 'g', 'epicerie'), I('Bœuf haché', 400, 'g', 'boucherie'), I('Tomates concassées', 1, 'boîte', 'epicerie'), I('Oignons', 1, '', 'fruits'), I('Carottes', 1, '', 'fruits'), I('Parmesan', 50, 'g', 'frais')],
    steps: ['Faire revenir oignon et carotte hachés.', 'Ajouter la viande, puis les tomates ; mijoter 20 min.', 'Cuire les pâtes et servir avec le parmesan.'] },
  { name: 'Poulet rôti et pommes de terre', servings: 4, prepTime: 75, tags: ['week-end'],
    ingredients: [I('Poulet entier', 1, '', 'boucherie'), I('Pommes de terre', 1, 'kg', 'fruits'), I('Ail', 4, 'gousses', 'fruits'), I("Huile d'olive", 2, 'c. à s.', 'epicerie'), I('Herbes de Provence', 1, 'c. à s.', 'epicerie')],
    steps: ['Préchauffer le four à 200 °C.', 'Disposer le poulet et les pommes de terre en quartiers, arroser d\'huile.', 'Cuire 1 h 10 en arrosant de temps en temps.'] },
  { name: 'Quiche lorraine', servings: 4, prepTime: 50, tags: [],
    ingredients: [I('Pâte brisée', 1, '', 'frais'), I('Lardons', 200, 'g', 'frais'), I('Œufs', 3, '', 'frais'), I('Crème fraîche', 20, 'cl', 'frais'), I('Emmental râpé', 80, 'g', 'frais'), I('Salade', 1, '', 'fruits')],
    steps: ['Faire dorer les lardons.', 'Battre œufs et crème, ajouter lardons et fromage.', 'Verser sur la pâte, cuire 35 min à 180 °C.'] },
  { name: 'Curry de pois chiches', servings: 4, prepTime: 30, tags: ['végétarien', 'rapide'],
    ingredients: [I('Pois chiches', 2, 'boîtes', 'epicerie'), I('Lait de coco', 40, 'cl', 'epicerie'), I('Tomates concassées', 1, 'boîte', 'epicerie'), I('Oignons', 1, '', 'fruits'), I('Curry', 2, 'c. à s.', 'epicerie'), I('Riz', 300, 'g', 'epicerie'), I('Épinards', 200, 'g', 'fruits')],
    steps: ['Faire revenir l\'oignon avec le curry.', 'Ajouter pois chiches, tomates et lait de coco ; mijoter 15 min.', 'Incorporer les épinards, servir avec le riz.'] },
  { name: 'Croque-monsieur et salade', servings: 4, prepTime: 20, tags: ['rapide'],
    ingredients: [I('Pain de mie', 8, 'tranches', 'boulangerie'), I('Jambon blanc', 4, 'tranches', 'frais'), I('Emmental râpé', 100, 'g', 'frais'), I('Beurre', 30, 'g', 'frais'), I('Salade', 1, '', 'fruits')],
    steps: ['Beurrer le pain, garnir de jambon et fromage.', 'Cuire 10 min au four à 200 °C ou à la poêle.'] },
  { name: 'Saumon, riz et haricots verts', servings: 4, prepTime: 25, tags: ['rapide'],
    ingredients: [I('Saumon', 4, 'pavés', 'boucherie'), I('Riz', 300, 'g', 'epicerie'), I('Haricots verts', 500, 'g', 'fruits'), I('Citrons', 1, '', 'fruits')],
    steps: ['Cuire le riz et les haricots.', 'Poêler le saumon 4 min de chaque côté, arroser de citron.'] },
  { name: 'Soupe de légumes', servings: 4, prepTime: 40, tags: ['végétarien'],
    ingredients: [I('Poireaux', 2, '', 'fruits'), I('Carottes', 3, '', 'fruits'), I('Pommes de terre', 3, '', 'fruits'), I('Bouillon cube', 1, '', 'epicerie'), I('Crème fraîche', 10, 'cl', 'frais'), I('Baguette', 1, '', 'boulangerie')],
    steps: ['Éplucher et couper les légumes.', 'Cuire 25 min dans 1,5 l d\'eau avec le bouillon.', 'Mixer, ajouter la crème.'] },
  { name: 'Tacos maison', servings: 4, prepTime: 30, tags: ['fête'],
    ingredients: [I('Bœuf haché', 500, 'g', 'boucherie'), I('Tomates', 2, '', 'fruits'), I('Avocats', 2, '', 'fruits'), I('Salade', 1, '', 'fruits'), I('Emmental râpé', 100, 'g', 'frais'), I('Paprika', 1, 'c. à c.', 'epicerie'), I('Cumin', 1, 'c. à c.', 'epicerie')],
    steps: ['Cuire la viande avec les épices.', 'Préparer guacamole et garnitures.', 'Chacun compose son taco.'] },
  { name: 'Omelette aux champignons', servings: 2, prepTime: 15, tags: ['végétarien', 'rapide'],
    ingredients: [I('Œufs', 4, '', 'frais'), I('Champignons', 200, 'g', 'fruits'), I('Ciboulette', 1, 'botte', 'fruits'), I('Beurre', 10, 'g', 'frais')],
    steps: ['Faire sauter les champignons.', 'Verser les œufs battus, cuire à feu doux, parsemer de ciboulette.'] },
  { name: 'Gratin de pâtes au jambon', servings: 4, prepTime: 35, tags: ['enfants'],
    ingredients: [I('Pâtes', 400, 'g', 'epicerie'), I('Jambon blanc', 4, 'tranches', 'frais'), I('Crème fraîche', 20, 'cl', 'frais'), I('Emmental râpé', 150, 'g', 'frais')],
    steps: ['Cuire les pâtes.', 'Mélanger avec jambon, crème et la moitié du fromage.', 'Gratiner 15 min à 200 °C.'] },
  { name: 'Salade de lentilles', servings: 4, prepTime: 25, tags: ['végétarien'],
    ingredients: [I('Lentilles', 300, 'g', 'epicerie'), I('Échalotes', 2, '', 'fruits'), I('Carottes', 2, '', 'fruits'), I('Moutarde', 1, 'c. à s.', 'epicerie'), I('Vinaigre', 2, 'c. à s.', 'epicerie'), I('Persil', 1, 'botte', 'fruits')],
    steps: ['Cuire les lentilles 20 min.', 'Préparer une vinaigrette moutardée.', 'Mélanger avec échalotes, carottes râpées et persil.'] },
];

export const STARTER_SHORTCUTS = [
  { name: 'Salon', shortcut: 'Salon allumer', icon: 'sofa', color: 'apricot', favorite: true },
  { name: 'Tout éteindre', shortcut: 'Tout éteindre', icon: 'power', color: 'slate', favorite: true },
  { name: 'Soirée film', shortcut: 'Soirée film', icon: 'film', color: 'violet', favorite: false },
  { name: 'Bonne nuit', shortcut: 'Bonne nuit', icon: 'moon', color: 'blue', favorite: false },
];

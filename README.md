# Foyer

PWA familiale pensée pour iPhone : **courses**, **tâches**, **menus** et **raccourcis lumières Hue**, synchronisés en temps réel entre les téléphones du foyer.

HTML, CSS et modules ES, sans framework ni compilation. Firebase (Auth + Firestore, région UE) et hébergement GitHub Pages.

**Mise en service : voir [GUIDE.md](GUIDE.md).**

## Ce que fait l'app

- **Accueil** : salutation, repas du jour, courses en attente, mes tâches du jour, lumières favorites, activité récente de la famille.
- **Courses** :
  - plusieurs listes, articles groupés par rayon dans l'ordre de votre magasin ;
  - saisie naturelle (« 2 kg pommes ») avec autocomplétion qui devine le rayon ;
  - chaque article montre une note et la pastille de la personne qui l'a ajouté ;
  - coché, l'article passe « Dans le panier » (annulable) ; « Vider le panier » termine la course ;
  - articles fréquents ;
  - **mode « Au magasin »** : plein écran, gros boutons, écran qui reste allumé, progression ; la famille voit qui fait les courses ;
  - **ajout par Siri** (« Dis Siri, courses : du lait et des œufs »).
- **Tâches** :
  - personne assignée ou « n'importe qui », échéance, note ;
  - récurrence (chaque jour, certains jours de la semaine, chaque mois, tous les N jours) : terminer une tâche crée la suivante ;
  - vues *Mes tâches*, *Tout le foyer* et *Par personne*, triées en En retard, Aujourd'hui, Cette semaine et Plus tard ;
  - bilan bienveillant de la semaine, sans classement.
- **Menus** :
  - planning midi et soir par semaine (choix dans une liste ou glisser-déposer) ;
  - recettes avec portions, ingrédients, étapes, temps et étiquettes ;
  - « Ajouter les ingrédients de la semaine aux courses » regroupe les ingrédients identiques, ajuste aux portions et indique la recette d'origine ;
  - onglet « Idées » ;
  - **import d'une recette** depuis un lien (Marmiton, blogs…) ou un texte collé.
- **Maison** :
  - boutons lumières partagés, qui lancent des raccourcis iOS ;
  - famille : invitations par code de 48 h ou par lien, rôles admin et membre ;
  - profil, export et import JSON.
- **Notifications** (app installée, iOS 16.4+) : articles ajoutés par les autres, quelqu'un part au magasin, tâches du jour à 8 h. Chacun choisit ce qu'il reçoit.
- **Jamais vide** : suggestions de départ (10 rayons, environ 160 articles, 11 tâches, 11 recettes), états vides utiles, parcours d'accueil guidé.
- **Fiable hors ligne** : cache local Firestore, bandeau discret « Hors ligne · modifications en attente » qui n'affiche jamais « synchronisé » à tort. Transactions pour cocher un article et terminer une tâche récurrente, même à deux en même temps.

## Structure

```
index.html, manifest.webmanifest, sw.js   coquille, manifeste, service worker versionné
css/app.css                               thème Liquid Glass (sombre / clair selon iOS)
js/firebase-config.js                     ← le seul fichier à remplir
js/firebase.js, auth.js                   initialisation, connexion Google et lien e-mail
js/store.js                               état, écouteurs temps réel, indicateur de synchro
js/actions.js                             toutes les écritures (lots, transactions)
js/recurrence.js, migrations.js, seed.js  récurrences, migrations de schéma, contenu de départ
js/lights.js                              fournisseurs lumières (Raccourcis iOS ; Hue cloud prévu)
js/views/*.js                             écrans : onboarding, accueil, courses, tâches, menus, maison
vendor/firebase/                          SDK Firebase modulaire 13.4, copié pour le cache hors ligne
firestore.rules                           règles fermées par défaut, champs validés côté serveur
tests/rules.test.mjs                      tests des règles sur l'émulateur
js/parse.js                               analyse de texte partagée app/serveur (ingrédients, dictée, recettes web)
functions/                                fonctions serveur UE : notifications, Siri, import de recettes
```

## Développement

```powershell
npm install
```

```powershell
npm run emulators
```

```powershell
npm run serve
```

```powershell
npm run test:rules
```

Sur `localhost` et `127.0.0.1`, l'app utilise automatiquement les émulateurs : ouvrez les deux adresses pour tester avec deux comptes. Détails dans [GUIDE.md › étape 10](GUIDE.md#10-développer-et-tester-en-local-émulateurs).

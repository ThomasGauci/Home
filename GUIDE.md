# Foyer — guide de mise en service

Ce guide va de zéro à l'app installée sur les iPhone de la famille. Comptez environ 45 minutes la première fois.
Vous n'avez besoin que d'un compte Google, d'un compte GitHub et d'un ordinateur avec Node.js (18 ou plus).

1. [Créer le projet Firebase (région UE)](#1-créer-le-projet-firebase-région-ue)
2. [Activer les méthodes de connexion](#2-activer-les-méthodes-de-connexion)
3. [Renseigner la configuration dans l'app](#3-renseigner-la-configuration-dans-lapp)
4. [Déployer les règles de sécurité](#4-déployer-les-règles-de-sécurité)
5. [Publier sur GitHub Pages](#5-publier-sur-github-pages)
6. [Autoriser le domaine GitHub Pages](#6-autoriser-le-domaine-github-pages)
7. [Installer l'app sur l'iPhone et inviter la famille](#7-installer-lapp-sur-liphone-et-inviter-la-famille)
8. [Créer les raccourcis Hue sur l'iPhone](#8-créer-les-raccourcis-hue-sur-liphone)
9. [Publier une mise à jour](#9-publier-une-mise-à-jour)
10. [Développer et tester en local (émulateurs)](#10-développer-et-tester-en-local-émulateurs)
11. [Activer les fonctions serveur (notifications, Siri, import de recettes)](#11-activer-les-fonctions-serveur-notifications-siri-import-de-recettes)

Annexes : [Connexion Apple](#annexe-a--connexion-apple-plus-tard) · [Philips Hue cloud](#annexe-b--api-philips-hue-cloud-plus-tard) · [Sauvegarde](#annexe-c--sauvegarde-et-restauration) · [Dépannage](#annexe-d--dépannage)

---

## 1. Créer le projet Firebase (région UE)

1. Ouvrez <https://console.firebase.google.com> et cliquez sur **Créer un projet**.
2. Donnez-lui un nom, par exemple `foyer-famille`. Notez l'**identifiant du projet** affiché sous le nom (par exemple `foyer-famille-1a2b3`). Il servira plus loin.
3. Google Analytics : **désactivez-le**, l'app n'en a pas besoin.
4. Une fois le projet créé, dans le menu de gauche, ouvrez **Créer › Firestore Database** et cliquez sur **Créer une base de données**.
   - **Emplacement** : choisissez une région européenne, par exemple `eur3 (Europe)` (multi-région) ou `europe-west9 (Paris)`.
     **Ce choix est définitif**, vérifiez-le avant de valider.
   - **Mode** : choisissez **Démarrer en mode production**. Tout est alors fermé par défaut, ce qui est voulu : les vraies règles seront déployées à l'étape 4.
5. Restez sur le forfait gratuit **Spark** : il suffit largement pour une famille.

> Firebase Authentication n'a pas de région à choisir. Les données de l'app (listes, tâches, menus) sont toutes dans Firestore, donc dans la région UE choisie.

## 2. Activer les méthodes de connexion

Dans **Créer › Authentication**, cliquez sur **Commencer**, puis ouvrez l'onglet **Mode de connexion** :

1. **Google** : activez-le, choisissez l'adresse e-mail d'assistance, puis enregistrez.
2. **Adresse e-mail/Mot de passe** : activez-le, **et cochez aussi « Lien envoyé par e-mail (connexion sans mot de passe) »**. Enregistrez.
   Seul le lien est utilisé : personne n'a de mot de passe à retenir.
3. (Facultatif) Dans **Templates › Validation de l'adresse e-mail / Connexion par lien**, passez la langue en **français**.

Apple n'est pas activé pour l'instant (voir l'[annexe A](#annexe-a--connexion-apple-plus-tard)).

## 3. Renseigner la configuration dans l'app

1. Dans la console, ouvrez **⚙ Paramètres du projet** › onglet **Général** › **Vos applications**, puis cliquez sur l'icône **Web** `</>`.
2. Nom de l'application : `Foyer`. **Ne cochez pas** Firebase Hosting, car l'app sera hébergée sur GitHub Pages. Validez.
3. Firebase affiche un bloc `const firebaseConfig = { … }`. Copiez les six valeurs dans [js/firebase-config.js](js/firebase-config.js), à la place des `A_REMPLIR` :

```js
export const firebaseConfig = {
  apiKey: 'AIza…',
  authDomain: 'foyer-famille-1a2b3.firebaseapp.com',
  projectId: 'foyer-famille-1a2b3',
  storageBucket: 'foyer-famille-1a2b3.firebasestorage.app',
  messagingSenderId: '1234567890',
  appId: '1:1234567890:web:abc…',
};
```

C'est **le seul fichier à modifier**. Ces valeurs ne sont pas secrètes : elles identifient le projet, et la protection des données repose sur les règles Firestore de l'étape 4. On peut donc les publier sur GitHub.

## 4. Déployer les règles de sécurité

Les règles sont dans [firestore.rules](firestore.rules). Elles ferment tout par défaut, ne donnent accès à un foyer qu'à ses membres et valident chaque champ côté serveur.

Dans un terminal ouvert dans le dossier du projet :

```powershell
npm install
```

```powershell
npx firebase login
```

```powershell
npx firebase deploy --only firestore:rules,firestore:indexes --project foyer-famille-1a2b3
```

Remplacez `foyer-famille-1a2b3` par votre identifiant de projet. Gardez `--project` à chaque commande : le fichier `.firebaserc` pointe volontairement sur le projet fictif `demo-foyer`, réservé aux émulateurs.

Vérifiez dans la console, sous **Firestore › Règles**, que la date de publication vient de changer.

> Avant de redéployer des règles modifiées, lancez les tests : `npm run test:rules` (voir l'[étape 10](#10-développer-et-tester-en-local-émulateurs)).

## 5. Publier sur GitHub Pages

1. Sur <https://github.com/new>, créez un dépôt, par exemple `foyer`. Il peut être **public** (le code ne contient aucun secret) ou privé si votre offre GitHub permet Pages sur un dépôt privé.
2. Envoyez-y le contenu du dossier. Le fichier `.gitignore` écarte déjà `node_modules` et les journaux :

```powershell
git init
```

```powershell
git add .
```

```powershell
git commit -m "Foyer 1.0.0"
```

```powershell
git branch -M main
```

```powershell
git remote add origin https://github.com/VOTRE-PSEUDO/foyer.git
```

```powershell
git push -u origin main
```

3. Sur GitHub, ouvrez **Settings › Pages**. Sous **Build and deployment**, choisissez **Source : Deploy from a branch**, puis la **Branch : `main`** et le dossier **`/ (root)`**. Enregistrez.
4. Après une ou deux minutes, l'app est en ligne à l'adresse `https://VOTRE-PSEUDO.github.io/foyer/`.

Le fichier `.nojekyll` à la racine empêche GitHub de transformer le site : les fichiers sont servis tels quels. Il n'y a aucune étape de compilation.

## 6. Autoriser le domaine GitHub Pages

Sans cette étape, la connexion Google et le lien par e-mail sont refusés (erreur « domaine non autorisé »).

1. Dans la console Firebase, ouvrez **Authentication › Paramètres › Domaines autorisés**.
2. Cliquez sur **Ajouter un domaine** et saisissez `VOTRE-PSEUDO.github.io`, sans `https://` ni `/foyer`.
3. `localhost` est déjà dans la liste ; laissez-le pour le développement.

**Recommandé :** restreignez la clé API. Ouvrez <https://console.cloud.google.com/apis/credentials>, choisissez le même projet, puis la clé **Browser key (auto created by Firebase)**. Sous **Restrictions relatives aux applications › Sites Web**, ajoutez :

- `https://VOTRE-PSEUDO.github.io/*`
- `https://foyer-famille-1a2b3.firebaseapp.com/*`
- `http://localhost/*`

## 7. Installer l'app sur l'iPhone et inviter la famille

**Premier adulte (administrateur) :**

1. Sur l'iPhone, ouvrez `https://VOTRE-PSEUDO.github.io/foyer/` dans **Safari**.
2. Connectez-vous avec Google ou avec un lien par e-mail.
3. Choisissez **Créer un foyer**, puis indiquez votre prénom, votre couleur et le nom du foyer.
4. Gardez les suggestions de départ : rayons, catalogue d'environ 160 articles, tâches récurrentes et recettes. Vous pourrez tout modifier.
5. Installez l'app : touchez **Partager** ⬆︎, puis **Sur l'écran d'accueil**, puis **Ajouter**.
6. **Ouvrez Foyer depuis l'écran d'accueil et reconnectez-vous une fois.** Sur iPhone, l'app installée ne partage pas la session de Safari.

**Les autres membres :**

1. Dans **Maison › Famille › Inviter**, l'administrateur crée une invitation. Elle reste valable 48 heures.
2. Il l'envoie par **Partager** (Messages, WhatsApp…) ou fait recopier le code de 20 caractères.
3. Le membre ouvre le lien dans Safari, se connecte, choisit son prénom et sa couleur, puis installe l'app comme ci-dessus.

L'administrateur peut retirer un membre depuis **Maison › Famille**, en touchant son nom. L'accès de ce membre est coupé immédiatement, y compris sur un téléphone hors ligne dès qu'il se reconnecte.

> **Lien de connexion par e-mail et app installée.** Sur iPhone, un lien reçu par e-mail s'ouvre toujours dans Safari, jamais dans l'app installée. Si vous demandez le lien depuis l'app installée, celle-ci propose **« Coller le lien »** : dans Mail, faites un appui long sur le bouton du message, choisissez **Copier le lien**, puis collez-le dans Foyer.
> Pour l'app installée, la connexion **Google** est la plus simple.

## 8. Créer les raccourcis Hue sur l'iPhone

L'app ne pilote pas les lampes directement. Chaque bouton de **Maison › Lumières** lance un **raccourci iOS du même nom**, et c'est ce raccourci qui pilote vos lampes Hue. Les boutons sont partagés dans le foyer, mais **chaque iPhone doit avoir ses propres raccourcis**, avec exactement le même nom.

### Prérequis

- Les lampes Hue sont reliées à un **pont Hue** (Hue Bridge) et visibles dans l'app **Philips Hue**.
- Optionnel : relier le pont à l'app **Maison** (dans l'app Hue : **Paramètres › Siri & Apple Maison**).

### Créer un raccourci (exemple : « Salon allumer »)

1. Ouvrez l'app **Raccourcis** et touchez **+**.
2. Touchez **Ajouter une action**, puis choisissez l'une des deux options :
   - **avec l'app Hue** : cherchez « Hue », puis choisissez par exemple **Allumer ou éteindre une pièce** ou **Définir une scène**, avec la pièce **Salon** ;
   - **avec l'app Maison** : cherchez **Contrôler la maison**, choisissez les lampes ou une scène du salon, puis réglez l'état voulu.
3. Touchez le nom en haut, puis **Renommer**, et tapez **exactement** le nom indiqué sous le bouton dans Foyer (Raccourci « Salon allumer », réglable dans le champ **Nom exact du raccourci sur l'iPhone**) : `Salon allumer`. Majuscules, accents et espaces comptent.
4. Touchez **OK**.
5. Dans Foyer, touchez le bouton **Salon**. Au premier lancement, iOS demande d'autoriser Foyer à ouvrir Raccourcis : touchez **Ouvrir**.

Si vous gardez les boutons de départ, créez de la même façon `Salon allumer`, `Salon éteindre`, `Bonne nuit` et `Tout éteindre`. Dans Foyer, le bouton **Comment créer un raccourci Hue ?** (ou l'icône ⓘ de l'onglet Maison) rappelle ces étapes.

### Ce qu'il faut savoir

- **L'app Raccourcis s'ouvre brièvement**, puis iOS revient dans Foyer, qui affiche « Raccourci lancé ». C'est une contrainte d'iOS : une app web ne peut pas lancer un raccourci de façon invisible.
- **Foyer n'affiche jamais si une lampe est allumée ou éteinte.** Elle ne peut pas le savoir. Si le raccourci échoue (nom introuvable, par exemple), Foyer l'indique.
- **Hors de la maison :** cela fonctionne avec le pont Hue relié au compte Hue (accès à distance activé dans l'app Hue). Avec l'app Maison, il faut un **concentrateur domestique**, c'est-à-dire un HomePod ou une Apple TV restés à la maison.
- Sur ordinateur ou Android, les boutons s'affichent mais ne peuvent rien lancer.

## 9. Publier une mise à jour

1. Modifiez les fichiers.
2. **Changez `VERSION`** en haut de [sw.js](sw.js), par exemple `'1.0.1'`. Sans ce changement, les téléphones gardent l'ancienne version en cache.
3. Ajoutez tout nouveau fichier JS ou CSS à la liste `ASSETS` de [sw.js](sw.js).
4. Faites un `git commit` puis un `git push`. À la prochaine ouverture, l'app propose **« Mettre à jour »**.
5. Si une mise à jour change la forme des données, ajoutez une migration dans [js/migrations.js](js/migrations.js) et augmentez `SCHEMA_VERSION`. Le premier membre qui ouvre la nouvelle version l'applique pour tout le foyer.

## 10. Développer et tester en local (émulateurs)

L'app bascule **automatiquement** sur les émulateurs Firebase quand elle est ouverte sur `localhost` ou `127.0.0.1`. Le vrai projet n'est donc jamais touché en local.

Prérequis : Node.js 18 ou plus, et **Java 17 ou plus** pour les émulateurs.

```powershell
npm install
```

```powershell
npm install --prefix functions
```

```powershell
npm run emulators
```

Dans un second terminal :

```powershell
npm run serve
```

- App : <http://localhost:5173>. Pour un second compte en parallèle, ouvrez <http://127.0.0.1:5173> : c'est une origine différente, donc une session séparée.
- Interface des émulateurs : <http://127.0.0.1:4000>. Les liens de connexion par e-mail y apparaissent, sous **Authentication**, car aucun e-mail n'est réellement envoyé.
- Tests des règles de sécurité (15 tests : membres, personnes extérieures, invitations, champs validés, rôles) :

```powershell
npm run test:rules
```

- Tests de l'analyse de texte et des fonctions serveur (Siri, résumé des courses, tâches du jour, « Au magasin », import de recettes) :

```powershell
npm run test:server
```

- Les fonctions HTTP tournent dans l'émulateur (port 5001). Les fonctions planifiées (résumé des courses, rappel de 8 h) n'y sont pas déclenchées automatiquement : elles sont couvertes par `npm run test:server`.

À savoir :

- Le projet utilise `firebase-tools` 13, compatible avec Java 17. Les versions 14 et suivantes demandent **Java 21**. Si Java 21 est installé, vous pouvez mettre à jour : `npm i -D firebase-tools@latest`.
- L'émulateur Firestore écoute sur le port **8181**, et non 8080, pour éviter un conflit fréquent. Les ports se règlent dans [firebase.json](firebase.json) et [js/firebase.js](js/firebase.js).
- Les données des émulateurs sont effacées à chaque arrêt.
- Si l'app semble bloquée sur d'anciennes données après un redémarrage des émulateurs, videz les données du site dans le navigateur (cache IndexedDB).
- Pour tester en local contre le **vrai** projet, mettez `useEmulators` à `false` dans [js/firebase-config.js](js/firebase-config.js).

## 11. Activer les fonctions serveur (notifications, Siri, import de recettes)

Trois nouveautés passent par de petites fonctions serveur hébergées par Firebase, en Europe (`europe-west1`, Belgique) :

- les **notifications** : articles ajoutés, quelqu'un part au magasin, tâches du jour à 8 h ;
- l'**ajout par Siri sans ouvrir l'app** ;
- l'**import d'une recette depuis un lien**.

Le mode **« Au magasin »**, l'ajout par Siri **en ouvrant l'app** et le **collage d'une recette en texte** fonctionnent déjà sans elles.

### 11.1 Passer au forfait Blaze

Les fonctions serveur exigent le forfait **Blaze** (paiement à l'usage). Pour une famille, l'usage reste dans les quotas gratuits : quelques milliers d'appels par mois, pour un quota gratuit de 2 millions.

1. Dans la console Firebase, en bas à gauche, cliquez sur **Forfait Spark › Mettre à niveau**, puis choisissez **Blaze** et associez un compte de facturation Google Cloud. C'est à vous de faire cette étape : elle demande un moyen de paiement.
2. **Recommandé :** créez une alerte budgétaire. Dans <https://console.cloud.google.com/billing>, ouvrez **Budgets et alertes**, puis créez un budget de **1 €** avec alerte par e-mail.

### 11.2 Enregistrer la clé secrète des notifications

La clé privée des notifications a été générée sur votre ordinateur, dans `functions/.secret.local`. Ce fichier n'est **jamais envoyé sur GitHub**. Copiez la valeur qui suit `VAPID_PRIVATE_KEY=`, puis lancez :

```powershell
npx firebase functions:secrets:set VAPID_PRIVATE_KEY --project home-754d8
```

Collez la valeur quand elle est demandée. La clé publique correspondante est déjà dans [js/firebase-config.js](js/firebase-config.js) et [functions/config.js](functions/config.js).

### 11.3 Déployer

```powershell
cd functions
```

```powershell
npm install
```

```powershell
cd ..
```

```powershell
npx firebase deploy --only functions,firestore --project home-754d8
```

Au premier déploiement, Firebase active les services nécessaires (Cloud Functions, Cloud Build, Cloud Scheduler, Secret Manager) : comptez quelques minutes. S'il demande s'il doit nettoyer les anciennes images de conteneurs, répondez **Oui** avec **1 jour**.

### 11.4 Allumer les fonctions dans l'app

Dans [js/firebase-config.js](js/firebase-config.js), passez `serverFeatures` à `true`, augmentez `VERSION` dans [sw.js](sw.js), puis publiez (étape 9).

### 11.5 Sur l'iPhone

- **Notifications** : ouvrez Foyer **depuis l'écran d'accueil** (iOS 16.4 ou plus), puis **Maison › Notifications › Activer sur cet appareil**, et autorisez. Touchez **Envoyer un test**. Chaque personne active les notifications sur son propre iPhone et choisit ce qu'elle veut recevoir.
- **Siri** : **Maison › Ajouter aux courses avec Siri**. Créez votre code personnel, puis suivez les 4 étapes affichées pour créer le raccourci « Courses ». Ensuite, dites « Dis Siri, courses », puis « du lait et des œufs ». Chaque code est personnel et révocable depuis le même écran.
- **Recettes** : **Menus › +**, collez le lien d'une recette (Marmiton, 750g, la plupart des blogs), puis touchez **Importer**. Relisez les ingrédients avant d'enregistrer.

À savoir :

- Le **résumé des courses** part au plus toutes les 10 minutes et regroupe les ajouts : pas une notification par article. On n'est jamais prévenu de ses propres ajouts.
- Si un site de recettes ne publie pas sa recette dans un format standard, l'import échoue proprement : utilisez **Coller le texte d'une recette**.
- Pour tout arrêter : `npx firebase functions:delete itemsDigest taskReminders storeStarted quickAdd importRecipe testPush --project home-754d8`, puis remettez `serverFeatures` à `false`.

---

## Annexe A — Connexion Apple (plus tard)

Prévue mais non activée, car elle exige un compte **Apple Developer** payant. Le moment venu :

1. Dans Apple Developer, créez un **Services ID**, une **clé Sign in with Apple** et déclarez le domaine `foyer-famille-1a2b3.firebaseapp.com` avec l'URL de retour `https://foyer-famille-1a2b3.firebaseapp.com/__/auth/handler`.
2. Dans Firebase, ouvrez **Authentication › Mode de connexion › Apple**, activez la méthode et renseignez le Services ID, l'Team ID, l'ID de clé et la clé privée.
3. Dans [js/firebase-config.js](js/firebase-config.js), mettez `enableAppleSignIn = true`, puis complétez `signInApple` dans [js/auth.js](js/auth.js) sur le modèle de `signInGoogle`, avec `new OAuthProvider('apple.com')`.

## Annexe B — API Philips Hue cloud (plus tard)

L'architecture est prête : [js/lights.js](js/lights.js) définit des « fournisseurs ». `ShortcutsProvider` est le fournisseur actuel. `HueCloudProvider` est une coquille à compléter avec la connexion OAuth2 Philips Hue, la liste des pièces et scènes, les commandes et la lecture de l'état.

Un bouton garde la même forme et indiquera seulement `provider: 'hue-cloud'` et une `target`. C'est le seul cas où l'app pourra afficher un vrai état allumé ou éteint. Il faudra un compte développeur Hue et, pour garder le secret OAuth hors du navigateur, une petite fonction serveur (Cloud Functions, région UE).

## Annexe C — Sauvegarde et restauration

**Maison › Exporter les données** télécharge un fichier JSON avec les listes, articles, rayons, catalogue, tâches, recettes, menus et boutons. Le fichier précise s'il a été lu depuis le serveur ou seulement depuis le cache hors ligne.

**Maison › Restaurer une sauvegarde** est réservé à l'administrateur. Il **remplace** le contenu du foyer par celui du fichier, mais conserve les membres et le fil d'activité. Les fichiers d'anciennes versions sont mis à niveau automatiquement.

## Annexe D — Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| Écran « Presque prêt — Foyer doit être relié à votre projet Firebase » | `A_REMPLIR` encore présents | [Étape 3](#3-renseigner-la-configuration-dans-lapp) |
| « Ce domaine n'est pas autorisé dans Firebase » | Domaine GitHub Pages absent | [Étape 6](#6-autoriser-le-domaine-github-pages) |
| « Accès refusé » partout | Règles non déployées, ou membre retiré | [Étape 4](#4-déployer-les-règles-de-sécurité) ; demander une nouvelle invitation |
| Le lien e-mail ouvre Safari et non l'app | Comportement normal d'iOS | « Coller le lien » dans l'app, ou utiliser Google |
| « Le raccourci n'a pas pu s'exécuter » | Nom du raccourci différent sur cet iPhone | Renommer le raccourci exactement comme le bouton |
| L'app ne se met pas à jour | `VERSION` de `sw.js` inchangée | [Étape 9](#9-publier-une-mise-à-jour) |
| Bandeau « Hors ligne · modifications en attente » | Pas de réseau | Rien à faire : l'envoi reprend tout seul au retour du réseau |

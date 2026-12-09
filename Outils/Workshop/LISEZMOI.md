# Le Workshop : conventions des outils

Des outils autonomes qui partagent **le dossier de données** (`Outils/Workshop/donnees/`, l'espace de travail) et la liste de tâches (`taches.db`). Plan complet (archivé) : `Archives/Workshop/PLAN-ATELIER.md`.
Vision (archivée) : `Archives/Workshop/VISION-OUTILS.md`.  Palier 1 = la base qui marche ; les outils sont des prototypes pour communiquer la vision.

| Outil | Dossier | Port | Palier 1 |
|---|---|---|---|
| ~~Babillard (l'ancien outil)~~ | `Archives/Atelier/Page-port-47840/` | 47840 (arrêté le 28 nov. 2026) | remplacé par l'Accueil (48000) ; « Babillard » ne désigne plus que le widget du Workshop (liens rapides vers ce qui demande l'attention de Steve) |
| Catalogue | `Outils/TriCatalogue/` (existant) | 47831 | fait (recherche, à corriger, tags, crédits) |
| SoulForge (prototype du parcours) | `Outils/Workshop/SoulForge/` | 47841 | parcours guidé, « personnage complet » |
| Crazy Threads (prototype) | `Outils/Workshop/CrazyThreads/` | 47842 | photo vers pièces taguées |
| Perfect Motion | `Outils/Workshop/PerfectMotion/` | module (48000, `/m/perfectmotion/`) | voir et trier toutes les animations du Catalogue (23 nov. 2026) |
| Voice Forge | `Outils/Workshop/VoiceForge/` | 47844 | fiches de voix (laboratoire de voix) |
| Jukebox | `Outils/Workshop/Jukebox/` | 47845 | bibliothèque musicale et fiches de prompts |

Les outils de ce dossier sont des applications locales **Node.js sans dépendance** (127.0.0.1 seulement), avec une page HTML.
Elles ne remplacent pas les projets Unreal SoulForge / Crazy Threads (`Outils/MetaHuman/SoulForge`, `Outils/MetaHuman/CrazyThreads`) : ce sont les
prototypes autonomes du parcours, empaquetables (copier `noyau/` + le dossier de l'outil).

**Principes d'interface communs** (éliminer en maintenant 2 s, garder avec confirmation et choix mémorisés, suggestions en pastilles, loupe dans le champ, dictée Ctrl+Espace, icônes…) : voir `PRINCIPES-INTERFACE.md`. Le noyau fournit déjà la dictée, les icônes et le message « Quitter, puis relance l'outil » quand un serveur est plus vieux que sa page.

## Langue de l'interface (anglais par défaut, Steve 28 nov. 2026, 0 h 13)
L'interface de tous les outils web du Workshop est **en anglais par défaut** (démos, captures). Sélecteur **🌐 EN | FR** en haut à droite de l'Accueil (48000, `#choixLangue` à côté de l'horloge) et dans la colonne de gauche du Catalogue. Le choix est **commun à tous les ports** : `noyau/langue/choix.json` (absent = anglais), plus `localStorage` ; les outils ouverts dans l'Accueil suivent tout de suite.
- Module : `noyau/langue/` — `langue.js` (client), `serveur.js` (routes servies par l'Accueil, `creerServeur` et le Catalogue : `GET /langue/langue.js`, `GET /langue/<code>.json`, `GET|POST /langue/choix` = `/api/langue`), un dictionnaire par langue (`en.json`, `fr.json`).
- **Ajouter une langue = ajouter un `<code>.json`** (mêmes clés que `en.json`, plus `"_meta": { "nom", "court" }`) : le sélecteur se construit seul.
- Dans une page : `<script src="/langue/langue.js"></script>` en premier (dans `<head>`), `<html lang="en">`, texte anglais par défaut, puis `data-i18n="cle"` (texte), `data-i18n-html="cle"`, `data-i18n-attr="title:cle;placeholder:cle2;aria-label:cle3"`. Dans le JS : `Langue.t('cle', { n })` (l'Accueil : `tl()`, le noyau : `tc()`), et `Langue.surChangement(fn)` pour redessiner ce qui est construit en JS.
- On traduit **seulement l'interface** (boutons, titres, étiquettes, messages, infobulles, aria). Pas les noms des bots, ni le contenu de la base (tâches, souhaits, fiches, questions), ni les noms de fichiers, ni le contenu des jeux. Les noms de dossiers restent dans la langue d'origine.
- Test : `node noyau/langue/test-langue.js` (mêmes clés `en` / `fr`, aucune chaîne `fr` dans `en.json`, tout texte visible des pages traitées passe par `data-i18n`, chaque clé du JS existe).

## Structure d'un outil
```
Outils/Workshop/<outil>/
  serveur.js    require('../noyau/noyau.js') ; appelle creerServeur({nom, port, dossierOutil: __dirname, api})
  index.html    <link rel="stylesheet" href="/workshop.css"> ... <script src="/workshop.js"></script> ; await enTete('Nom')
  Lancer.bat    démarre le serveur et ouvre le navigateur
  LISEZMOI.md   mode d'emploi court + limites connues
```

## Noyau (`noyau/noyau.js`)
- `donnees()`, `dossierCatalogue()` : le dossier de données par défaut est `Outils/Workshop/donnees/` (variable `GROK_DONNEES` pour un autre, essais seulement ; l'ancienne `BABILLARD` marche encore).
- `creerArticle({rayon, nom, id, fiche})` crée `catalogue/<rayon>/<nom>/fiche.json` (+ `Essais/`) sans jamais écraser.
- `listerArticles({rayon, type})`, `majFiche(dir, fn)`, `ecrireFichierArticle(dir, sous, nom, base64)` (images, sons, modèles).
- `journal(outil, action, détail)`, `lirePerks()`, `envoyer(res, code, obj)`, `slug(texte)`.
- Fichiers servis par `/fichier?chemin=` (modèles .glb, images, sons) seulement sous le dossier de données.
- Client : `workshop.js` (`$`, `esc`, `api`, `toast`, `fichierEnBase64`, `urlFichier`, `enTete(titre)`), `workshop.css`.
- Visualiseur 3D : `<script type="module" src="/model-viewer.min.js"></script>` puis `<model-viewer camera-controls src="...">`.

## Format de fiche (extension du format du catalogue)
`id, nom, rayon, type, statut, origine, tags[], contextes[], stats{}, corrections[], historique[], note` + champs propres à l'outil.
Statuts : `a-valider`, `retenu`, `a-corriger`, `elimine`.
**type** : `personnage`, `vetement`, `animation`, `voix`, `musique`, `objet`.
Un personnage complet : `corps`, `posture`, `animations[]`, `vetements_defaut[]`, `sous_tenue`, `voix`.

## Règles
- Rien ne s'efface (statut `elimine` ou « à corriger » avec note). Pas de suppression de fichier.
- Aucun secret (clé d'API) dans les journaux ni les bases ; dans un fichier du dépôt, `finir` le refuse (`noyau/verif-gardes.js`).
- Les fournisseurs (IA) sont des adaptateurs désactivés par défaut : le palier 1 fonctionne **sans** compte ni jeton.
- L'interface suit la langue du navigateur (`fr` et `en` disponibles), sobre. Pas de nudité ni de contenu sexuel.
- Tout outil fournit : un serveur de test possible (variables `WORKSHOP_PORT`, `WORKSHOP_NOIDLE=1`, `GROK_DONNEES=<dossier de test>`).

---

## Lancer, redémarrer, tâche planifiée (ancien accueil/LISEZMOI.md)

# Accueil du Workshop

Une seule page pour tout le réseau local (PC, tablette, téléphone) : la scène du bureau avec les bots, le tiroir Wishlist, le Classeur, le Babillard, le cadran, le jukebox, et les outils affichés DANS l'Accueil (relais `/outil/<id>/` ou modules `/m/<id>/`). Node.js seul, sans dépendance. L'Accueil lit ; il n'écrit dans `taches.db` que par le noyau (`noyau/taches.js`, `noyau/genie.js`), au nom de Steve (`qui = atelier`).

## Lancer, redémarrer

- Port : **48000** (`WORKSHOP_PORT` pour un autre port). Écoute sur `0.0.0.0`, réseau privé seulement (hôte et `Origin` vérifiés).
- Tâche planifiée **« Workshop - Accueil »** : à l'ouverture de session, lance `garde-accueil.ps1`, qui relance `node serveur.js` (avec `WORKSHOP_PORT=48000`) toutes les 15 s si rien n'écoute sur 48000. Une seule garde (mutex). Journal : `%LOCALAPPDATA%\Atelier\garde-accueil.log`. Installer / retirer : `installer-garde.ps1 [-Retirer]`.
- Redémarrer (après un changement de code serveur) :
  1. arrêter le processus qui écoute sur 48000 : `Get-NetTCPConnection -LocalPort 48000 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }` ;
  2. `Start-ScheduledTask -TaskName 'Workshop - Accueil'` ;
  3. vérifier : `GET http://127.0.0.1:48000/api/ping` doit répondre `{ ok: true, outil: 'Accueil' }`.
- Un changement de page seulement (`accueil.js`, `scene.js`, `.css`…) ne demande pas de redémarrage : la page compare `/api/version` et se recharge.
- Ouvrir la fenêtre : raccourci du bureau → `Ouvrir-Workshop.vbs` → `Ouvrir-Workshop.ps1` (démarre le serveur s'il ne répond pas, puis Chrome en mode application). `Lancer.bat` : même chose, plus simple.

## Fichiers

- `serveur.js` : le serveur (statiques, relais des outils, modules, API, flux SSE, publication des conflits) ; il porte aussi l'horloge de Genie (`noyau/genie.js` : un tic par seconde, seul chemin d'envoi des tâches aux bots ; `WORKSHOP_HORLOGE=0` la coupe, jamais sur une instance d'essai).
- `index.html`, `accueil.js`, `accueil.css` : la page (fenêtres, outils dans un cadre, tiroir Wishlist, Classeur, panneaux des bots).
- `bureau.js` : dessin du bureau et caméra (glisser, pincer, molette).
- `scene.js` : la scène 1920 × 1080 (bots, bulles, sceau ✔, nuage ☁️, cadran, jukebox, liège du Babillard).
- `postes.js` : disposition et données de la scène (postes, bots, couches d'images, musique de repli). Lu aussi par l'observateur.
- `musique.js` : jukebox du bureau (chansons validées, un seul lecteur audio).
- `clic-fenetre.js` : décision d'un toucher quand une fenêtre est ouverte.
- `observateur.js` : observateur pur (registres, arborescence, CLI vivants) ; n'écrit que `conflits.json`.
- `temoin-cli.js` : fonctions pures qui lisent la ligne de commande d'un CLI vivant (bot, outil, passe).
- `erreurs.js` : journal des erreurs du serveur (`donnees/erreurs-accueil.txt`, hors git ; URL et clés masquées).
- `outil-a-jour.js` : un outil relayé est-il périmé (à redémarrer avant ouverture) ?
- `photo-arborescence.js` : produit et tient le papier de référence `arborescence.json` (`--remplacer`, `--enregistrer <chemin>`, `--ajouter-nouveaux` pour le ménage : les dossiers nouveaux dont le parent est déjà dans la photo). Les essais `Outils/Workshop/tmp-*` ne sont pas inscrits. Le brouillon va dans `os.tmpdir()` / `%TEMP%`, pas dans le dépôt. L'Accueil lance `--ajouter-nouveaux` au démarrage (sauf instance d'essai).
- `arborescence.json` : papier de référence de l'arborescence (repli si aucun papier n'est trouvé ailleurs).
- `conflits.json` : rapport de conflits de l'observateur ; `conflits-publies.json` : ids déjà publiés (hors git).
- `assets/` : images, sons et vidéo de la scène (servis sous `/assets/<nom>`, un seul niveau).

## Routes principales

- `GET /api/ping` : vivant. `GET /api/version` : empreinte du code de la page.
- `GET /api/bureau` : état complet du bureau (bots, cadran, questions ouvertes, urgentes, statut de chaque bot).
- `GET /api/flux` : flux SSE. À la connexion, l'état complet (`bureau`, `conflits`), puis seulement les différences ; recalcul à chaque changement vu par l'observateur, à chaque geste, et toutes les 20 s s'il y a un client.
- `GET /api/statuts-bots` : statut de chaque bot (`noyau/statut-bots.js`).
- `GET /api/wishlist`, `GET /api/wishlist/journal`, `POST /api/wishlist/geste` : tableau et tri de Steve (`taches.js trier`).
- `POST /api/souhait` : « ✨ Wish » / « ⚡ Wish urgent » → Genie (`taches.js souhait`) ; la base seulement, l'horloge envoie la tâche au tic suivant.
- `POST /api/taches` : demande directe de Steve (`taches.js ajouter`). `POST /api/taches/<id>/valider|rouvrir`. `GET /api/taches/projets`.
- `GET /api/questions`, `POST /api/questions/<Q-…>/repondre` : questions ouvertes et réponse de Steve.
- `POST /api/rythme` : cadran (geste confirmé) → `genie.ecrireVitesse` (la variable seulement ; le tic suivant l'applique).
- `GET /api/etats` : libellés des états officiels (`noyau/etats.js`).
- `GET /api/conflits`, `GET /api/arborescence`, `GET /api/arbre` : conflits, papier de référence, arbre.
- `GET /api/classeur`, `/api/classeur/<tiroir>`, `/api/classeur/regles`, `/api/classeur/personnages[...]` : Classeur, lecture seule.
- `GET /api/outils`, `POST /api/ouvrir/<id>`, `GET /api/fraicheur/<id>` : outils relayés (Catalogue, le jeu : projet de la table projects qui a un port).
- `GET /api/jukebox`, `/api/jukebox/audio/<id>` : chansons validées (Range).
- `/outil/<id>/…` : relais (Catalogue 47831, le jeu : port lu dans la table projects). `/m/<id>/…` : modules (perfectmotion, soulforge, voiceforge, crazythreads, jukebox). `/visionneuse/*`, `/api/visionneuse/*` : visionneuse (`noyau/visionneuse`). Langue : voir `../noyau/langue/`.

## Sources de données

- **`taches.db`** (`Outils/Workshop/donnees/`, via `noyau/taches.js`) : seule source des tâches, de la wishlist, de la variable de Genie, des passes, des questions et des validations. Aucune copie JSON ou MD n'est lue.
- **Statut d'un bot** : `noyau/statut-bots.js`, depuis `taches.db` seulement. Une passe vivante = au travail ; question ouverte ou tâche bloquée = en attente ; sinon au repos. La seule minuterie est le bail de la passe (120 min par défaut).
- **Nuage ☁️** : l'observateur relève toutes les 10 s les `claude.exe` / `grok.exe` vivants (un PowerShell de fond) ; `temoin-cli.js` lit le bot dans le prompt (`[NomDuBot]`). Le nuage s'affiche près du bot, sans animation. Il ne change jamais le statut.
- **Cadran** : affiche la variable de Genie (champ `rythme` de `/api/bureau`, nom gardé) ; il ne l'écrit qu'en appelant Genie (`POST /api/rythme` → `noyau/genie.js`). Ce qui se passe ensuite (qui reçoit une tâche) est décidé par l'horloge de Genie seule.
- `classeur.db` : règles et personnages (lecture seule ici).

## Envoi des tâches

Aucun bouton ne réveille un bot. L'horloge de Genie (dans ce serveur) est le seul chemin d'envoi : chaque seconde, elle donne une tâche à chaque bot joignable (webhook présent dans `.keys/webhooks/`, voir son README) qui n'a pas de passe ouverte, selon la vitesse. Souhait, demande, réponse, rouvrir et cadran ne font qu'écrire la base. Simulation sans rien envoyer : `node Outils/Workshop/noyau/genie.js tour`.

## Conflits d'arborescence

L'observateur compare l'arborescence réelle au papier de référence (`arborescence.json` des données, sinon `Regles/`, sinon celui d'ici). Un conflit a un id stable et se résout seul quand la cause disparaît. Les conflits rouges nouveaux sont publiés comme question pour le coordonnateur dans `taches.db` (une question par fenêtre de 60 s, 20 par jour au plus ; jamais deux fois le même id). L'Accueil ne déplace, ne renomme et n'efface jamais rien. `ACCUEIL_ESSAI=1` : instance d'essai, aucune publication.

## Tester

Un fichier de test ciblé, avec node, depuis la racine du dépôt (bases et dossiers temporaires, jamais la vraie base) :
`node Outils/Workshop/accueil/test-taches-accueil.js` (ou `test-souhait.js`, `test-babillard-mur.js`, `test-erreurs-accueil.js`, `test-publication-conflits.js`, `test-observateur-preuves.js`, `test-observateur-bots.js`, `test-photo-arborescence.js`, `test-temoin-cli.js`, `test-clic-fenetre.js`, `test-menu-titre.js`, `test-outil-a-jour.js`, `test-classeur-accueil.js`, `test-documents-classeur.js`, `test-personnages-classeur.js`, `test-visionneuse-accueil.js`). Variables d'essai : `WORKSHOP_PORT`, `ACCUEIL_ESSAI=1`, `GROK_TACHES_DB`, `GROK_DONNEES`, `ACCUEIL_CONFLITS`, `ACCUEIL_PUBLIES`, `ACCUEIL_WEBHOOKS`, `WORKSHOP_ASSETS`, `WORKSHOP_POSTES`.

## Interdits pour les bots

- Ne jamais écrire dans `taches.db` autrement que par `noyau/taches.js` / `bot.js` / `genie.js`. Aucun fichier miroir (JSON, MD) des tâches, de la variable de Genie ou des statuts.
- Ne pas ajouter de minuterie ni d'état en booléens : un état = une machine de `noyau/etats.js`.
- Ne pas lancer une deuxième instance sur 48000, ni d'essai sans `ACCUEIL_ESSAI=1` et une base temporaire.
- Ne jamais journaliser ni afficher une URL de webhook, une clé ou un en-tête.
- `noyau/langue/`, `Outils/TriCatalogue/`, `Wiki_*` : `finir` refuse sans `--go-steve` (`noyau/verif-gardes.js`).

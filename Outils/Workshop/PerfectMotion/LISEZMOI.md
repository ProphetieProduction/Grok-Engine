# Perfect Motion

L'atelier qui **corrige une animation**, sur le modèle de ton choix, **sans Blender** (Steve, 23-26 nov. 2026). Module du Workshop :
il vit dans le serveur du Workshop (`/m/perfectmotion/`, la caméra du plateau de tournage), sans port ni processus à lui.
Le **tri** des animations (garder, à corriger, éliminer) se fait au **Catalogue** ; le lien « Ouvrir dans Perfect Motion ↗ » y mène.

## Utilisation
- À gauche : **les animations du modèle choisi** (le dossier où elles sont rangées = son corps). « Communes à tous » = bibliothèques sans corps (Quaternius…), « Toutes » = tout le Catalogue (600 premières). **Cliquer une animation propre à un corps met ce corps** ; changer de modèle rejoue la même animation chez le nouveau, s'il l'a (26 nov. 2026).
- **Modèle** : n'importe quel corps riggé UE5 du Catalogue (homme et femme de base, races, robots) ; le choix est retenu.
- **Vitesse** : ×0,25 à ×2. **Ligne de temps** : glisser pour aller à un instant (pause) ; Espace = lecture / pause.
- **Corriger un os** (le genou qui dépasse…) : choisir l'os (groupés : jambes, bras, colonne, tête, doigts ; un repère orange le montre),
  puis trois curseurs (avant/arrière, côté, torsion, ±90°) sur **toute l'animation**, **autour d'ici** (±0,3 s) ou **de … à …** (Début ici / Fin ici),
  avec un fondu de 0,15 s. « Garder cette correction » l'ajoute à la liste (✕ pour la retirer) ; on en empile autant qu'on veut.
- **Enregistrer** : le navigateur écrit lui-même le fichier (.glb : le modèle riggé + l'animation retouchée).
  - **Enregistrer (remplacer l'originale)** : la retouche prend sa place ; l'originale est **déplacée aux Archives** (`Archives/Catalogue/Animations/…`), jamais effacée,
    et marquée « éliminée, remplacée par … » au Catalogue (elle ne traîne plus parmi les bonnes).
  - **Enregistrer sous** un nouveau nom : nouvelle animation, l'originale ne bouge pas.
  - Les retouches vont dans `Catalogue/Animations/Retouches/<Modèle>/` (fiche et index tenus par Perfect Motion) et arrivent « à valider » au Catalogue.

## Fichiers
`module.js` (API : `GET api/clips`, `POST api/enregistrer`), `page.html`, `test-module.js` (animations et Archives d'essai).
Pièces partagées : la visionneuse (`noyau/visionneuse/` : chargement, adaptation d'une animation aux os d'un modèle) et
`three/addons/exporters/GLTFExporter.js` (local, adapté à three r181). Si un jeu exige du .fbx, la conversion est une tâche pour un bot.

## Le jeu (27 nov. 2026)
Perfect Motion **s'ouvre dans un monde jouable** (grande salle, personnage contrôlé à la souris et au clavier). H = choisir le personnage, P = pause = mode correction à même le corps, E = interagir. L'éditeur décrit plus haut reste accessible par `#studio`. Voir `jeu/LISEZMOI.md`.

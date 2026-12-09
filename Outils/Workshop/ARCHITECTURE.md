# Workshop : architecture

Le Workshop est le programme du Grok Engine : une base de tâches, un classeur de règles, une interface web (l'Accueil et
sa scène) et des outils. Il ne garde aucune donnée dans son dossier : tout ce qui est propre à une installation vit dans le
dépôt, à côté. Ce document décrit l'état réel du programme.

## 1. Les morceaux

```
Outils/Workshop/
  accueil/        l'Accueil : serveur web (port 48000), la scène, le Babillard, l'observateur, la garde
  noyau/          la bibliothèque : taches.js, classeur.js, etats.js, genie.js, chemins.js, validations, vérifications
  noyau/public/   workshop.js : le kit commun des pages (fenêtres, maintien 2 s, dictée, loupe-dossier)
  noyau/langue/   les dictionnaires de l'interface (fr.json, en.json)
  TriCatalogue/   le Catalogue (seul outil qui garde un port à lui, 47831, relayé par l'Accueil)
  PerfectMotion/  SoulForge/  CrazyThreads/  VoiceForge/  Jukebox/   les outils, montés en modules
  icones/         les icônes des outils
```

Les outils sont dans `Outils/Workshop/<outil>`. Chacun est un **module** monté dans le serveur de l'Accueil sous
`/m/<id>/` (Perfect Motion, SoulForge, Crazy Threads, Voice Forge, Jukebox) et reste lançable seul pour un test.

## 2. La configuration d'une installation

Le programme est neutre : il ne contient aucun chemin, aucun nom de bot et aucune règle propre à une installation.
La configuration de Steve vit dans `Sources/Base/` (hors git) :

| Fichier | Rôle |
|---|---|
| `Sources/Base/workshop.json` | les chemins (données, classeur, projets, catalogue, scène), le port, et les réglages : `responsablePaliers`, `bots_texte` |
| `Sources/Base/verif-public.json` | les termes de lieux, de langues et de noms que `verif-public.js` cherche dans un texte public |
| `Sources/Base/postes.js` | la disposition de la scène et des postes (les 12 bots de Steve) |

`noyau/chemins.js` est le seul endroit qui sait où sont le programme, le dépôt et les données. Il lit la config
(`WORKSHOP_CONFIG` pour les essais, sinon `Sources/Base/workshop.json`). Ses fonctions `reglage(nom, defaut)` et
`fichierReglage(nom, defaut)` lisent un réglage : la clé de `workshop.json`, sinon `<dossier de la config>/<nom>.json`,
sinon le **défaut neutre du programme** (une liste vide, un rôle générique). `accueil/postes-fichier.js` choisit la
disposition : `WORKSHOP_POSTES`, sinon celle de l'installation (`Sources/Base/postes.js`), sinon la neutre
(`accueil/postes.js`, des rôles, aucun nom de bot).

Sans config, le Workshop démarre quand même : données neuves dans `Outils/Workshop/data`, disposition neutre.

## 3. Les données

Deux bases SQLite, une source par fait :

- **`taches.db`** : tout ce qui est à faire. Tables : `taches`, `historique`, `questions`, `validations`, `passes`,
  `bots` (le registre des bots et de leurs rôles), `projects`, `contacts`, `rythme`, `pokes_steve`, `comptes_rendus`.
- **`classeur.db`** : tout ce qui est su et rangé. Règles, décisions, personnages, compositions, documents, ressources.

Les fichiers (modèles, textures, sons, animations) restent sur le disque, dans les catalogues ; les bases n'en gardent que
les chemins. Un fichier JSON à côté d'une base n'est qu'un **export** réécrit par le noyau.

**Adresses des tâches** : une tâche porte un palier (`charge`, `specialiste`, `ouvrier`) ou un rôle unique
(`charge:<projet>`, `specialiste:<spécialité>`), jamais un nom de bot. Le chargé d'un projet juge ses tâches finies,
les assigne et les débloque ; le propriétaire peut tout.

## 4. Le serveur et l'interface

- **Un serveur**, celui de l'Accueil, sur le port 48000 (`WORKSHOP_PORT`, sinon 48000). Il sert la page, l'API et le flux
  en direct (SSE), et monte les modules des outils.
- **La garde** (`accueil/garde-accueil.ps1`, tâche planifiée « Workshop - Accueil ») relance le serveur s'il tombe.
- **La scène** montre les postes et les bots de la disposition chargée ; les noms et rôles des bots viennent de la table
  `bots` (`accueil/noms-bots.js`).
- **Le Babillard** (widget de la scène) montre ce qui attend le propriétaire : questions ouvertes, validations, tâches
  bloquées.
- **Langue** : l'interface suit la langue du navigateur (`fr` et `en` disponibles), par `data-i18n` et les dictionnaires.

## 5. Genie et les passes

Genie (`noyau/genie.js`) décide qui travaille : il donne les tâches selon leur adresse (rôle ou palier) et leur priorité.
Prendre une tâche ouvre une **passe** (table `passes`) ; finir, libérer ou bloquer la ferment ; une passe sans nouvelles
rend sa tâche. Un lanceur ne part qu'avec l'id d'une passe vivante.

## 6. Les vérifications

- `noyau/verif-gardes.js` : avant un commit, refuse une clé ou un jeton, et protège certains chemins (Wiki_*, langue, TriCatalogue,
  Mecanismes, règles).
- `noyau/verif-public.js` : lint d'un texte public (montants, offres, clés ; lieux et noms selon la config de l'installation).
- `noyau/verif-commit.js`, `verif-licences.js`, `verif-profils.js`, `verif-renvois.js` : contrôles ciblés.

## 7. Tester

Un fichier de test ciblé, avec node, depuis la racine du dépôt : `node Outils/Workshop/noyau/test-<sujet>.js`.
Les tests utilisent une base temporaire et un dépôt d'essai (`GROK_TACHES_DB`, `GROK_DONNEES`, `WORKSHOP_CONFIG`) ;
ils ne lisent ni n'écrivent les données de l'installation.

## 8. Principes d'interface

1. **Rien ne s'efface.** Éliminer = Corbeille, en maintenant le bouton 2 secondes. « Je n'aime pas » = à corriger avec une note. Toute action a un annuler.
2. **Garder = une fenêtre de confirmation** : destination, catégorie suggérée, copie ou déplacement.
3. **Les choix sont mémorisés** d'une fois à l'autre.
4. **Suggestions = pastilles cliquables** ; rien n'est effacé.
5. **Enregistrer = terminé.**
6. **Choisir ses dossiers** avec une loupe ou un 📁 dans le champ.
7. **Ne montrer que ce que l'outil sait gérer.**
8. **Dictée partout** : Ctrl + Espace.
9. **Chaque fiche porte** nom, tags, contextes, stats, historique, notes, demandes de finition.
10. **Finitions** : le clic enregistre une demande (`noyau/finitions.js`).
11. **Mise en page** alignée, sans défilement horizontal.
12. **Un serveur plus vieux que la page** dit de relancer l'outil, jamais « Erreur 404 ».
13. **Identité** : chaque outil a son icône (`icones/`).
14. **Vérifier à l'écran.**

## 9. Le contrat des bots

1. **Une seule liste de travail** : `taches.db`, par `taches.js`.
2. **Un seul classeur** : `classeur.db`, par `classeur.js`.
3. **Une seule arborescence** : un asset va à sa place dans le catalogue existant.
4. **Une tâche à la fois, donnée par Genie**, avec une passe vivante.
5. **Une question au propriétaire = une question dans la base**, jamais seulement un message.

## 10. Exportable

Le Workshop s'exporte comme un programme : le noyau, le serveur, la scène et les outils, avec des bases vides. Tout ce qui
est propre à une installation (chemins, disposition, termes à surveiller, listes de bots) vit dans sa configuration, jamais
dans le code.
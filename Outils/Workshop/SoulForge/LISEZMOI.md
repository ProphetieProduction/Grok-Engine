# SoulForge

Créer un **personnage** à partir d'un **modèle** du Catalogue et le rendre unique (Steve, 25-26 nov. 2026). Module du Workshop :
il vit dans le serveur du Workshop (`/m/soulforge/`, la forge du poste du spécialiste des personnages), sans port ni processus à lui. Marche sans les bots.

## Parcours
- À gauche, **tous les personnages** : les esquisses (une description, des photos, rien d'autre encore) et les ✔ prêts. Filtres Esquisses / Prêts.
- **＋ Nouveau** : homme, femme ou autre (robot…), puis le modèle (corps de base, races), puis le nom. **⧉ Créer à partir de** : copie le personnage choisi (modèle, cheveux, voix, vêtements, réglages) sous un nouveau nom.
- Au centre, le personnage **vivant en 3D** sur son modèle, avec ses propres animations : clic dans la vue pour le piloter (flèches, Maj, Espace). Dessous, ses photos de référence (clic = agrandir) et sa bible.
- À droite, la **liste à cocher** jusqu'au **✔ niveau Unreal** : corps, animations, cheveux, voix, vêtements par défaut. Chaque ligne s'ouvre sur les choix du Catalogue (une voix s'écoute au clic) ; « aucun » est un choix (chauve) ; « Créer dans Voice Forge / Crazy Threads ↗ » ; « Demander au spécialiste des personnages ».
- **Réglages en direct** : teint (multiplié sur la peau), taille (80 à 120 %). Enregistrés dans la composition.
- **Ce que l'outil ne fait pas encore** devient une tâche pour le spécialiste des personnages, liée au personnage : la passe visage (bouche qui s'ouvre, dents, yeux séparés pour en régler la couleur), cicatrices, tatouages…

## Données (une source par fait)
- Identité et bible : Classeur (`noyau/personnages.js`). Composition (modèle, cheveux, voix, vêtements, animations, réglages) : `noyau/composition.js`, table `composition` de `classeur.db`.
- L'article du Catalogue : `Catalogue/Personnages/<groupe>/<Nom>/` ; sa `fiche.json` reçoit un bloc `personnage` (export, jamais relu).
- Choix offerts : `noyau/catalogue.js` (rayons Voix → `Catalogue/Sons/Voix`, Vetements → `Catalogue/Garde-robe/Vetements`, Cheveux → `Catalogue/Garde-robe/Cheveux`).
- API : `module.js` (personnages, personnage, modeles, choix, creer, composer, demander). Test : `node Outils/Workshop/SoulForge/test-module.js`.

L'ancien prototype (port 47841, mannequins du jeu, curseurs d'échelle) est dans `Archives/Atelier/2026-11-26_soulforge-prototype/`.
Les projets Unreal MetaHuman restent sous `Outils/MetaHuman/SoulForge` (le niveau MetaHuman viendra comme un autre module).

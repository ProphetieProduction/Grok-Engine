# Perfect Motion : le jeu (dossier `jeu/`)

Perfect Motion **s'ouvre directement dans le monde** : le modèle humain de base se tient dans la grande salle et on le contrôle tout de suite
(souris verrouillée, caméra à la troisième personne). On valide ses animations en jouant ; quand quelque chose cloche, on met en pause et on corrige.
Premier jet du 27 nov. 2026. L'ancien éditeur (liste d'animations, curseurs) existe toujours : adresse `…/m/perfectmotion/#studio`.

## Touches (`Input.json`, comme les jeux du studio : aucune touche dans le code)
| Touche | Action |
|---|---|
| W/Z A/Q S D | se déplacer (QWERTY et AZERTY) |
| Maj | courir |
| Espace | sauter (vraie trajectoire : 0,86 m de haut, 0,7 s en l'air) |
| E | interagir (s'asseoir sur un fauteuil, se lever) |
| G | **gestes** : le menu de toutes les animations du corps (95 pour l'humain de base) ; clic = elle se joue, bouger l'interrompt, P la corrige |
| H | choisir le personnage (Modèles / Personnages), comme dans Overwatch |
| P | **pause = mode correction** |
| Échap | rendre la souris (menu « Cliquer pour reprendre ») |
Souris = regarder, molette = zoom. Pour changer une touche : modifier `Input.json` (Ctrl n'est pas utilisé : Ctrl+W ferme la fenêtre). La touche C (accroupi, glissade) reviendra avec les animations.

## Les animations : seulement celles de Tripo, propres à chaque corps
Le jeu ne joue que `Catalogue/Animations/UE5/Tripo/<Corps>/` (plus de bibliothèque extérieure : la bibliothèque Quaternius sortait à l'envers sur nos corps et a été retirée le 27 nov.).
- **idle, walk, run** : tels quels (la vitesse de pas est réglée pour que les pieds ne glissent pas).
- **Saut en trois temps** : élan (0,2 s), en l'air (0,7 s, trajectoire réelle `SAUT_PHYS`, sommet ~0,84 m), réception (0,2 s). Le clip `jump` de Tripo est une série de 5 petits sautillements : on en tire trois morceaux (`segment` dans etats.mjs). C'est un dépannage ; le bon outil pour l'améliorer est la pause (P).
- **S'asseoir** : le clip `sit` est une assise sur un haut tabouret ; on baisse le personnage de 48 cm (`DECALAGE_ASSIS`) pour un fauteuil. Les jambes pendantes traversent la base du siège.
- **À créer sur l'humain de base** : accroupi, glissade, se lever/s'asseoir proprement, roulade, grimper, nager… (voir la liste de ce qui manque au Catalogue Tripo : presets `jump_down`, `dive`, `swim`, `climb`, `fall`, `flip` existent mais ne sont pas encore branchés).

## La pause (mode correction)
Le monde se fige, un panneau s'ouvre à droite, le personnage reste visible. On **clique sur une partie du corps** (un os est saisi, repère orange ; les os « de torsion » ramènent à l'os principal),
on **glisse** (haut/bas = avant/arrière, gauche/droite = côté, Maj = torsion), on règle l'instant (◀ ▶), « Garder cette correction », puis
« Enregistrer sous » (nouvelle animation, l'originale ne bouge pas) ou « Remplacer l'originale » (archivée, jamais effacée). Les retouches vont dans
`Catalogue/Animations/Retouches/<Corps>/` et arrivent « à valider » au Catalogue. **Placer un pied ou une main** : on clique sur le pied, la main (ou un orteil, un doigt) et on glisse : le bout du membre suit la souris dans le plan de l'écran, le genou ou le coude suit (cinématique inverse à deux os, `ik.mjs`, longueurs d'os conservées, genou vers l'avant, coude vers l'arrière). Le pied ou la main garde son orientation. La correction agit autour de l'instant (±0,3 s) et apparaît dans la liste comme « Placer pied gauche ». Le choix de l'os se fait par proximité géométrique (pas par les poids de la peau, trop peu fiables sur ces modèles), avec priorité au pied et à la main. **Verrou** (menu « Moment » : « 📌 verrouillé ») : le pied ou la main reste au même endroit du monde sur toute la plage (±0,5 s ou toute l’animation, fondu de 0,15 s aux bords) : la pose est relue image par image et la jambe ou le bras est recalculé à chaque image (`cles` dans `correction.mjs`, testé : `node test-correction.mjs`). Les options « Autour d’ici » et « Toute l’animation » valent aussi pour le placement simple. Limites : un membre à la fois, le pied garde son orientation du monde (il ne tourne pas tout seul), supprimer une correction plus ancienne ne recalcule pas un verrou posé après elle.

## Les fichiers (chargés par page.html comme modules, sans redémarrer le serveur)
| Fichier | Rôle |
|---|---|
| `Input.json` | les touches |
| `etats.mjs` | **machine à états** : `ETAT`, `TABLE` (clip, vitesse, fondu), `CLIPS`, `SAUT_PHYS`, `suivant()`. Pur, testé : `node test-etats.mjs` |
| `entrees.mjs` | lit Input.json, clavier, Maj toujours lue sur l'évènement (jamais « coincée ») ; testé : `node test-entrees.mjs` |
| `correction.mjs` | rotation ajoutée à un os sur une zone de temps (fondu 0,15 s) |
| `ik.mjs` | placer un pied ou une main : cinématique inverse à deux os (pur, testé : `node test-ik.mjs`) |
| `salle.mjs` | la grande salle : 44 × 34 × 11 m, arène de 9,8 m, salons (Catalogue Rodin), baies sur la ville, rideaux ; liste des « interactifs » |
| `pause.mjs` | le mode correction |
| `jeu.mjs` | rendu, personnage, entrées, caméra, choix du personnage, saut ; relie le tout |

## Ajouter un mouvement ou un objet interactif
1. Mouvement : une valeur dans `ETAT`, une ligne dans `TABLE`, une règle dans `suivant()`, un cas dans test-etats.mjs. Le clip : Tripo (`Animations/UE5/Tripo/<Corps>/<nom>.fbx`).
2. Objet : un élément dans `interactifs` de salle.mjs (x, z, rayon, verbe) ; l'action se branche dans `suivant()` / `surTransition()` de jeu.mjs.
3. Pas de booléens d'état : tout passe par `machine.etat`.

## Comment un clip joue sur un corps — `adapterClip` (noyau/visionneuse/visionneuse-client.js)
Les clips Tripo ont un squelette de repos bras pendants ; nos rigs v3 (`Essais/v3 - repos des clips`) aussi. On prend la rotation du clip telle quelle (`reposVrai` = true).
(Le mode « local » pour un repos différent, essayé pour Quaternius, a été retiré.)

## Limites connues (premier jet)
- Accroupi, glissade, roulade : pas d'animation pour l'instant.
- S'asseoir : jambes qui traversent la base du fauteuil ; pas de mouvement pour s'asseoir/se lever (on passe directement à la pose).
- Pas encore : parcours en hauteur, nage, véhicule, vêtements, PNJ, personnages créés dans SoulForge (l'onglet « Personnages » est vide).

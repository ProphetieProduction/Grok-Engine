# Crazy Threads (palier 1 étoffé, prototype autonome)

Photo vers pièces taguées, garde-robe, tenues sur un mannequin. Node.js seul, aucune dépendance, aucun compte.

## Lancer
Double-clic sur `Lancer.bat` (port 47842). Le serveur s'arrête seul quand la page est fermée.
Test : `WORKSHOP_PORT=47951 WORKSHOP_NOIDLE=1 GROK_DONNEES=<dossier neuf> node serveur.js`.
Les articles vont dans la liste de tâches : rayon `Vetements` (une pièce = un article) et rayon `Tenues`.

## Les trois onglets
1. **Couture** : glissez une photo (sur la boîte ou n'importe où dans l'onglet), déclarez les pièces (nom, emplacement, genre, matière, couleurs, tags, stats 0 à 10, contextes, **contextes interdits**) avec pastilles de suggestions tirées du catalogue. Rectangle optionnel pour situer la pièce. Les derniers choix (emplacement, genre, matière, contextes) sont mémorisés.
2. **Garde-robe** : grille (vignette recadrée sur la zone), filtres, recherche ; la fiche permet renommer, joindre un .glb, panneau Stats et contextes (tags, contextes, interdits, stats libres), retenir, « à corriger » (note obligatoire), éliminer en maintenant 2 s (statut seulement). Bouton « Annuler » (pile sur disque).
3. **Mannequin / Tenues** : le mannequin porte la **photo de la pièce** (recadrée sur sa zone, dans la forme de l'emplacement) ; « Voir les couleurs » bascule vers les aplats. Les pièces avec un .glb ont un bouton « Voir en 3D ». Une pièce par emplacement ; la tenue enregistrée agrège : stats moyennes, contextes communs (tous d'accord), tous les contextes, interdits, et signale un **conflit** (permis par une pièce, interdit par une autre). Pivotement, défilé.

## Vérifié
API par script : zone (clampée, ignorée si trop petite), photo, contextes interdits, renommer, annulation, agrégation des tenues. Logique de page par DOM factice (mannequin à photo, agrégation, mémoire).
**Non vu à l'écran** : tracé de zone à la souris, glisser-déposer réel, rendu du recadrage de vignette et de la photo dans le mannequin, « Faire pivoter », les fenêtres et l'anneau du kit. À regarder. Correction faite à la lecture du code : un dépôt sur la boîte pouvait charger la photo deux fois.

## Vu à l'écran (19 nov.)
Captures Chrome headless 1600x1000 sur un dossier de données temporaire (4 pièces de test) : `captures-visu\avant_*.png` et `apres_*.png`.
- **Marche** : en-tête, 3 onglets, Couture (photo chargée, formulaire, pastilles), Garde-robe (recadrage des vignettes sur la zone, filtres, fiche), Mannequin (photos de pièces recadrées dans les formes, ordre des couches, résumé des stats). Aucune erreur console JS.
- **Corrigé** : cartes de la garde-robe étirées à la hauteur de la plus grande (maintenant alignées en haut).
- **Paramètres de test** (lecture seule) : `?vue=couture|garde|mann`, `&photo=<url>`, `&fiche=1`, `&tenue=1`.
- **Reste non vu** (impossible sans souris) : tracé de zone, vrai glisser-déposer, « Faire pivoter », modales, « Voir en 3D » (aucun .glb). Le mannequin reste petit dans un grand panneau vide ; le manteau opaque cache le haut.

## Palier 2 : découpage automatique (19 nov.)
Bouton **Proposer les pièces** (onglet Couture, sous la photo). Local, gratuit, sans clé ni dépendance : segmentation en JS dans le navigateur.
- **Méthode** : fond = couleur médiane du bord ; premier plan = pixels éloignés du fond ; bandes horizontales de couleur homogène ; chaque pixel va à la bande la plus proche en couleur ; boîte serrée par bande. Emplacement déduit de la position (chapeau, haut, bas, souliers ; une bande couvrant 60 % de la hauteur = robe) ; objets de couleur différente sur les côtés = accessoire. Nom et couleur proposés (« Haut bleu »).
- **Validation** : liste de propositions (cadres numérotés turquoise sur la photo) ; on décoche, renomme, change l'emplacement, puis « Ajouter les pièces cochées » les verse dans le formulaire existant (zone et couleur préremplies ; matière, stats, contextes à compléter). Rien n'est enregistré sans « Enregistrer les pièces ».
- **ComfyUI** : `GET /api/segmentation/etat` sonde ComfyUI en HTTP (127.0.0.1:8188, `COMFY_PORT` pour changer). Il tournait au test et expose des nœuds `SAM3_Detect`, `TripoSegmentNode`, etc. ; la page l'indique. **Pas encore branché** : l'appel d'un workflow SAM3 exige un modèle et un graphe qui n'ont pas pu être vérifiés ici (le dossier ComfyUI était hors des dossiers autorisés de la passe).
- **Vérifié** : photo de test synthétique (fond uni, chapeau, haut, bas, souliers, sac) : 5 pièces proposées, zones serrées ; capture `captures-visu\p2_decoupe.png`. Paramètre de test : `?vue=couture&photo=<url>&auto=1`.
- **Limites** : fond uni requis (photo à plat ou mannequin sur fond neutre) ; deux pièces de même couleur côte à côte fusionnent ; une photo portée réelle (peau, plis, ombres) est à tester. Un vrai modèle SAM via ComfyUI sera plus fiable.

## Palier 3 : découpage par modèle local (28 nov.)
**Proposer les pièces** passe d'abord par un modèle de vêtements local : **SegFormer B2 Clothes** (`mattmdjaga/segformer_b2_clothes`, 110 Mo), sur la carte graphique, gratuit, sans clé.
- **Où** : modèle dans `Outils/ComfyUI/models_dl/segmentation/segformer_b2_clothes` (hors dépôt) ; il tourne avec le Python de ComfyUI (`Outils/ComfyUI/ComfyUI/.venv`, torch + transformers déjà là). ComfyUI n'a pas besoin d'être lancé.
- **Comment** : `segmenter.py` = ouvrier Python lancé par `serveur.js` à la première demande (`POST /api/segmenter`), modèle gardé en mémoire, arrêté après 5 min sans demande ou à la fermeture du serveur. Premier appel ~7 s (chargement), ensuite ~0,5 s par photo.
- **Ce qu'il rend** : une pièce par vêtement trouvé (chapeau, haut, jupe/pantalon -> bas, robe, souliers fusionnés, sac, ceinture, foulard, lunettes -> accessoire), boîte, couleur dominante et **découpe détourée** (PNG transparent). Nom proposé « Black dress », « Grey pants »…
- **Découpe enregistrée** : `Essais/decoupe.png` de l'article, champ `decoupe` de la fiche. La garde-robe montre la découpe ; le mannequin la pose dans la région du corps (le corps se voit là où la pièce s'arrête).
- **Repli** : photo sans personne (vêtement à plat), modèle absent ou erreur -> régions de couleur dans le navigateur (palier 2).
- **Essai seul** : `<python de ComfyUI> -I segmenter.py photo.jpg` écrit les découpes à côté de la photo.
- **Vérifié** : Amara (T-pose, gris sur gris : haut, pantalon, chaussettes) et Ani (robe noire en dentelle sur décor chargé : robe, talons), API de bout en bout sur un catalogue de test, captures des trois onglets.
- **Limites** : le modèle ne distingue pas manteau et haut (« haut » ; corriger l'emplacement) ; les lunettes de vue et les colliers ne sont pas détectés ; une pièce cachée (talon sous la robe) est découpée en partie. **Licence** du modèle : NVIDIA SegFormer, usage non commercial ; l'outil reste local, le modèle n'est jamais livré dans un jeu.

## Essai complet à la souris (28-29 nov.)
Chrome headless piloté par le protocole DevTools (vrais clics, glisser, touches, maintien), catalogue ET bases d'essai.
- **Vu et marche** : dépôt d'une photo, Proposer les pièces, Ajouter, **tracé de zone à la souris**, saisie, pastilles, Enregistrer ; garde-robe : fiche, renommer (fenêtre), à corriger (note obligatoire refusée vide, puis tâche via Genie), retenir, éliminer (clic court sans effet, maintien 2 s oui), Annuler, joindre un .glb, recherche ; mannequin : pièces mises/retirées, couleurs, pivoter, défilé, tenue enregistrée, Voir en 3D, liste des 24 mannequins. Aucune erreur JS.
- **Ajouté** : propositions **sûres cochées, douteuses décochées** (« douteuse ») : confiance du modèle >= 0,6 et pièce d'un seul tenant (sauf souliers), seuil mesuré sur 54 photos de référence (barbe lue « foulard », ailes de fée, objet sur l'établi : tous sous 0,55). Bouton **Fusionner les cochées** (une brassière lue « haut » + « robe » redevient une pièce : découpes recomposées à l'union des zones). Noms de couleur par teinte et clarté (un gris-bleu foncé n'est plus « brun »).
- **Corrigé** : libellé d'Annuler qui ne suivait pas la langue choisie (`libelleGeste` de workshop.js).
- **Pas fait** : vrai glisser-déposer depuis l'explorateur (le dépôt est simulé par un événement drop ; même gestionnaire).
- **Essai sans toucher aux vraies bases** : `GROK_DONNEES=<dossier neuf>` suffit (bases et exports y vont, aucun réveil ; `noyau/test-donnees-essai.js`). Avec `GROK_CATALOGUE` d'essai, la vue 3D des mannequins répond 403 (leurs .glb sont dans le vrai Catalogue) : normal en essai seulement.

## Cabine 3D : les pièces sur les corps de base (29 nov.)
Onglet Mannequin : les pièces détourées sont **portées par un corps du Catalogue**, qui tourne et marche. Choix de Steve : les corps de base (groupes Humains et Races : chauves, pose A, en sous-vêtements, rig UE5), **Homme base par défaut** ; le choix est retenu. « Silhouette 2D à plat » reste en dernier.
- **Fichier** : `cabine.js` (servi par `/api/cabine.js`, seul ou en module), sur `VISIONNEUSE` (three.js local, `adapterClip`). Le serveur d'un outil seul monte maintenant la route de la visionneuse (`noyau.js`), comme l'Accueil.
- **Méthode** : chaque pièce = une coque (copie du maillage du corps gonflée de quelques mm, même squelette : elle suit l'animation). La découpe y est projetée de face (la même de dos). Hauteur : la **silhouette** de la personne de la photo (`segmenter.py` la rend ; fiche `silhouette`) ramenée à la taille du mannequin ; sans silhouette entière : boîte d'emplacement d'après les os. Largeur : **rangée par rangée**, le tissu de la photo posé sur la largeur du corps à cette hauteur ; sous le bassin, **chaque jambe** prend sa moitié du tissu ; le tissu est rempli (bords et trous du détourage) et resserré de 8 % (franges teintées par le fond). Seuls les os permis par emplacement reçoivent la pièce (jamais un pantalon sur les mains).
- **Animations** : repos et marche du modèle (sinon la bibliothèque commune), bouton Marcher. Les clips Tripo tournent le corps quelques images après le départ : le cap des hanches est recalé sur la moyenne des 30 premières images de chaque état (mesuré au repos AVANT `adapterClip`, qui remet le squelette en pose de liaison tournée de 90° sur ces rigs).
- **Vu** (captures headless, WebGL) : la même tenue sur Homme base, Femme base, Homme gros, Femme grosse, Homme orc, Femme elfe ; de face, de côté, de dos, en marche.
- **Limites** : projection, pas une simulation de tissu ; une robe longue épouse chaque jambe (rien ne tombe entre les jambes) ; les manches d'une photo bras le long du corps se posent mal sur des bras en A ; le dos reprend l'image de face ; une pièce sans découpe (vieille pièce) n'est pas portée en 3D (signalé sous le mannequin) ; les pièces d'avant le 29 nov. n'ont pas de silhouette (boîte d'emplacement).

## Limites
- Le découpage est une proposition à valider, pas une certitude (voir palier 2).
- La photo est placée dans une forme 2D fixe (pas de drapé ni de morphologie) ; le .glb d'une pièce se voit à côté, sans habillage 3D du mannequin.
- Une pièce « éliminée » reste dans le catalogue mais n'est plus proposée pour les tenues. Rien ne supprime de fichier.

## Reste vers la version finale
conversation (références, coutures, plis, trous) ; défilé animé ; mode magasin (inventaire imposé par le jeu) ; vrai vêtement 3D (maillage et tissu) au lieu de la projection.

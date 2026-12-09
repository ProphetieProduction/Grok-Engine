# Voice Forge

Laboratoire de voix : parler avec une voix « à la radio », la façonner, la sauvegarder au catalogue (rayon `Voix`).
Port 47844. Node.js seul, aucun compte, aucun jeton, aucune clé. Version du 18 nov. 2026 (interface selon `PRINCIPES-INTERFACE.md`).

## Lancer
Double-clic sur `Lancer.bat` (ou `node serveur.js`, puis http://127.0.0.1:47844). Test : `WORKSHOP_PORT=47953 WORKSHOP_NOIDLE=1 GROK_DONNEES=<dossier neuf>`.

## Fonctions
- **La radio** : on parle (Chrome) ou on écrit ; la voix répond à voix haute, bandeau « EN ONDES ». Répertoire de répliques modifiable. **Tester le micro** : niveau pendant 5 s, messages clairs (refusé, absent, occupé).
- **Régler la voix** : voix du système, vitesse, hauteur, volume, texte d'essai (derniers réglages mémorisés), nom, personnalité, accent, langue, notes, tags (pastilles).
- **Fiches** : « Enregistrer » crée un article `Voix/<nom>` (jamais d'écrasement). Entendre, Charger, Renommer (fenêtre), À corriger (note obligatoire), Écarter en maintenant 2 s, Remettre à valider, **Annuler le dernier geste** (survit à l'arrêt du serveur).
- **Échantillons sonores** dans la fiche (dossier `Echantillons/`) : fabriqués avec la **voix Windows** (System.Speech, local, sans navigateur, vitesse/hauteur/volume appliqués), **enregistrés au micro** (convertis en WAV) ou **importés** (wav, mp3, ogg, m4a, flac, 25 Mo max). Les fichiers sont gardés pour toujours ; annuler retire seulement la référence.
- **Comparer côte à côte** : « comparer » sur plusieurs fiches (et le réglage actuel), même texte, ▶ par voix ou « Tout jouer à la suite ».
- **Personnages** : « Attribuer » écrit `voix: {id, nom}` dans la fiche du personnage (même forme que SoulForge ; SoulForge n'est pas appelé) et `personnages[]` dans la fiche de voix. Un personnage n'a qu'une voix ; l'ancienne perd le personnage de sa liste. Annulable.
- **Contextes, contextes interdits, stats** avec pastilles de suggestions du noyau.
- **Fournisseurs** : adaptateurs de voix de `noyau/fournisseurs.js`, désactivés par défaut.

- **Répliques de la voix (palier 2)** : section « Répliques de la voix » dans le détail d'une fiche. Chaque réplique a texte, contexte, émotion, échantillon et statut (à écouter / retenue / à corriger [note obligatoire] / écartée). Ajouter à la main, **importer un .txt ou .md** (une réplique par ligne ; puces, numéros, `>` et titres `#` ignorés ; `texte | contexte | émotion` accepté ; doublons ignorés), **générer** les échantillons avec la voix Windows de la fiche (réglages de la fiche appliqués ; une réplique ou toutes celles sans échantillon), écouter, retenir, **exporter le lot retenu** : copie en `Lots/lot-AAAAMMJJHHMM/<voix>_<premiers-mots>.wav` + `lot.json` (texte, contexte, émotion, durée). Changer le texte d'une réplique l'envoie « à régénérer ». Tout est annulable (« Annuler le dernier geste »). Lien direct : `/#voix=<nom de la fiche>`.
- Distinct de l'ancien répertoire de la radio (champ `repliques[]`, simples chaînes pour le bot de la colonne de gauche) : inchangé.

## Fiche de voix
`type:'voix', repertoire[{id, texte, contexte, emotion, statut, note, fichier (Repliques/<id>.wav), duree, date, perime}], voix_systeme, langue, vitesse, hauteur, volume, accent, personnalite, texte_essai, repliques[], notes, tags[], contextes[], contextes_interdits[], stats{}, echantillons[{fichier, source, date, duree, note}], personnages[{id, nom}], version_de`.

## Testé
Serveur : liste des voix Windows (Hortense fr-FR, Zira en-US), **synthèse réelle** d'un .wav valide (4,2 s) rangé dans la fiche, refus d'un format inconnu, import wav, annulations (échantillon, statut, tags, attribution), attribution entre deux voix, personnages, fournisseurs. **Non vérifié** : tout ce qui touche au navigateur (micro, niveau, enregistrement, voix du navigateur, comparaison audible, anneau de 2 s, fenêtres) ; seule la syntaxe du script a été contrôlée.

## Limites et reste vers la version finale
- Les voix du navigateur (Chrome/Edge « Natural ») ne sont pas capturables ; l'échantillon « Windows » peut donc différer de ce qu'on entend au navigateur.
- **Transcription locale Whisper** (piste, pas faite) : un adaptateur `outils:['transcription']` qui lance `whisper.cpp` (exécutable + modèle hors dépôt) sur le .wav enregistré ; le micro produit déjà du WAV mono 16 bits. Remplacerait la dictée Chrome (aussi dans le noyau).
- Vraie conversation (modèle de langage) : pas faite.
- Fournisseurs de voix : aucun adaptateur écrit ; à ajouter dans `noyau/fournisseurs.js` (`outils:['voix']`) ; le fichier retourné par `recuperer()` irait dans l'échantillon de la fiche.
- Renommer change le nom de la fiche, pas le dossier. Écarter = statut, pas la Corbeille Windows.
- Répliques en jeu (palier 3) et lecture des échantillons par les jeux : à faire.

## Vu à l'écran (19 nov.)
Chrome headless 1600 px, serveur de test (port 47975, dossier de données neuf). Captures (archivées au ménage du 22 nov. 2026 dans `Archives/Menage-2026-11/Outils/Workshop/VoiceForge/`) : `captures-visu\avant_*.png` et `apres_*.png` (accueil, radio, regler, fiches ; l'outil est une seule page à trois colonnes, les vues sont identiques).
- **Marche (vu)** : la page se charge, aucune erreur JS console, aucun son ni flash à l'ouverture ; 27 voix Windows listées (dont 7 dans la langue de l'installation), curseurs, texte d'essai, fournisseurs (Simulé activé, ElevenLabs désactivé), colonne Voix sauvegardées vide avec message clair.
- **Corrigé** : le répertoire de répliques était blanc sur fond sombre ; il suit maintenant le thème.
- **Pas vérifiable en headless** : micro, voix du navigateur, comparaison audible, anneau de 2 s, fenêtres de dialogue, fiches avec échantillons (aucune fiche créée à l'écran).
- **Reste** : rien de cassé vu ; les fonctions audio restent à essayer à la main dans Chrome.

## Palier 2 : répliques (19 nov.)
Vérifié (serveur de test port 47985, dossier de données neuf, `WORKSHOP_NOIDLE=1`) : ajout, refus du vide, import .md (puces, numéros, citation, titre, doublon), refus d'un fichier sans réplique, génération réelle de 5 .wav avec la voix Hortense (2,4 à 3,1 s), statuts, note obligatoire pour « à corriger », texte changé = périmé puis régénéré seul, export de 2 retenues en .wav valides (RIFF) + lot.json, annulation, id inconnu 404, chemin hors catalogue refusé. Capture : `captures-visu\p2_repliques.png` (fiche à 5 répliques, tous statuts). **Non vérifié** : l'écoute au clic (lecteur audio, pas de clic en headless), la fenêtre « À corriger » / « Modifier », le sélecteur de fichier d'import.
**Reste** : lire une réplique avec la voix du navigateur (seule la voix Windows est exportée), échantillons par réplique aussi pour les fournisseurs en ligne, répliques en jeu (palier 3), supprimer définitivement une réplique (aujourd'hui : écarter).

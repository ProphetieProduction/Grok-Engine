# Sort the catalogue

## Launching
Double-click the "Trier le catalogue" shortcut on the Desktop (or `Lancer.bat`). The browser opens on http://127.0.0.1:47831. A second double-click does not start another server: it just reopens the page. The server stops by itself 2 minutes after the page is closed, or with the "Quit" button.

## Using it
- Menu at the top left: the Catalogue (the only default root since Nov 28, 2026), or type a free path then press Enter. Validated or not is read from `fiche.json` (`statut`: `retenu`, `a-valider`, `a-corriger`, `elimine`), never from the folder.
- Clicking a folder in the tree: the queue becomes all the articles below it.
- The 3D model turns with the mouse. The "View" menu (under the search) chooses which articles are shown: **to sort (not seen yet: neither kept, nor already "to fix" with a note, nor eliminated)**, to fix, kept, finishes requested, all.
- **✔ KEEP** (right arrow, or drag to the right): sets `"statut":"retenu"` in fiche.json, nothing else changes.
- **🗑 ELIMINATE** (left arrow, or drag to the left): sends the article's whole folder to the Windows Recycle Bin. Never a permanent deletion.
- **↶ Undo** (Z key): keep = the old status is put back; eliminate = automatic restore from the Recycle Bin.
- If only a .fbx exists: message "fbx: open in Blender".

## What's new (Workshop tier 1, Nov 17, 2026)
- **Search** (field at the top left): name, id, shelf, tags, contexts, note; accent-insensitive, all words must match. Searches within the folder chosen in the tree (the root = the whole catalogue).
- **🔧 TO FIX** (C key): "I don't like it, but I'm not erasing it". A note ("the leaf is too narrow") is saved in the card's `corrections`, the status becomes `a-corriger`, and the article appears in the "To fix" view. Since Nov 21, 2026, the note first goes to the task database: a wish from Steve (through the Workshop) for **the characters specialist**, via Genie (merge, a note on their task, a new task, or a question to Steve in the Workshop panel, for example the project). Database unreachable: error, nothing written. ↶ / Z undoes the card (the wish stays in the database).
- **Tags**: field under the title, separated by commas, Enter to save (the card's `tags` field).
- **Credits** (bottom of the left panel): reads `Outils/Workshop/donnees/INVENTAIRE-PERKS.json` (provider, balance, days before expiry; orange at 7 days, red at 3). To change a balance, edit that file.
- After an update: "Quit", then restart the tool (an old server keeps the old code).

## Keep, eliminate, finishing, rename, dictation (Nov 17, 2026, continued)
- **✔ KEEP** (right arrow) opens a confirmation window: "Where to put it?" (the **Catalogue** by default), the category (Objects, Vehicles, Buildings... or a new one; a suggestion is made according to the shelf). Since the merge of Nov 28, 2026, keeping within the same Catalogue **never copies**: the article receives `statut: retenu` and, if another category is chosen, it is **moved** there (the copy/move switch is hidden). The "Don't copy" choice only marks the article as "kept". Enter confirms, Esc cancels. ↶ undoes the copy (it goes to the Windows Recycle Bin) or puts the moved folder back in place. A move between two drives is refused: keep a copy.
- **🗑 ELIMINATE**: you have to **hold** the button for **2 seconds** (a ring fills around the mouse); on the keyboard, hold the left arrow. Dragging to the left no longer eliminates. Always the Windows Recycle Bin, never a permanent deletion.
- **✨ Finish...**: asks for a treatment (raise quality, lighten, photorealistic, a bit cartoon, hand-painted, low poly, retexture). The request is saved in the card (`finitions`, state "requested") and, first, in the task database: a "Finish of ..." wish from Steve for **the characters specialist**, via Genie (like "To fix"). The "View → Finishes requested" menu lists them. For **Retexture**, a field asks for the color or material (Enter sends, Esc cancels); this free text is saved in `fiche.finitions[].precision` and carried into the wish's note.
  - **The treatment runs** (CLI `Outils/Workshop/noyau/finitions.js`, started by a bot; the list of commands is in that file, the menu reads it):
    - `node Outils/Workshop/noyau/finitions.js liste`: the queue (the cards with a "requested" finish). `styles`: the commands and what is actually executable. `traiter <path|id> [--une] [--ratio R] [--facteur F]`: processes the requests of THIS article (never the whole Catalogue at once).
    - Before any change, the original (model and neighboring textures) is copied into `<article>/original/`, once, never overwritten; every treatment starts again from that copy.
    - States in the card: requested → in progress → done | error (with `raison`). Definition: `noyau/etats.js` (ETAT_FINITION).
    - **Executable (Blender 5.2, GROK_BLENDER for another path)**: lighten (DECIMATE, 50% of the triangles), low poly (DECIMATE, 20%), both overridable with `--ratio`; raise quality (textures x2, 4096 px max, through local AI upscaling with Real-ESRGAN, model realesrgan-x4plus, in `Outils/RealESRGAN`; falls back to Blender's interpolation if the tool is missing or fails; the original is kept); retexture (color or material read from `fiche.finitions[].precision`). UVs, materials and skeleton weights are kept; a mesh with shape keys is not lightened.
    - **Not yet**: photorealistic, a bit cartoon, hand-painted. No local style engine is wired: the request ends in a "not available" error (original copied, model intact), with no fake filter.
    - Test: `node Outils/Workshop/noyau/test-finitions.js` (temporary catalogue, real Blender).
- **✎ Rename** (next to the title): changes the name in the card and the folder name (without accents).
- **🎙 Dictation**: **hold Ctrl + Space**, speak, release (no space is typed). In a text field (search, note, tags, context, stats, name), the dictated text is added at the cursor. With no active field: in Sort mode, it becomes the "to fix" note (Enter to send); in Browse mode, it is the search. If the microphone is refused, a message explains how to allow it (padlock to the left of the address).
- **Memory of "Keep"**: the last destination (folder, category, copy or move) is reused at the next opening; the suggested category stays clickable. Uses Chrome's speech recognition (may go through an online service); local dictation (Whisper) is planned.
- Displayed names: `Catalogue` = "Catalogue" (Catalogue Prophetie, Catalogue_Rodin and Assets were merged into it on Nov 28, 2026). Provenance and license stay in the card (`origine`, `licence`), not in the interface.

## Suggested category, stats and context (Nov 17, 2026, continued 2)
- **Suggested category**: when keeping, the category is proposed from the name, the folder name, the tags and the shelf (e.g. Hospital bed → `Objets/Mobilier`, Fork → `Objets/Ustensiles`, Fishing boat → `Vehicules`). A two-level category (`Objets/Mobilier`) is allowed; if it does not exist, it is prefilled as "new category". The rules are in `serveur.js` (`REGLES`, `RAYON_DEF`) and are easy to fix.
- **Stats & context** (collapsible panel under the tags), saved in the article's card, nothing else:
  - `contextes`: where the object goes (bedroom, kitchen, hospital, mars...); `contextes_interdits`: where it would be odd (a bed on a patio);
  - `stats`: one per line `name = value` (hp = 100, weight_kg = 12, comfort = 7...); a line with no value is not kept;
  - **Suggestions**: under each field (tags, context, forbidden context, stats), a small light box shows chips "+ kitchen", "+ hp"...; a click adds the item **without erasing anything** and the chip disappears. They offer the family tag (e.g. "utensil"), the contexts, the forbidden contexts and the relevant stat NAMES; **the values are left for you to fill in** (nothing is invented);
  - **Save** saves everything (stats, contexts, tags) and closes the panel; Enter in the tags field also saves the tags and closes the panel;
  - the name "Catalogue Prophétie" designates the `Catalogue/` folder; the Workshop's catalogue (`Outils/Workshop/donnees/catalogue`, empty at the start) is still shown under the label "Babillard: project catalogue" (key `catalogue.racine.babillard` of `index.html`, to be renamed with the translation work in progress);
  - search also finds contexts ("kitchen" brings up all the kitchen objects).

## Choosing your catalogue (Nov 17, 2026, continued 3)
- **🔍 Browse** (to the right of the catalogue selector): opens the Windows explorer to choose any folder as the catalogue to sort. The choice is **remembered** from one time to the next (file `racines.json`, next to the server; do not share it).
- **📁 Browse...** in the "Keep" window: choose the destination folder with the explorer; in the category list, "Directly in this folder" puts the article at the first level.
- **All the articles** filed in the catalogue are shown (3D model or not). The "enabled types" checkboxes (section further down) choose which ones to count in the tree and the queue.

## Recycle Bin and restoring
Eliminated articles are in the Windows Recycle Bin (Desktop icon). If Undo cannot restore (or after quitting), open the Recycle Bin, right-click the article's folder, Restore. The log of all actions: `journal.txt` (in this folder).

## Security
The server only listens on 127.0.0.1. It only deletes a folder that is under an allowed root, that contains a fiche.json, with no ".." in the path. The roots are the two catalogues plus the free paths you type.

## Seen on screen (Nov 19)
Captures in `captures-visu\` (archived during the Nov 22, 2026 cleanup in `Archives/Menage-2026-11/Outils/TriCatalogue/`): `avant_*.png` (headless Chrome without WebGL: the 3D model stays empty, a limit of the capture and not of the tool) and `apres_*.png` (SwiftShader software rendering: the model is displayed).
- **Works**: Sort (green dumpster in 3D, buttons Eliminate / To fix / Keep / Undo, counter 1/161), Browse (bed in 3D, Previous / Next, tag suggestions), List (table #, Name, Shelf, Status, Size), shelf tree with counters. No JS error in the console (only a GPU warning from SwiftShader).
- **No sound, no flash** on opening; keyboard shortcuts and dictation only act if the window has focus.
- **Added**: a read-only test parameter `?vue=trier|parcourir|liste` (opens the view directly).
- **Not verified on screen** (needs clicks): Keep window, Finish, dictation, Credits panel (below the fold of the left panel). `apres_accueil.png` is taken before the model finished loading (empty 3D): use `?vue=trier`.
- **Still broken**: nothing found.

## Tier 2: filters by tag and by context (Nov 19)
- **Already in place before this tier** (verified): stats, contexts, forbidden contexts and tags are read from and written to the article's `fiche.json` (`stats` = object `name: value`; `contextes`, `contextes_interdits`, `tags` = lists of strings), editable in the "Stats & context" panel, with suggestion chips. Only those fields are changed, nothing else in the card.
- **New: two filters** under the "View" menu: "All tags" and "All contexts", with the number of articles in parentheses, for the folder chosen in the tree. They combine with each other, with the search and with "View", and update after "Save". API: `GET /api/facettes?dossier=`; `/api/articles` accepts `&tag=` and `&contexte=` (accent- and case-insensitive).
- `WORKSHOP_PORT` and `WORKSHOP_NOIDLE` are accepted (in addition to `TRI_PORT` / `TRI_NOIDLE`).
- Read-only test: `?vue=parcourir&tag=mobilier&contexte=chambre`.
- **Limit**: the suggestion chips still come from the internal rules of `serveur.js` (`REGLES`). `../noyau` and the architecture plan were not readable in that session (access denied / core not found): no suggestion from the core is wired, and exact compatibility with Jukebox / Perfect Motion / Voice Forge could not be compared with their code.
- Verified: API on a fresh test catalogue (facets, filters alone and combined, writing then re-reading the card); capture `captures-visu\p2_parcourir.png` (empty 3D model: fake test .glb).

## The Catalogue reads everything (Nov 23, 2026, Steve: "sorting = the Catalogue")
- **All the articles** filed in the catalogue can be sorted, not only those with a 3D model: animations, sounds, voices, images, videos... The preview follows the type: `.glb` in model-viewer (as before); otherwise the Workshop's shared viewer (`Outils/Workshop/noyau/visionneuse/`): an **animation plays on a UE5-rigged model of your choice** ("On" menu: base bodies, races, characters of the Catalogue; list read from `Catalogue/Personnages` and `Assets/Tripo/{Corps,Races}`), a sound plays, an image is displayed. A free catalogue outside Grok_Engine only keeps the `.glb` preview.
- **Clip by clip**: an article that has an `index.json` (e.g. `Catalogue/Animations/UE5`, 184 animations) is sorted animation by animation. Keep = a status in the article's card (field `clips`, no copy); Eliminate (hold 2 s) = **the animation file alone** goes to the Windows Recycle Bin, the article stays; ↶ undoes (restore from the Recycle Bin).
- **🔧 To fix = a task**, linked to the object (`taches.db`, table `cibles`, through `Outils/Workshop/noyau/objets.js`) for the characters specialist, project grok-engine. **The card is no longer touched** (neither status nor note). The "To fix" view and the "Fix in progress" mention are read from the database; when the task is closed, the object comes back. ↶ throws away the new task (an existing task receives a note). Old cards marked `a-corriger` stay visible in the view.
- **"Open in ... ↗"** next to the title: the craft's workshop (Perfect Motion for an animation, Voice Forge for a voice, SoulForge for a character, Crazy Threads for a garment, Jukebox for a piece of music), opened in the Workshop on that file (`#fichier=<path>`).
- Tests: `node Outils/TriCatalogue/test-catalogue-tout.js` (test catalogue and database), `node Outils/Workshop/noyau/test-corrections-outils.js`.

## Trying a model (Nov 25, 2026)
- A **model** (an article of `Catalogue/Personnages` with a rigged body `…rig_UE5.glb`, e.g. Base man, Elf woman, Optimus) opens in **Try** mode: its **kept version** (the card's `version_retenue`, otherwise the most recent of `Essais/vN`) with **its own animations** (`Catalogue/Animations/UE5/<source>/<Model>/idle|walk|run|jump.fbx`; otherwise the shared Quaternius library).
- **Click in the view** (or 🎮 Try): ↑ ↓ move forward / back, ← → turn, Shift run, Space jump; the mouse turns the camera, which follows the model. **Esc** or a click outside the view: the keyboard goes back to sorting (the arrows do not sort while you are driving).
- Animals (their own skeletons) keep the simple 3D preview for now.

## Enabled types (Dec 3, 2026)
- **Four checkboxes** under the "View" menu, at the same level as the tag and context filters: 3D models, sounds and music, images and textures, animations. All are checked at the start. Unchecking a type removes it from the tree (folders and counters) and from the queue. Checking it again brings it back.
- An article is classified by its preview: model or rigged body → 3D models; sound → sounds and music; image → images and textures; `.fbx` animation or clip of an `index.json` → animations. An article that is none of these four (a lone video, for example) stays visible.
- The choice is remembered from one time to the next (`types.json`, next to the server, like `racines.json`; do not share it).
- API: `/api/arbre` and `/api/articles` accept `&types=modeles,sons,images,animations` (the checked types). Without a parameter, the server takes `types.json`, or everything checked if there is no file yet.

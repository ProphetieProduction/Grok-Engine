# The Workshop: tool conventions

Standalone tools that share **the data folder** (`Outils/Workshop/donnees/`, the workspace) and the task list (`taches.db`). Full plan (archived): `Archives/Workshop/PLAN-ATELIER.md`.
Vision (archived): `Archives/Workshop/VISION-OUTILS.md`.  Tier 1 = the database that works; the tools are prototypes to communicate the vision.

| Tool | Folder | Port | Tier 1 |
|---|---|---|---|
| ~~Bulletin Board (the old tool)~~ | `Archives/Atelier/Page-port-47840/` | 47840 (stopped on Nov 28, 2026) | replaced by the Home page (48000); "Bulletin Board" now only names the Workshop widget (quick links to whatever needs Steve's attention) |
| Catalogue | `Outils/TriCatalogue/` (existing) | 47831 | done (search, to fix, tags, credits) |
| SoulForge (journey prototype) | `Outils/Workshop/SoulForge/` | 47841 | guided journey, "complete character" |
| Crazy Threads (prototype) | `Outils/Workshop/CrazyThreads/` | 47842 | photo to tagged pieces |
| Perfect Motion | `Outils/Workshop/PerfectMotion/` | module (48000, `/m/perfectmotion/`) | view and sort every animation of the Catalogue (Nov 23, 2026) |
| Voice Forge | `Outils/Workshop/VoiceForge/` | 47844 | voice cards (voice lab) |
| Jukebox | `Outils/Workshop/Jukebox/` | 47845 | music library and prompt sheets |

The tools in this folder are local **Node.js applications with no dependencies** (127.0.0.1 only), each with an HTML page.
They do not replace the Unreal projects SoulForge / Crazy Threads (`Outils/MetaHuman/SoulForge`, `Outils/MetaHuman/CrazyThreads`): they are the
standalone prototypes of the journey, and can be packaged (copy `noyau/` + the tool's folder).

**Shared interface principles** (eliminate by holding 2 s, keep with confirmation and remembered choices, suggestions as chips, magnifier in the field, Ctrl+Space dictation, icons...): see section 8 of [`ARCHITECTURE.md`](ARCHITECTURE.md). The core already provides dictation, icons and the message "Quit, then restart the tool" when a server is older than its page.

## Interface language (English by default, Steve, Nov 28, 2026, 12:13 AM)
The interface of every web tool of the Workshop is **in English by default** (demos, screenshots). A **🌐 EN | FR** selector sits at the top right of the Home page (48000, `#choixLangue` next to the clock) and in the left column of the Catalogue. The choice is **shared by all ports**: `noyau/langue/choix.json` (absent = English), plus `localStorage`; tools opened inside the Home page follow immediately.
- Module: `noyau/langue/` — `langue.js` (client), `serveur.js` (routes served by the Home page, `creerServeur` and the Catalogue: `GET /langue/langue.js`, `GET /langue/<code>.json`, `GET|POST /langue/choix` = `/api/langue`), one dictionary per language (`en.json`, `fr.json`).
- **Adding a language = adding a `<code>.json`** (same keys as `en.json`, plus `"_meta": { "nom", "court" }`): the selector builds itself.
- In a page: `<script src="/langue/langue.js"></script>` first (in `<head>`), `<html lang="en">`, English text by default, then `data-i18n="key"` (text), `data-i18n-html="key"`, `data-i18n-attr="title:key;placeholder:key2;aria-label:key3"`. In JS: `Langue.t('key', { n })` (the Home page: `tl()`, the core: `tc()`), and `Langue.surChangement(fn)` to redraw whatever is built in JS.
- **Only the interface** is translated (buttons, titles, labels, messages, tooltips, aria). Not the bots' names, nor the content of the database (tasks, wishes, cards, questions), nor file names, nor the content of the games. Folder names stay in their original language.
- Test: `node noyau/langue/test-langue.js` (same `en` / `fr` keys, no `fr` string in `en.json`, every visible text of the processed pages goes through `data-i18n`, every key used in JS exists).

## Structure of a tool
```
Outils/Workshop/<tool>/
  serveur.js    require('../noyau/noyau.js') ; calls creerServeur({nom, port, dossierOutil: __dirname, api})
  index.html    <link rel="stylesheet" href="/workshop.css"> ... <script src="/workshop.js"></script> ; await enTete('Name')
  Lancer.bat    starts the server and opens the browser
  README.md     short instructions + known limits
```

## Core (`noyau/noyau.js`)
- `donnees()`, `dossierCatalogue()`: the default data folder is `Outils/Workshop/donnees/` (the `GROK_DONNEES` variable gives another one, for tests only; the old `BABILLARD` still works).
- `creerArticle({rayon, nom, id, fiche})` creates `catalogue/<shelf>/<name>/fiche.json` (+ `Essais/`) without ever overwriting.
- `listerArticles({rayon, type})`, `majFiche(dir, fn)`, `ecrireFichierArticle(dir, sous, nom, base64)` (images, sounds, models).
- `journal(tool, action, detail)`, `lirePerks()`, `envoyer(res, code, obj)`, `slug(text)`.
- Files served by `/fichier?chemin=` (.glb models, images, sounds) only from under the data folder.
- Client: `workshop.js` (`$`, `esc`, `api`, `toast`, `fichierEnBase64`, `urlFichier`, `enTete(title)`), `workshop.css`.
- 3D viewer: `<script type="module" src="/model-viewer.min.js"></script>` then `<model-viewer camera-controls src="...">`.

## Card format (an extension of the catalogue format)
`id, nom, rayon, type, statut, origine, tags[], contextes[], stats{}, corrections[], historique[], note` + fields specific to the tool.
Statuses: `a-valider`, `retenu`, `a-corriger`, `elimine`.
**type**: `personnage`, `vetement`, `animation`, `voix`, `musique`, `objet`.
A complete character: `corps`, `posture`, `animations[]`, `vetements_defaut[]`, `sous_tenue`, `voix`.

## Rules
- Nothing is erased (status `elimine`, or "to fix" with a note). No file deletion.
- No secret (API key) in logs or databases; in a repository file, `finir` refuses it (`noyau/verif-gardes.js`).
- Providers (AI) are adapters, disabled by default: tier 1 works **without** an account or a token.
- The interface follows the browser's language (`fr` and `en` available), kept sober. No nudity or sexual content.
- Every tool provides: a possible test server (variables `WORKSHOP_PORT`, `WORKSHOP_NOIDLE=1`, `GROK_DONNEES=<test folder>`).

---

## Launching, restarting, scheduled task (formerly accueil/README.md)

# The Workshop's Home page

One single page for the whole local network (PC, tablet, phone): the office scene with the bots, the Wishlist drawer, the Binder, the Bulletin Board, the dial, the jukebox, and the tools displayed INSIDE the Home page (relay `/outil/<id>/` or modules `/m/<id>/`). Plain Node.js, no dependencies. The Home page reads; it only writes to `taches.db` through the core (`noyau/taches.js`, `noyau/genie.js`), in Steve's name (`qui = atelier`).

## Launching, restarting

- Port: **48000** (`WORKSHOP_PORT` for another port). Listens on `0.0.0.0`, private network only (host and `Origin` are checked).
- Scheduled task **"Workshop - Accueil"**: at session logon, runs `garde-accueil.ps1`, which restarts `node serveur.js` (with `WORKSHOP_PORT=48000`) every 15 s if nothing is listening on 48000. One single guard (mutex). Log: `%LOCALAPPDATA%\Atelier\garde-accueil.log`. Install / remove: `installer-garde.ps1 [-Retirer]`.
- Restart (after a server code change):
  1. stop the process listening on 48000: `Get-NetTCPConnection -LocalPort 48000 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }`;
  2. `Start-ScheduledTask -TaskName 'Workshop - Accueil'`;
  3. check: `GET http://127.0.0.1:48000/api/ping` must answer `{ ok: true, outil: 'Accueil' }`.
- A page-only change (`accueil.js`, `scene.js`, `.css`...) needs no restart: the page compares `/api/version` and reloads.
- Opening the window: desktop shortcut → `Ouvrir-Workshop.vbs` → `Ouvrir-Workshop.ps1` (starts the server if it does not answer, then Chrome in app mode). `Lancer.bat`: the same, simpler.

## Files

- `serveur.js`: the server (static files, tool relays, modules, API, SSE stream, conflict publication); it also carries Genie's clock (`noyau/genie.js`: one tick per second, the only path that sends tasks to the bots; `WORKSHOP_HORLOGE=0` turns it off, never on a test instance).
- `index.html`, `accueil.js`, `accueil.css`: the page (windows, tools in a frame, Wishlist drawer, Binder, bot panels).
- `bureau.js`: drawing of the desk and the camera (drag, pinch, wheel).
- `scene.js`: the 1920 × 1080 scene (bots, speech bubbles, ✔ seal, ☁️ cloud, dial, jukebox, Bulletin Board cork).
- `postes.js`: layout and data of the scene (stations, bots, image layers, fallback music). Also read by the observer.
- `musique.js`: the desk jukebox (validated songs, a single audio player).
- `clic-fenetre.js`: decides what a touch does when a window is open.
- `observateur.js`: pure observer (registries, tree, live CLIs); only writes `conflits.json`.
- `temoin-cli.js`: pure functions that read the command line of a live CLI (bot, tool, pass).
- `erreurs.js`: the server's error log (`donnees/erreurs-accueil.txt`, outside git; URLs and keys masked).
- `outil-a-jour.js`: is a relayed tool out of date (to restart before opening)?
- `photo-arborescence.js`: produces and maintains the reference sheet `arborescence.json` (`--remplacer`, `--enregistrer <path>`, `--ajouter-nouveaux` for housekeeping: new folders whose parent is already in the snapshot). Trial folders `Outils/Workshop/tmp-*` are not recorded. The draft goes in `os.tmpdir()` / `%TEMP%`, not in the repository. The Home page runs `--ajouter-nouveaux` at startup (except on a test instance).
- `arborescence.json`: reference sheet of the tree (fallback if no sheet is found elsewhere).
- `conflits.json`: the observer's conflict report; `conflits-publies.json`: ids already published (outside git).
- `assets/`: images, sounds and video of the scene (served under `/assets/<name>`, one level only).

## Main routes

- `GET /api/ping`: alive. `GET /api/version`: fingerprint of the page's code.
- `GET /api/bureau`: full state of the desk (bots, dial, open questions, urgent ones, each bot's status).
- `GET /api/flux`: SSE stream. On connection, the full state (`bureau`, `conflits`), then only the differences; recomputed at every change seen by the observer, at every gesture, and every 20 s if there is a client.
- `GET /api/statuts-bots`: each bot's status (`noyau/statut-bots.js`).
- `GET /api/wishlist`, `GET /api/wishlist/journal`, `POST /api/wishlist/geste`: Steve's board and sorting (`taches.js trier`).
- `POST /api/souhait`: "✨ Wish" / "⚡ Urgent wish" → Genie (`taches.js souhait`); the database only, the clock sends the task at the next tick.
- `POST /api/taches`: a direct request from Steve (`taches.js ajouter`). `POST /api/taches/<id>/valider|rouvrir`. `GET /api/taches/projets`.
- `GET /api/questions`, `POST /api/questions/<Q-…>/repondre`: open questions and Steve's answer.
- `POST /api/rythme`: dial (confirmed gesture) → `genie.ecrireVitesse` (the variable only; the next tick applies it).
- `GET /api/etats`: labels of the official states (`noyau/etats.js`).
- `GET /api/conflits`, `GET /api/arborescence`, `GET /api/arbre`: conflicts, reference sheet, tree.
- `GET /api/classeur`, `/api/classeur/<drawer>`, `/api/classeur/regles`, `/api/classeur/personnages[...]`: the Binder, read-only.
- `GET /api/outils`, `POST /api/ouvrir/<id>`, `GET /api/fraicheur/<id>`: relayed tools (the Catalogue, the game: a project of the projects table that has a port).
- `GET /api/jukebox`, `/api/jukebox/audio/<id>`: validated songs (Range).
- `/outil/<id>/…`: relay (Catalogue 47831, the game: port read from the projects table). `/m/<id>/…`: modules (perfectmotion, soulforge, voiceforge, crazythreads, jukebox). `/visionneuse/*`, `/api/visionneuse/*`: viewer (`noyau/visionneuse`). Language: see `../noyau/langue/`.

## Data sources

- **`taches.db`** (`Outils/Workshop/donnees/`, through `noyau/taches.js`): the only source of tasks, of the wishlist, of Genie's variable, of passes, questions and validations. No JSON or MD copy is read.
- **A bot's status**: `noyau/statut-bots.js`, from `taches.db` only. A living pass = at work; an open question or a blocked task = waiting; otherwise at rest. The only timer is the pass's lease (120 min by default).
- **Cloud ☁️**: the observer checks every 10 s for live `claude.exe` / `grok.exe` processes (a background PowerShell); `temoin-cli.js` reads the bot from the prompt (`[BotName]`). The cloud is displayed next to the bot, without animation. It never changes the status.
- **Dial**: displays Genie's variable (the `rythme` field of `/api/bureau`, name kept); it only writes it by calling Genie (`POST /api/rythme` → `noyau/genie.js`). What happens next (who receives a task) is decided by Genie's clock alone.
- `classeur.db`: rules and characters (read-only here).

## Sending tasks

No button wakes a bot. Genie's clock (in this server) is the only sending path: every second, it gives a task to each reachable bot (webhook present in `.keys/webhooks/`, see its README) that has no open pass, according to the speed. Wish, request, answer, reopen and dial only write to the database. Simulation without sending anything: `node Outils/Workshop/noyau/genie.js tour`.

## Tree conflicts

The observer compares the real tree with the reference sheet (the data's `arborescence.json`, otherwise `Regles/`, otherwise the one here). A conflict has a stable id and resolves itself when the cause disappears. New red conflicts are published as a question for the coordinator in `taches.db` (one question per 60 s window, 20 per day at most; never the same id twice). The Home page never moves, renames or deletes anything. `ACCUEIL_ESSAI=1`: test instance, no publication.

## Testing

`node Outils/Workshop/noyau/lancer-tests.js` runs every test. A single targeted test file, with node, from the root of the repository (temporary databases and folders, never the real database):
`node Outils/Workshop/accueil/test-taches-accueil.js` (or `test-souhait.js`, `test-babillard-mur.js`, `test-erreurs-accueil.js`, `test-publication-conflits.js`, `test-observateur-preuves.js`, `test-observateur-bots.js`, `test-photo-arborescence.js`, `test-temoin-cli.js`, `test-clic-fenetre.js`, `test-menu-titre.js`, `test-outil-a-jour.js`, `test-classeur-accueil.js`, `test-documents-classeur.js`, `test-personnages-classeur.js`, `test-visionneuse-accueil.js`). Test variables: `WORKSHOP_PORT`, `ACCUEIL_ESSAI=1`, `GROK_TACHES_DB`, `GROK_DONNEES`, `ACCUEIL_CONFLITS`, `ACCUEIL_PUBLIES`, `ACCUEIL_WEBHOOKS`, `WORKSHOP_ASSETS`, `WORKSHOP_POSTES`.

## Off limits for bots

- Never write to `taches.db` other than through `noyau/taches.js` / `bot.js` / `genie.js`. No mirror file (JSON, MD) of the tasks, of Genie's variable or of the statuses.
- Do not add timers or boolean states: one state = one machine of `noyau/etats.js`.
- Do not start a second instance on 48000, nor a test without `ACCUEIL_ESSAI=1` and a temporary database.
- Never log or display a webhook URL, a key or a header.
- `noyau/langue/`, `Outils/TriCatalogue/`, `Wiki_*`: `finir` refuses without `--go-steve` (`noyau/verif-gardes.js`).

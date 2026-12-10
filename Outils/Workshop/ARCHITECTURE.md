# Workshop: architecture

The Workshop is the program of the Grok Engine: a task database, a binder of rules, a web interface (the Home page and
its scene) and a set of tools. It keeps no data in its own folder: everything that belongs to one installation lives in the
repository, next to it. This document describes the real state of the program.

## 1. The pieces

```
Outils/Workshop/
  accueil/        the Home page: web server (port 48000), the scene, the Bulletin Board, the observer, the guard
  noyau/          the library: taches.js, classeur.js, etats.js, genie.js, chemins.js, validations, checks
  noyau/public/   workshop.js: the pages' shared kit (windows, 2-second hold, dictation, folder magnifier)
  noyau/langue/   the interface dictionaries (fr.json, en.json)
  TriCatalogue/   the Catalogue (the only tool with a port of its own, 47831, relayed by the Home page)
  PerfectMotion/  SoulForge/  CrazyThreads/  VoiceForge/  Jukebox/   the tools, mounted as modules
  icones/         the tool icons
```

The tools live in `Outils/Workshop/<tool>`. Each one is a **module** mounted in the Home page's server under
`/m/<id>/` (Perfect Motion, SoulForge, Crazy Threads, Voice Forge, Jukebox) and can still be launched alone for a test.

## 2. Configuring an installation

The program is neutral: it contains no path, no bot name and no rule that belongs to one installation.
The owner's configuration lives in `Sources/Base/` (outside git):

| File | Role |
|---|---|
| `Sources/Base/workshop.json` | the paths (data, binder, projects, catalogue, scene), the port, and the settings: `responsablePaliers`, `bots_texte`, and optionally `fuseau` (time zone) |
| `Sources/Base/verif-public.json` | the place, language and name terms that `verif-public.js` looks for in a public text |
| `Sources/Base/postes.js` | the layout of the scene and its stations (the owner's 12 bots) |

`noyau/chemins.js` is the only place that knows where the program, the repository and the data are. It reads the config
(`WORKSHOP_CONFIG` for tests, otherwise `Sources/Base/workshop.json`). Its functions `reglage(nom, defaut)` and
`fichierReglage(nom, defaut)` read a setting: the key in `workshop.json`, otherwise `<config folder>/<name>.json`,
otherwise the **program's neutral default** (an empty list, a generic role). `accueil/postes-fichier.js` chooses the
layout: `WORKSHOP_POSTES`, otherwise the installation's own (`Sources/Base/postes.js`), otherwise the neutral one
(`accueil/postes.js`, roles only, no bot names).

Without a config, the Workshop still starts: fresh data in `Outils/Workshop/data`, neutral layout.

**Time zone.** Dates written by the server (task log, validations, wish list) are ISO 8601 with the real UTC offset.
`noyau/heure.js` is the single place that picks the time zone: the `WORKSHOP_TIMEZONE` environment variable, otherwise the
`fuseau` key of `workshop.json` (an IANA name such as `Europe/London`), otherwise the machine's own time zone. Pages shown in
the browser use the browser's time zone.

## 3. The data

Two SQLite databases, one source per fact:

- **`taches.db`**: everything that is to be done. Tables: `taches`, `historique`, `questions`, `validations`, `passes`,
  `bots` (the registry of bots and their roles), `projects`, `contacts`, `rythme`, `pokes_steve`, `comptes_rendus`.
- **`classeur.db`**: everything that is known and filed. Rules, decisions, characters, compositions, documents, resources.

The files (models, textures, sounds, animations) stay on disk, in the catalogues; the databases only keep their paths. A
JSON file next to a database is only an **export** rewritten by the core.

**Task addresses**: a task carries a tier (`charge`, `specialiste`, `ouvrier`) or a unique role
(`charge:<project>`, `specialiste:<specialty>`), never a bot's name. The lead of a project judges its tasks done,
assigns them and unblocks them; the owner can do anything.

## 4. The server and the interface

- **One server**, the Home page's, on port 48000 (`WORKSHOP_PORT`, otherwise 48000). It serves the page, the API and the live
  stream (SSE), and mounts the tool modules.
- **The guard** (`accueil/garde-accueil.ps1`, the scheduled task "Workshop - Accueil") restarts the server if it goes down.
- **The scene** shows the stations and the bots of the loaded layout; the bots' names and roles come from the `bots`
  table (`accueil/noms-bots.js`).
- **The Bulletin Board** (a widget of the scene) shows what is waiting for the owner: open questions, validations, blocked
  tasks.
- **Language**: the interface follows the browser's language (`fr` and `en` are available), through `data-i18n` and the dictionaries.

## 5. Genie and passes

Genie (`noyau/genie.js`) decides who works: it hands out tasks according to their address (role or tier) and their priority.
Taking a task opens a **pass** (table `passes`); finishing, releasing or blocking it closes the pass; a pass with no news
gives its task back. A launcher only starts with the id of a living pass.

## 6. The checks

- `noyau/verif-gardes.js`: before a commit, refuses a key or a token, and protects certain paths (Wiki_*, language, TriCatalogue,
  Mecanismes, rules).
- `noyau/verif-public.js`: lint for a public text (amounts, offers, keys; places and names according to the installation's config).
- `noyau/verif-commit.js`, `verif-licences.js`, `verif-profils.js`, `verif-renvois.js`: targeted checks.

## 7. Testing

`node Outils/Workshop/noyau/lancer-tests.js` runs every test. A single targeted test file, with node, from the root of the
repository: `node Outils/Workshop/noyau/test-<subject>.js`.
Tests use a temporary database and a trial repository (`GROK_TACHES_DB`, `GROK_DONNEES`, `WORKSHOP_CONFIG`); they neither
read nor write the installation's data.

## 8. Interface principles

1. **Nothing is erased.** Eliminating = Recycle Bin, by holding the button for 2 seconds. "I don't like it" = to fix, with a note. Every action has an undo.
2. **Keeping = a confirmation window**: destination, suggested category, copy or move.
3. **Choices are remembered** from one time to the next.
4. **Suggestions = clickable chips**; nothing is erased.
5. **Saving = done.**
6. **Pick your folders** with a magnifier or a 📁 in the field.
7. **Only show what the tool knows how to handle.**
8. **Dictation everywhere**: Ctrl + Space.
9. **Every card carries** a name, tags, contexts, stats, history, notes, finishing requests.
10. **Finishing touches**: the click records a request (`noyau/finitions.js`).
11. **Layout** aligned, with no horizontal scrolling.
12. **A server older than the page** says to restart the tool, never "Error 404".
13. **Identity**: every tool has its own icon (`icones/`).
14. **Check on screen.**

## 9. The bots' contract

1. **One single work list**: `taches.db`, through `taches.js`.
2. **One single binder**: `classeur.db`, through `classeur.js`.
3. **One single tree**: an asset goes to its place in the existing catalogue.
4. **One task at a time, given by Genie**, with a living pass.
5. **A question to the owner = a question in the database**, never only a message.

## 10. Exportable

The Workshop exports as a program: the core, the server, the scene and the tools, with empty databases. Everything that
belongs to one installation (paths, layout, terms to watch, bot lists) lives in its configuration, never
in the code.

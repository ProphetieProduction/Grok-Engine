# The Workshop

> **This is a work in progress.** It is not a product and it is not finished. It is a workshop built in the open, by one human and a crew of AI agents, mostly for the fun of making it. Things break, change and get rebuilt while we use them. Poke around, borrow whatever helps, and do not expect polish.

The Workshop is the part of the Grok Engine that [Prophétie Production](https://prophetieproduction.com) uses to make games with a team of AI bots: one shared work list, one web room to watch the work happen, and a small set of tools for the assets.

It is plain Node.js with no dependencies, no accounts and no keys required. Everything runs on your own machine.

## What is inside

Everything lives in `Outils/Workshop/` (the folder names are in the language of the studio, the interface is English by default and switches to a second language).

| Folder | What it is |
|---|---|
| `accueil/` | The home page and its server (port 48000): the room, the work list, the rules binder, the music player. |
| `noyau/` | The core library: the task database (SQLite), the rules binder, task states, the task dispatcher, path and settings handling, and the checks (`verif-public`, `verif-gardes`, ...). |
| `TriCatalogue/` | Sort a catalogue of assets (models, sounds, animations, clothes) and send an item to the right tool. |
| `CrazyThreads/` | Turn photos into tagged clothing pieces, build a wardrobe and outfits on a mannequin. |
| `SoulForge/` | Make a character from a catalogue model and make it unique. |
| `VoiceForge/` | A voice lab: shape a voice, try it, save it to the catalogue. |
| `Jukebox/` | A music library with prompt sheets and a generator behind optional providers. |
| `PerfectMotion/` | Fix an animation on the model of your choice, without Blender. |

The design is described in [`Outils/Workshop/ARCHITECTURE.md`](Outils/Workshop/ARCHITECTURE.md). The conventions and house rules are in [`Outils/Workshop/README.md`](Outils/Workshop/README.md) and in the README of each tool folder.

## Run it

You need [Node.js](https://nodejs.org) 24 or newer (the task database uses the built-in `node:sqlite`).

```
node Outils/Workshop/accueil/serveur.js
```

Then open http://127.0.0.1:48000. Set `WORKSHOP_PORT` to use another port. With no configuration, the Workshop starts empty and keeps its data in `Outils/Workshop/data/` (ignored by git).

## Your own settings

The program contains nothing that belongs to an installation: no names, no layout, no data. Your settings live outside the program, in a folder of your choice, and are never committed.

1. Create a folder for your data, for example `Sources/Base/`, and put a `workshop.json` in it. Point to it with the `WORKSHOP_CONFIG` environment variable, or use that exact path, `Sources/Base/workshop.json`, at the root of the repository.
2. `workshop.json` can set: `racine`, `donnees`, `classeur`, `projets`, `catalogue`, `cles`, `scene`, `port`, `outils`, `postes`, `fuseau`. Relative paths are relative to the repository root.
3. Any other setting is read from `<config folder>/<name>.json` when it is not in `workshop.json`, and is empty by default. Examples: `responsablePaliers`, `bots_texte`, `acteurs`, `gardes`, `observateur`, `sectionsParDefaut`, `personnages`, `verif-public`.
4. A scene layout is a `postes.js` file in the same folder (the neutral one in `accueil/postes.js` is the default). Translations are added on top of the built-in ones with `<config folder>/langue/<code>.json`.

Dates are written in your machine's time zone. To use another one, set the `WORKSHOP_TIMEZONE` environment variable or `fuseau` in `workshop.json` (an IANA name such as `Europe/London`).

Keys and tokens belong in `.keys/` at the root of the repository. That folder is ignored by git.

## Tests

```
node Outils/Workshop/noyau/lancer-tests.js
```

Every test builds its own data in a temporary folder and its own settings. `node Outils/Workshop/noyau/verif-public.js <file or folder>` checks that a text is fit to be public.

## License

[MIT](LICENSE). Copyright (c) 2026 Steve Martineau.
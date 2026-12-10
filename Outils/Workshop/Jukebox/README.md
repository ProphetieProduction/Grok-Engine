# Jukebox (tier 1, advanced)

The Workshop's music library, prompt sheets and generator (through providers). Port 47845. Plain Node.js, no dependencies, **no account or key required**: every provider is disabled by default.

## Launching
Double-click `Lancer.bat` (or `node serveur.js`, then http://127.0.0.1:47845). Test: `WORKSHOP_PORT=47955 WORKSHOP_NOIDLE=1 GROK_DONNEES=<fresh folder> WORKSHOP_CONFIG=<fresh folder> node serveur.js`.

## Flow
1. **Prompts**: write a prompt (style, instruments, BPM, duration, mood, use) -> a "to generate" card (shelf `Musique-prompts`).
2. **Generate**: pick an active provider, estimate the cost (credits, balance before/after, reserve), generate; the result arrives "to validate" with its variants and stems, linked to the prompt card. Real provider: spending confirmation required.
3. **Import** (.wav .mp3 .ogg .m4a .flac) whatever comes from elsewhere; the duration is saved in the card (also for older pieces, computed on display and then saved).
4. **Library** (shelf `Musique`): search, filters, player, edit (title, mood, use, BPM, tags, **contexts, forbidden contexts, stats, "seamless loop"**, suggestion chips), save, **to fix** (window, note required), **set aside = hold 2 s** (no file deleted), **unlink from the prompt**, **variants and stems** (listen, add).
5. **Providers**: a switch per provider, credits, deadline and alerts (read from the inventory), key presence (never the key).
6. **Showcase** (`Vitrine`): per provider, what was done with its credits (tracks, duration, spend). Simulated runs are marked.
7. **Undo** (button or Z): a stack **saved on disk** (`<data folder>/jukebox-annulations.json`), which survives a server shutdown.
The latest choices (filters, tab, volume, loop, import provider/mood/use, generation settings) are remembered.

## Format
Piece: `fiche.json` with `variantes[{nom,fichier,duree}]`, `stems[{role,nom,fichier,duree}]`, `boucle`, `contextes`, `contextes_interdits`, `stats{}`, `generation{fournisseur_id,job,credits,unite,simule,date}`. Files in `Audio/`.

## Providers
`../noyau/fournisseurs.js` (API documented at the top of the file). Only the "simulated" adapter (local, no network, synthetic tone) works; Suno, ElevenLabs, Rodin, Tripo are skeletons, not wired. Keys: the `WORKSHOP_CLE_<ID>` variable or a `cles.json` outside the repository.

## Tier 2: first real provider (local, free)
`fournisseur-local.js` (registered by `serveur.js`): procedural synthesis in Node, no network or key, 16-bit mono WAV at 22.05 kHz, up to 30 s, 0 to 4 variants. The type of sound is chosen by the words of the prompt: `nappe` (pad), `drone`, `pluie` (rain), `vent` (wind), `pouls` (pulse, BPM), `clic` (click), `bip` (beep), `whoosh`, `impact` (pad by default). The ambiences (nappe, drone, vent, pluie) loop seamlessly. Cost: 0, unit "gratuit" (free), with no spending confirmation or key (the Jukebox's `lancer` route bypasses the core's requirement for this provider only; it still has to be turned on with the switch). The pieces are not marked "simulated".
Tested on Nov 19: test server, 5 generations (rain, drone, click, pulse, pad), pieces created, valid WAV files, showcase up to date. Captures (archived during the Nov 22, 2026 cleanup in `Archives/Menage-2026-11/Outils/Workshop/Jukebox/`) `captures-visu\p2_*.png`.
- **ElevenLabs adapter: NOT done.** The pass was not allowed to read `Grok_Engine\.keys\` or to write in `../noyau/`: impossible to know whether a key exists and to modify `fournisseurs.js`. To be redone with that access (ElevenLabs adapter, confirmation + estimate, dry test up to the built request).
- Remaining: listening to the generated sounds (quality judged by ear by Steve), local stems, balance shown as "unknown" for the local provider (to be replaced by "free").

## Known limits
- Interface seen on screen on Nov 19 (see the "Seen on screen" section below); click-driven actions (windows, generation) remain to be seen.
- Files in base64 (120 MB limit). Pieces generated in the simulated test are 8 kHz tones, not music.
- No loop points (start/end): only the "loop" indicator.
- The Jukebox's undo stack belongs to the tool (the kit's `/api/noyau/annuler` is not used, because links and file additions must be undone too).
- Audio files that were added and then undone stay on disk (nothing is erased).
- No folder field (magnifier): nothing to choose at tier 1.

## Seen on screen (Nov 19)
Captured with headless Chrome (1600×1000, test server with 2 imported pieces and 1 prompt card), captures in `captures-visu\` (`avant_*.png`, `apres_*.png`). Test parameter `?vue=<biblio|importer|prompts|gen|fourn|vitrine>`: opens a tab directly.
- **Works**: the 6 views display, no JS console error, no sound or flash on opening. Library (cards, filters, player), Import, Prompts, Providers (switches, keys "absent"), Showcase (pieces, durations) are readable.
- **Fixed**: narrow numeric fields (BPM, duration, variants) that misaligned the grids of Prompts, Import and Generate.
- **Still to see**: Generate with the simulated provider active (variants/stems), the windows (Edit, To fix, Variants & stems) and the 2 s hold of "Set aside": click-driven actions, not captured. The content only takes ~900 px on the left on a large screen. A prompt card's name is cut at 40 characters.

## What remains toward the final version
A real adapter (local key, balance through the API if offered), long asynchronous download, side-by-side comparison of providers, loop points, transitions and adaptive music direction (P3), a 3D decor piece, full visual check.

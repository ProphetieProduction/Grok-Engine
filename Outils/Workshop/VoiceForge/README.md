# Voice Forge

A voice lab: talk with a voice "on the radio", shape it, save it to the catalogue (shelf `Voix`).
Port 47844. Plain Node.js, no account, no token, no key. Version of Nov 18, 2026 (interface following the interface principles in `../ARCHITECTURE.md`, section 8).

## Launching
Double-click `Lancer.bat` (or `node serveur.js`, then http://127.0.0.1:47844). Test: `WORKSHOP_PORT=47953 WORKSHOP_NOIDLE=1 GROK_DONNEES=<fresh folder>`.

## Features
- **The radio**: you speak (Chrome) or write; the voice answers out loud, "ON AIR" banner. Editable list of lines. **Test the microphone**: level for 5 s, clear messages (refused, absent, busy).
- **Tune the voice**: system voice, speed, pitch, volume, test text (latest settings remembered), name, personality, accent, language, notes, tags (chips).
- **Cards**: "Save" creates an article `Voix/<name>` (never overwriting). Listen, Load, Rename (window), To fix (note required), Set aside by holding 2 s, Put back to validate, **Undo the last action** (survives a server shutdown).
- **Sound samples** in the card (folder `Echantillons/`): made with the **Windows voice** (System.Speech, local, no browser, speed/pitch/volume applied), **recorded with the microphone** (converted to WAV) or **imported** (wav, mp3, ogg, m4a, flac, 25 MB max). The files are kept forever; undoing only removes the reference.
- **Side-by-side comparison**: "compare" on several cards (and the current setting), same text, ▶ per voice or "Play all in sequence".
- **Characters**: "Assign" writes `voix: {id, nom}` in the character's card (same shape as SoulForge; SoulForge is not called) and `personnages[]` in the voice card. A character has only one voice; the old one loses the character from its list. Can be undone.
- **Contexts, forbidden contexts, stats** with suggestion chips from the core.
- **Providers**: voice adapters of `noyau/fournisseurs.js`, disabled by default.

- **The voice's lines (tier 2)**: "Voice lines" section in a card's detail. Each line has text, context, emotion, sample and status (to listen / kept / to fix [note required] / set aside). Add by hand, **import a .txt or .md** (one line per row; bullets, numbers, `>` and `#` headings ignored; `text | context | emotion` accepted; duplicates ignored), **generate** the samples with the card's Windows voice (the card's settings applied; one line or all those without a sample), listen, keep, **export the kept batch**: copied as `Lots/lot-YYYYMMDDHHMM/<voice>_<first-words>.wav` + `lot.json` (text, context, emotion, duration). Changing a line's text sends it "to regenerate". Everything can be undone ("Undo the last action"). Direct link: `/#voix=<card name>`.
- Distinct from the radio's old list of lines (field `repliques[]`, plain strings for the bot in the left column): unchanged.

## Voice card
`type:'voix', repertoire[{id, texte, contexte, emotion, statut, note, fichier (Repliques/<id>.wav), duree, date, perime}], voix_systeme, langue, vitesse, hauteur, volume, accent, personnalite, texte_essai, repliques[], notes, tags[], contextes[], contextes_interdits[], stats{}, echantillons[{fichier, source, date, duree, note}], personnages[{id, nom}], version_de`.

## Tested
Server: list of the Windows voices (Hortense fr-FR, Zira en-US), **real synthesis** of a valid .wav (4.2 s) filed in the card, refusal of an unknown format, wav import, undos (sample, status, tags, assignment), assignment between two voices, characters, providers. **Not verified**: everything that touches the browser (microphone, level, recording, browser voice, audible comparison, 2 s ring, windows); only the script's syntax was checked.

## Limits and what remains toward the final version
- The browser's voices (Chrome/Edge "Natural") cannot be captured; the "Windows" sample may therefore differ from what you hear in the browser.
- **Local Whisper transcription** (a lead, not done): an adapter `outils:['transcription']` that runs `whisper.cpp` (executable + model outside the repository) on the recorded .wav; the microphone already produces 16-bit mono WAV. It would replace Chrome's dictation (also in the core).
- A real conversation (language model): not done.
- Voice providers: no adapter written; to be added in `noyau/fournisseurs.js` (`outils:['voix']`); the file returned by `recuperer()` would go into the card's sample.
- Renaming changes the card's name, not the folder. Setting aside = a status, not the Windows Recycle Bin.
- Lines in game (tier 3) and playback of the samples by the games: to do.

## Seen on screen (Nov 19)
Headless Chrome 1600 px, test server (port 47975, fresh data folder). Captures (archived during the Nov 22, 2026 cleanup in `Archives/Menage-2026-11/Outils/Workshop/VoiceForge/`): `captures-visu\avant_*.png` and `apres_*.png` (home, radio, tune, cards; the tool is a single page with three columns, the views are identical).
- **Works (seen)**: the page loads, no JS console error, no sound or flash on opening; 27 Windows voices listed (7 of them in the installation's language), sliders, test text, providers (Simulated on, ElevenLabs off), the Saved voices column empty with a clear message.
- **Fixed**: the list of lines was white on a dark background; it now follows the theme.
- **Cannot be checked headless**: microphone, browser voice, audible comparison, 2 s ring, dialog windows, cards with samples (no card created on screen).
- **Remaining**: nothing broken seen; the audio functions still have to be tried by hand in Chrome.

## Tier 2: lines (Nov 19)
Verified (test server port 47985, fresh data folder, `WORKSHOP_NOIDLE=1`): adding, refusal of empty text, .md import (bullets, numbers, quote, heading, duplicate), refusal of a file with no line, real generation of 5 .wav files with the Hortense voice (2.4 to 3.1 s), statuses, note required for "to fix", changed text = stale then regenerated on its own, export of 2 kept lines as valid .wav (RIFF) + lot.json, undo, unknown id 404, path outside the catalogue refused. Capture: `captures-visu\p2_repliques.png` (a card with 5 lines, every status). **Not verified**: listening on click (audio player, no click in headless), the "To fix" / "Edit" window, the import file picker.
**Remaining**: playing a line with the browser voice (only the Windows voice is exported), samples per line also for online providers, lines in game (tier 3), permanently deleting a line (today: set aside).

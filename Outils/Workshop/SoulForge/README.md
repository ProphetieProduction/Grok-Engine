# SoulForge

Create a **character** from a **model** of the Catalogue and make it unique (Steve, Nov 25-26, 2026). A Workshop module:
it lives inside the Workshop's server (`/m/soulforge/`, the forge at the characters specialist's station), with no port or process of its own. Works without the bots.

## Flow
- On the left, **all the characters**: sketches (a description, photos, nothing else yet) and the ✔ ready ones. Sketches / Ready filters.
- **＋ New**: man, woman or other (robot...), then the model (base body, races), then the name. **⧉ Create from**: copies the chosen character (model, hair, voice, clothes, settings) under a new name.
- In the center, the character **alive in 3D** on its model, with its own animations: click in the view to drive it (arrows, Shift, Space). Below, its reference photos (click = enlarge) and its bible.
- On the right, the **checklist** up to the **✔ Unreal level**: body, animations, hair, voice, default clothes. Each line opens onto the Catalogue's choices (a voice plays on click); "none" is a choice (bald); "Create in Voice Forge / Crazy Threads ↗"; "Ask the characters specialist".
- **Live settings**: skin tone (multiplied on the skin), height (80 to 120%). Saved in the composition.
- **What the tool cannot do yet** becomes a task for the characters specialist, linked to the character: the face pass (mouth that opens, teeth, separate eyes to set their color), scars, tattoos...

## Data (one source per fact)
- Identity and bible: the Binder (`noyau/personnages.js`). Composition (model, hair, voice, clothes, animations, settings): `noyau/composition.js`, the `composition` table of `classeur.db`.
- The Catalogue article: `Catalogue/Personnages/<group>/<Name>/`; its `fiche.json` receives a `personnage` block (export, never read back).
- Choices offered: `noyau/catalogue.js` (shelves Voix → `Catalogue/Sons/Voix`, Vetements → `Catalogue/Garde-robe/Vetements`, Cheveux → `Catalogue/Garde-robe/Cheveux`).
- API: `module.js` (personnages, personnage, modeles, choix, creer, composer, demander). Test: `node Outils/Workshop/SoulForge/test-module.js`.

The old prototype (port 47841, the game's mannequins, scale sliders) is in `Archives/Atelier/2026-11-26_soulforge-prototype/`.
The Unreal MetaHuman projects stay under `Outils/MetaHuman/SoulForge` (the MetaHuman level will come as another module).

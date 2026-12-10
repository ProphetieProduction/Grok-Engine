# Perfect Motion

The workshop that **fixes an animation**, on the model of your choice, **without Blender** (Steve, Nov 23-26, 2026). A Workshop module:
it lives inside the Workshop's server (`/m/perfectmotion/`, the film-set camera), with no port or process of its own.
**Sorting** animations (keep, to fix, eliminate) is done in the **Catalogue**; the "Open in Perfect Motion ↗" link leads here.

## Usage
- On the left: **the animations of the chosen model** (the folder where they are stored = its body). "Common to all" = libraries with no body (Quaternius...), "All" = the whole Catalogue (first 600). **Clicking an animation that belongs to a body selects that body**; changing the model replays the same animation on the new one, if it has it (Nov 26, 2026).
- **Model**: any UE5-rigged body of the Catalogue (base man and woman, races, robots); the choice is remembered.
- **Speed**: ×0.25 to ×2. **Timeline**: drag to go to a moment (pause); Space = play / pause.
- **Fixing a bone** (the knee that sticks out...): pick the bone (grouped: legs, arms, spine, head, fingers; an orange marker shows it),
  then three sliders (forward/back, sideways, twist, ±90°) over **the whole animation**, **around here** (±0.3 s) or **from ... to ...** (Start here / End here),
  with a 0.15 s fade. "Keep this correction" adds it to the list (✕ to remove it); you can stack as many as you want.
- **Save**: the browser writes the file itself (.glb: the rigged model + the retouched animation).
  - **Save (replace the original)**: the retouched version takes its place; the original is **moved to the Archives** (`Archives/Catalogue/Animations/…`), never erased,
    and marked "eliminated, replaced by ..." in the Catalogue (it no longer lingers among the good ones).
  - **Save as** a new name: a new animation, the original does not move.
  - Retouches go to `Catalogue/Animations/Retouches/<Model>/` (card and index kept by Perfect Motion) and arrive "to validate" in the Catalogue.

## Files
`module.js` (API: `GET api/clips`, `POST api/enregistrer`), `page.html`, `test-module.js` (test animations and Archives).
Shared parts: the viewer (`noyau/visionneuse/`: loading, adapting an animation to a model's bones) and
`three/addons/exporters/GLTFExporter.js` (local, adapted to three r181). If a game requires .fbx, the conversion is a task for a bot.

## The game (Nov 27, 2026)
Perfect Motion **opens in a playable world** (a big room, a character controlled with mouse and keyboard). H = choose the character, P = pause = correction mode right on the body, E = interact. The editor described above is still reachable through `#studio`. See `jeu/README.md`.

# Perfect Motion: the game (folder `jeu/`)

Perfect Motion **opens straight into the world**: the base human model stands in the big room and you control it right away
(locked mouse, third-person camera). You validate its animations by playing; when something looks wrong, you pause and fix it.
First draft of Nov 27, 2026. The old editor (animation list, sliders) still exists: address `…/m/perfectmotion/#studio`.

## Keys (`Input.json`, like the studio's games: no key in the code)
| Key | Action |
|---|---|
| W/Z A/Q S D | move (QWERTY and AZERTY) |
| Shift | run |
| Space | jump (real trajectory: 0.86 m high, 0.7 s in the air) |
| E | interact (sit on an armchair, stand up) |
| G | **gestures**: the menu of all the body's animations (95 for the base human); click = it plays, moving interrupts it, P fixes it |
| H | choose the character (Models / Characters), like in Overwatch |
| P | **pause = correction mode** |
| Esc | release the mouse ("Click to resume" menu) |
Mouse = look, wheel = zoom. To change a key: edit `Input.json` (Ctrl is not used: Ctrl+W closes the window). The C key (crouch, slide) will return with the animations.

## The animations: only Tripo's, specific to each body
The game only plays `Catalogue/Animations/UE5/Tripo/<Body>/` (no more outside library: the Quaternius library came out upside down on our bodies and was removed on Nov 27).
- **idle, walk, run**: as they are (the step speed is tuned so the feet do not slide).
- **Three-part jump**: wind-up (0.2 s), in the air (0.7 s, real trajectory `SAUT_PHYS`, peak ~0.84 m), landing (0.2 s). Tripo's `jump` clip is a series of 5 small hops: three pieces are taken from it (`segment` in etats.mjs). This is a stopgap; the right tool to improve it is the pause (P).
- **Sitting**: the `sit` clip is a seat on a high stool; the character is lowered by 48 cm (`DECALAGE_ASSIS`) for an armchair. The dangling legs go through the base of the seat.
- **To create on the base human**: crouch, slide, standing up/sitting down properly, roll, climb, swim... (see the list of what the Tripo Catalogue lacks: the presets `jump_down`, `dive`, `swim`, `climb`, `fall`, `flip` exist but are not wired yet).

## The pause (correction mode)
The world freezes, a panel opens on the right, the character stays visible. You **click on a body part** (a bone is grabbed, orange marker; the "twist" bones lead back to the main bone),
you **drag** (up/down = forward/back, left/right = sideways, Shift = twist), you set the moment (◀ ▶), "Keep this correction", then
"Save as" (new animation, the original does not move) or "Replace the original" (archived, never erased). Retouches go to
`Catalogue/Animations/Retouches/<Body>/` and arrive "to validate" in the Catalogue. **Placing a foot or a hand**: you click on the foot, the hand (or a toe, a finger) and drag: the tip of the limb follows the mouse in the screen plane, the knee or elbow follows (two-bone inverse kinematics, `ik.mjs`, bone lengths preserved, knee forward, elbow backward). The foot or hand keeps its orientation. The correction acts around the moment (±0.3 s) and shows in the list as "Place left foot". The bone is chosen by geometric proximity (not by skin weights, which are too unreliable on these models), with priority to the foot and the hand. **Lock** ("Moment" menu: "📌 locked"): the foot or hand stays at the same place in the world over the whole range (±0.5 s or the whole animation, 0.15 s fade at the edges): the pose is re-read frame by frame and the leg or arm is recomputed at each frame (`cles` in `correction.mjs`, tested: `node test-correction.mjs`). The "Around here" and "Whole animation" options also apply to simple placing. Limits: one limb at a time, the foot keeps its world orientation (it does not turn by itself), deleting an older correction does not recompute a lock placed after it.

## The files (loaded by page.html as modules, without restarting the server)
| File | Role |
|---|---|
| `Input.json` | the keys |
| `etats.mjs` | **state machine**: `ETAT`, `TABLE` (clip, speed, fade), `CLIPS`, `SAUT_PHYS`, `suivant()`. Pure, tested: `node test-etats.mjs` |
| `entrees.mjs` | reads Input.json, keyboard, Shift always read from the event (never "stuck"); tested: `node test-entrees.mjs` |
| `correction.mjs` | rotation added to a bone over a time zone (0.15 s fade) |
| `ik.mjs` | placing a foot or a hand: two-bone inverse kinematics (pure, tested: `node test-ik.mjs`) |
| `salle.mjs` | the big room: 44 × 34 × 11 m, 9.8 m arena, lounges (Rodin Catalogue), bay windows onto the city, curtains; list of the "interactives" |
| `pause.mjs` | the correction mode |
| `jeu.mjs` | rendering, character, inputs, camera, character choice, jump; ties it all together |

## Adding a movement or an interactive object
1. Movement: a value in `ETAT`, a line in `TABLE`, a rule in `suivant()`, a case in test-etats.mjs. The clip: Tripo (`Animations/UE5/Tripo/<Body>/<name>.fbx`).
2. Object: an element in `interactifs` of salle.mjs (x, z, radius, verb); the action plugs into `suivant()` / `surTransition()` of jeu.mjs.
3. No state booleans: everything goes through `machine.etat`.

## How a clip plays on a body — `adapterClip` (noyau/visionneuse/visionneuse-client.js)
Tripo clips have a rest skeleton with arms hanging; our v3 rigs (`Essais/v3 - repos des clips`) do too. The clip's rotation is taken as it is (`reposVrai` = true).
(The "local" mode for a different rest pose, tried for Quaternius, was removed.)

## Known limits (first draft)
- Crouch, slide, roll: no animation for now.
- Sitting: legs go through the base of the armchair; no movement for sitting down/standing up (it jumps straight to the pose).
- Not yet: climbing routes, swimming, vehicle, clothes, NPCs, characters created in SoulForge (the "Characters" tab is empty).

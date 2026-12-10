# Crazy Threads (tier 1, fleshed out, standalone prototype)

Photo to tagged pieces, wardrobe, outfits on a mannequin. Plain Node.js, no dependencies, no account.

## Launching
Double-click `Lancer.bat` (port 47842). The server stops by itself when the page is closed.
Test: `WORKSHOP_PORT=47951 WORKSHOP_NOIDLE=1 GROK_DONNEES=<fresh folder> node serveur.js`.
Articles go into the task list: shelf `Vetements` (one piece = one article) and shelf `Tenues` (outfits).

## The three tabs
1. **Sewing** (`Couture`): drop a photo (on the box or anywhere in the tab), declare the pieces (name, slot, gender, material, colors, tags, stats 0 to 10, contexts, **forbidden contexts**) with suggestion chips drawn from the catalogue. An optional rectangle locates the piece. The latest choices (slot, gender, material, contexts) are remembered.
2. **Wardrobe** (`Garde-robe`): grid (thumbnail cropped to the zone), filters, search; the card lets you rename, attach a .glb, open the Stats and contexts panel (tags, contexts, forbidden ones, free stats), keep, "to fix" (note required), eliminate by holding 2 s (status only). "Undo" button (stack on disk).
3. **Mannequin / Outfits** (`Mannequin / Tenues`): the mannequin wears the **photo of the piece** (cropped to its zone, in the shape of the slot); "See the colors" switches to flat fills. Pieces with a .glb have a "View in 3D" button. One piece per slot; the saved outfit aggregates: average stats, common contexts (everyone agrees), all contexts, forbidden ones, and flags a **conflict** (allowed by one piece, forbidden by another). Rotation, runway walk.

## Verified
API by script: zone (clamped, ignored if too small), photo, forbidden contexts, rename, undo, outfit aggregation. Page logic through a fake DOM (mannequin with photo, aggregation, memory).
**Not seen on screen**: drawing a zone with the mouse, real drag and drop, the rendering of the thumbnail crop and of the photo on the mannequin, "Rotate", the windows and the kit's ring. To be looked at. Fix made while reading the code: a drop on the box could load the photo twice.

## Seen on screen (Nov 19)
Headless Chrome captures at 1600x1000 on a temporary data folder (4 test pieces): `captures-visu\avant_*.png` and `apres_*.png`.
- **Works**: header, 3 tabs, Sewing (photo loaded, form, chips), Wardrobe (thumbnail crop on the zone, filters, card), Mannequin (piece photos cropped into the shapes, layer order, stats summary). No JS console error.
- **Fixed**: wardrobe cards stretched to the height of the tallest one (now aligned at the top).
- **Test parameters** (read-only): `?vue=couture|garde|mann`, `&photo=<url>`, `&fiche=1`, `&tenue=1`.
- **Still not seen** (impossible without a mouse): drawing a zone, real drag and drop, "Rotate", modals, "View in 3D" (no .glb). The mannequin stays small in a large empty panel; the opaque coat hides the top.

## Tier 2: automatic cutting (Nov 19)
**Suggest the pieces** button (Sewing tab, under the photo). Local, free, no key and no dependency: segmentation in JS in the browser.
- **Method**: background = the median color of the border; foreground = pixels far from the background; horizontal bands of uniform color; each pixel goes to the band closest in color; tight box per band. Slot deduced from position (hat, top, bottom, shoes; a band covering 60% of the height = dress); objects of a different color on the sides = accessory. Suggested name and color ("Blue top").
- **Validation**: a list of suggestions (numbered turquoise frames on the photo); you uncheck, rename, change the slot, then "Add the checked pieces" pours them into the existing form (zone and color prefilled; material, stats, contexts to complete). Nothing is saved without "Save the pieces".
- **ComfyUI**: `GET /api/segmentation/etat` probes ComfyUI over HTTP (127.0.0.1:8188, `COMFY_PORT` to change it). It was running during the test and exposes `SAM3_Detect`, `TripoSegmentNode` nodes, etc.; the page says so. **Not wired yet**: calling a SAM3 workflow requires a model and a graph that could not be verified here (the ComfyUI folder was outside the folders allowed for that pass).
- **Verified**: synthetic test photo (plain background, hat, top, bottom, shoes, bag): 5 pieces suggested, tight zones; capture `captures-visu\p2_decoupe.png`. Test parameter: `?vue=couture&photo=<url>&auto=1`.
- **Limits**: plain background required (flat photo, or mannequin on a neutral background); two pieces of the same color side by side merge; a real worn-clothes photo (skin, folds, shadows) remains to be tested. A real SAM model through ComfyUI will be more reliable.

## Tier 3: cutting with a local model (Nov 28)
**Suggest the pieces** now goes through a local clothing model first: **SegFormer B2 Clothes** (`mattmdjaga/segformer_b2_clothes`, 110 MB), on the graphics card, free, no key.
- **Where**: the model is in `Outils/ComfyUI/models_dl/segmentation/segformer_b2_clothes` (outside the repository); it runs with ComfyUI's Python (`Outils/ComfyUI/ComfyUI/.venv`, torch + transformers already there). ComfyUI does not need to be running.
- **How**: `segmenter.py` = a Python worker started by `serveur.js` on the first request (`POST /api/segmenter`), the model kept in memory, stopped after 5 min with no request or when the server closes. First call ~7 s (loading), then ~0.5 s per photo.
- **What it returns**: one piece per garment found (hat, top, skirt/pants -> bottom, dress, shoes merged, bag, belt, scarf, glasses -> accessory), box, dominant color and **cut-out outline** (transparent PNG). Suggested name "Black dress", "Grey pants"...
- **Saved cut-out**: the article's `Essais/decoupe.png`, `decoupe` field of the card. The wardrobe shows the cut-out; the mannequin places it in the body region (the body shows where the piece stops).
- **Fallback**: photo with nobody in it (garment laid flat), missing model or error -> color regions in the browser (tier 2).
- **Standalone test**: `<ComfyUI's python> -I segmenter.py photo.jpg` writes the cut-outs next to the photo.
- **Verified**: Amara (T-pose, grey on grey: top, pants, socks) and Ani (black lace dress on a busy background: dress, heels), end-to-end API on a test catalogue, captures of the three tabs.
- **Limits**: the model does not tell a coat from a top ("top"; fix the slot); prescription glasses and necklaces are not detected; a hidden piece (heel under the dress) is cut out in part. Model **license**: NVIDIA SegFormer, non-commercial use; the tool stays local, the model is never shipped in a game.

## Full mouse test (Nov 28-29)
Headless Chrome driven through the DevTools protocol (real clicks, drag, keys, hold), test catalogue AND test databases.
- **Seen and working**: dropping a photo, Suggest the pieces, Add, **drawing a zone with the mouse**, typing, chips, Save; wardrobe: card, rename (window), to fix (note required, refused when empty, then a task through Genie), keep, eliminate (short click does nothing, 2 s hold does), Undo, attach a .glb, search; mannequin: pieces put on/removed, colors, rotate, runway walk, saved outfit, View in 3D, list of the 24 mannequins. No JS error.
- **Added**: suggestions that are **safe are checked, doubtful ones unchecked** ("doubtful"): model confidence >= 0.6 and a piece in one block (except shoes), a threshold measured on 54 reference photos (a beard read as "scarf", fairy wings, an object on the workbench: all under 0.55). **Merge the checked** button (a bralette read as "top" + "dress" becomes one piece again: cut-outs recomposed over the union of the zones). Color names by hue and lightness (a dark grey-blue is no longer "brown").
- **Fixed**: Undo's label did not follow the chosen language (`libelleGeste` in workshop.js).
- **Not done**: real drag and drop from the file explorer (the drop is simulated by a drop event; same handler).
- **Testing without touching the real databases**: `GROK_DONNEES=<fresh folder>` is enough (databases and exports go there, no wake-up; `noyau/test-donnees-essai.js`). With a test `GROK_CATALOGUE`, the 3D view of the mannequins answers 403 (their .glb files are in the real Catalogue): normal in testing only.

## 3D booth: the pieces on the base bodies (Nov 29)
Mannequin tab: the cut-out pieces are **worn by a body from the Catalogue**, which turns and walks. Steve's choice: the base bodies (groups Humans and Races: bald, A-pose, in underwear, UE5 rig), **Base man by default**; the choice is remembered. "Flat 2D silhouette" stays last.
- **File**: `cabine.js` (served by `/api/cabine.js`, alone or as a module), on top of `VISIONNEUSE` (local three.js, `adapterClip`). A standalone tool's server now mounts the viewer route (`noyau.js`), like the Home page.
- **Method**: each piece = a shell (a copy of the body's mesh inflated by a few mm, same skeleton: it follows the animation). The cut-out is projected onto it from the front (the same from the back). Height: the **silhouette** of the person in the photo (`segmenter.py` renders it; card field `silhouette`) scaled to the mannequin's size; without a full silhouette: slot box from the bones. Width: **row by row**, the photo's fabric laid over the body's width at that height; below the pelvis, **each leg** takes its half of the fabric; the fabric is filled in (edges and holes of the cut-out) and narrowed by 8% (fringes tinted by the background). Only the bones allowed for each slot receive the piece (never pants on the hands).
- **Animations**: the model's idle and walk (otherwise the shared library), Walk button. The Tripo clips turn the body a few frames after the start: the hip heading is recentered on the average of the first 30 frames of each state (measured at rest BEFORE `adapterClip`, which puts the skeleton back in a bind pose turned 90° on these rigs).
- **Seen** (headless captures, WebGL): the same outfit on Base man, Base woman, Heavy man, Heavy woman, Orc man, Elf woman; from the front, the side, the back, walking.
- **Limits**: projection, not a cloth simulation; a long dress hugs each leg (nothing falls between the legs); the sleeves of a photo with arms along the body sit badly on A-posed arms; the back reuses the front image; a piece with no cut-out (an old piece) is not worn in 3D (flagged under the mannequin); pieces from before Nov 29 have no silhouette (slot box).

## Limits
- The cutting is a suggestion to validate, not a certainty (see tier 2).
- The photo is placed in a fixed 2D shape (no drape or body shape); a piece's .glb is seen beside it, without 3D dressing of the mannequin.
- An "eliminated" piece stays in the catalogue but is no longer offered for outfits. Nothing deletes a file.

## What remains toward the final version
conversation (references, seams, folds, holes); animated runway; store mode (inventory imposed by the game); a real 3D garment (mesh and cloth) instead of projection.

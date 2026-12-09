// Perfect Motion : le monde jouable. Le personnage choisi se promène dans la grande salle (touches d'Input.json, souris verrouillée, caméra à la troisième personne).
//   H : choisir le personnage    G : gestes (jouer n'importe quelle animation du corps)    P : pause = mode correction (pause.mjs)    E : interagir (s'asseoir)    Échap : rendre la souris
// Machine à états : etats.mjs. Décor : salle.mjs. Touches : entrees.mjs + Input.json. Correction : pause.mjs + correction.mjs. Ce fichier relie le tout.
import { ETAT, TABLE, CLIPS, ESSENTIELS, SAUT_PHYS, cadence, nouvelleMachine } from './etats.mjs';
import { construireSalle, envClub } from './salle.mjs';
import { creerEntrees } from './entrees.mjs';
import { creerPause } from './pause.mjs';
// Langue de l'interface (noyau/langue, clés perfectmotion.*) ; sans Langue (tests node) : le texte de repli.
const T = (k, v, repli) => { const L = globalThis.Langue, c = 'perfectmotion.' + k; return L && L.dicts && L.dicts.en && typeof L.dicts.en[c] === 'string' ? L.t(c, v) : (repli !== undefined ? repli : c); };


// Hauteur de chaque corps (m). Les GLB de Tripo font tous ~1 m (échelle normalisée) : la vraie taille vient d'ici.
export const HAUTEURS = Object.freeze({
  'Homme-base': 1.80, 'Femme-base': 1.68, 'Homme-colosse': 2.10, 'Femme-colosse': 1.95, 'Homme-gros': 1.75, 'Femme-grosse': 1.65,
  'Homme-maigre': 1.82, 'Femme-maigre': 1.70, 'Homme-vieux': 1.70, 'Femme-vieille': 1.60, 'Homme-elfe': 1.92, 'Femme-elfe': 1.80,
  'Homme-orc': 2.00, 'Femme-orc': 1.88, 'Homme-troll': 2.50, 'Femme-troll': 2.30, 'Homme-nain': 1.35, 'Femme-naine': 1.30,
  'Homme-eveille': 1.80, 'Femme-eveillee': 1.70, 'Homme-hobbit': 1.20, Atlas: 1.90, Optimus: 1.73,
});
// Le clip Tripo « sit » est une assise sur un haut tabouret (bassin à 1,03 m, pieds à 0,46 m du sol) : on baisse le personnage de 48 cm pour qu'il s'assoie sur un fauteuil de 45 cm, pieds au sol.
const DECALAGE_ASSIS = -0.48;
const MODE = Object.freeze({ JEU: 'jeu', PAUSE: 'pause', HEROS: 'heros', GESTES: 'gestes' });
const specDeEtat = cle => Object.values(TABLE).find(e => e.cle === cle);

// ctx = { THREE, FBXLoader, GLTFExporter, V (VISIONNEUSE), conteneur, charger(chemin) -> Promise<GLTF>, urlFichier(chemin), api(nom, corps), input (rows d'Input.json),
//         modeles [{article, chemin, nom, groupe}], modele { article, chemin }, surModele(m), gestes(article) -> [noms d'animations du corps] }
export async function demarrer(ctx) {
  const { THREE, FBXLoader, V, conteneur } = ctx;
  const etat = { arrete: false, jeton: 0 }; let chargement = true, mode = MODE.JEU;
  const touche = id => { const r = ctx.input.find(x => x.id === id); return r ? r.kb[0].replace('SpaceBar', T('jeu.espace')).replace('LeftShift', T('jeu.maj')) : '?'; };

  // ---------- Rendu ----------
  const rendu = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  rendu.setPixelRatio(Math.min(1.5, devicePixelRatio || 1)); rendu.outputColorSpace = THREE.SRGBColorSpace;
  rendu.toneMapping = THREE.ACESFilmicToneMapping; rendu.toneMappingExposure = 1.0; rendu.shadowMap.enabled = true; rendu.shadowMap.type = THREE.PCFSoftShadowMap;
  rendu.domElement.style.cssText = 'display:block;width:100%;height:100%';
  conteneur.innerHTML = ''; conteneur.appendChild(rendu.domElement); conteneur.style.position = 'relative';
  const hud = document.createElement('div'); hud.style.cssText = 'position:absolute;inset:0;pointer-events:none;font:13px/1.4 system-ui,sans-serif;color:#e8e8ee;text-shadow:0 1px 3px #000;overflow:hidden';
  hud.innerHTML = '<div id="j-etat" style="position:absolute;left:14px;top:12px;font-size:15px"></div>'
    + '<div id="j-aide" style="position:absolute;left:14px;bottom:12px;opacity:.75;font-size:12px"></div>'
    + '<div id="j-invite" style="position:absolute;left:0;right:0;bottom:90px;text-align:center;font-size:17px;display:none"></div>'
    + '<div id="j-charge" style="position:absolute;right:14px;bottom:12px;opacity:.6;font-size:12px"></div>'
    + '<div id="j-toast" style="position:absolute;left:50%;top:18px;transform:translateX(-50%);background:#15171bee;border:1px solid #343a44;padding:8px 14px;border-radius:10px;opacity:0;transition:.25s"></div>'
    + '<div id="j-msg" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:16px;background:#05060acc"></div>'
    + '<div id="j-menu" style="position:absolute;inset:0;display:none;align-items:center;justify-content:center;pointer-events:auto;background:#05060a99;cursor:pointer"><div style="background:#15171bf0;border:1px solid #343a44;border-radius:14px;padding:22px 30px;text-align:center"><div style="font-size:20px;margin-bottom:8px">Perfect Motion</div><div style="opacity:.85">' + T('jeu.cliquerReprendre') + '</div><div id="j-touches" style="opacity:.7;font-size:12px;margin-top:12px;line-height:1.7"></div></div></div>'
    + '<div id="j-heros" style="position:absolute;inset:0;display:none;pointer-events:auto;background:#05060ae6;overflow:auto;padding:28px 40px"></div>';
  conteneur.appendChild(hud);
  const q = s => hud.querySelector(s);
  const dire = t => { const m = q('#j-msg'); m.style.display = t ? 'flex' : 'none'; m.textContent = t || ''; };
  let tToast = 0; const toast = t => { const e = q('#j-toast'); e.textContent = t; e.style.opacity = 1; clearTimeout(tToast); tToast = setTimeout(() => { e.style.opacity = 0; }, 3500); };
  q('#j-aide').textContent = [touche('MoveForward') + ' ' + touche('MoveLeft') + ' ' + touche('MoveBack') + ' ' + touche('MoveRight') + ' ' + T('jeu.bouger'), touche('Run') + ' ' + T('jeu.courir'), touche('Jump') + ' ' + T('jeu.sauter'), touche('Interact') + ' ' + T('jeu.interagir'), touche('Heroes') + ' ' + T('jeu.personnage'), touche('Pause') + ' ' + T('jeu.pauseCorriger'), T('jeu.echapSouris')].join(' · ');
  q('#j-touches').innerHTML = ctx.input.map(r => '<div>' + r.kb.join(' / ').replace('SpaceBar', T('jeu.espace')).replace('LeftShift', T('jeu.maj')) + ' — ' + T('jeu.input.' + r.id, null, r.label) + '</div>').join('');
  dire(T('jeu.preparation'));

  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05060a);
  scene.environment = envClub(THREE, rendu); scene.environmentIntensity = 0.55;
  const cam = new THREE.PerspectiveCamera(58, 1, 0.1, 400);
  const redim = () => { const l = conteneur.clientWidth, h = conteneur.clientHeight; if (l && h) { rendu.setSize(l, h, false); cam.aspect = l / h; cam.updateProjectionMatrix(); } };
  const ro = new ResizeObserver(redim); ro.observe(conteneur); redim();
  const salle = await construireSalle({ THREE, rendu, charger: ctx.charger, dire }); scene.add(salle.groupe);

  // ---------- Le personnage ----------
  const perso = { racine: new THREE.Group(), modele: null, peau: null, mixer: null, actions: {}, clips: {}, base: {}, corr: {}, actuelle: null, hauteur: 1.8, article: null, chemin: null };
  perso.racine.position.set(salle.depart.x, salle.hauteurSol(salle.depart.x, salle.depart.z), salle.depart.z); scene.add(perso.racine);
  const machine = nouvelleMachine(); const finis = new Set(); let gesteEnAttente = false;
  let yaw = salle.depart.yaw, siege = null, vy = 0, enAir = false, atterri = false;   // vy : vitesse verticale du saut ; atterri : les pieds viennent de toucher
  const vue = { yaw: 0, pitch: 0.3, dist: 5, libre: null };   // yaw 0 : caméra au sud du personnage, qui regarde vers le nord (-z)
  const cacheClips = new Map();

  async function clipComplet(article, nom, modele, j) {   // le clip Tripo « nom » du corps, adapté à son squelette (une fois par corps)
    const k = article + '|' + nom; if (cacheClips.has(k)) return cacheClips.get(k);
    const f = await new FBXLoader().loadAsync(ctx.urlFichier('Catalogue/Animations/UE5/Tripo/' + article + '/' + nom + '.fbx')); if (j !== etat.jeton || etat.arrete) return null;
    V.garderRepos(f);
    const m = perso.modele === modele ? modele : null, s0 = m && m.scale.clone(), p0 = m && m.position.clone();
    if (m) { m.scale.setScalar(1); m.position.set(0, 0, 0); m.updateMatrixWorld(true); }   // l'adaptation se fait à l'échelle du fichier ; la taille du personnage s'applique après
    let clip; try { clip = V.adapterClip(THREE, f, f.animations[0], modele, true); } finally { if (m) { m.scale.copy(s0); m.position.copy(p0); m.updateMatrixWorld(true); } }   // true : clip Tripo (leur repos = celui des rigs v3)
    clip.name = nom; cacheClips.set(k, clip); return clip;
  }
  async function clipPour(article, cle, modele, j) {   // le clip d'une entrée de CLIPS : entier, ou un morceau (segment)
    const k = article + '|' + cle; if (cacheClips.has(k)) return cacheClips.get(k);
    const s = CLIPS[cle], entier = await clipComplet(article, s.nom, modele, j); if (!entier) return null;
    const clip = s.segment ? THREE.AnimationUtils.subclip(entier, cle, Math.round(s.segment[0] * 30), Math.round(s.segment[1] * 30) + 1, 30) : entier;   // les clips sont échantillonnés à 30 images/s
    cacheClips.set(k, clip); return clip;
  }
  function creerAction(cle, clip) {
    const def = specDeEtat(cle) || {}, a = perso.mixer.clipAction(clip);
    a.setLoop(def.boucle === false ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = def.boucle === false; return a;
  }
  function ajouterClip(cle, clip) { perso.base[cle] = clip; perso.clips[cle] = clip; perso.corr[cle] = []; perso.actions[cle] = creerAction(cle, clip); }
  const lecture = e => cadence(e, perso.hauteur);
  function jouer(e, direct) {
    const def = TABLE[e], cle = def.cle, suiv = perso.actions[cle]; if (!suiv) return;
    finis.delete(suiv); suiv.reset().setEffectiveWeight(1).setEffectiveTimeScale(lecture(e)).play();
    if (perso.actuelle && perso.actuelle !== suiv) { if (direct) perso.actuelle.stop(); else { suiv.fadeIn(def.fondu); perso.actuelle.fadeOut(def.fondu); } }
    perso.actuelle = suiv; perso.cleJouee = cle;
  }
  function remplacerClip(cle) {   // la pause remplace le clip par sa version corrigée, au même instant
    const clip = perso.clips[cle], old = perso.actions[cle]; if (!clip) return;
    const etait = old && perso.actuelle === old, t = old ? old.time : 0;
    if (old) { old.stop(); perso.mixer.uncacheAction(old.getClip(), perso.modele); }
    const a = creerAction(cle, clip); perso.actions[cle] = a;
    if (etait) { a.reset().setEffectiveWeight(1).setEffectiveTimeScale(lecture(machine.etat)).play(); a.time = t; perso.actuelle = a; }
  }

  async function chargerPerso(article, chemin) {
    const j = ++etat.jeton; chargement = true; q('#j-menu').style.display = 'none'; dire(T('jeu.chargementDe', { x: article }));
    const g = await ctx.charger(chemin); if (j !== etat.jeton || etat.arrete) return;
    const modele = g.scene; let peau = null;
    modele.traverse(x => { if (x.isSkinnedMesh && !peau) peau = x; if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; x.frustumCulled = false; } });
    if (!peau) throw new Error(T('jeu.sansSquelette')); peau.skeleton.pose(); modele.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(modele), hMod = Math.max(0.1, bb.max.y - bb.min.y), hauteur = HAUTEURS[article] || 1.8;
    const prets = {};
    for (const cle of ESSENTIELS) { dire(T('jeu.mouvement', { m: CLIPS[cle].nom, x: article })); const c = await clipPour(article, cle, modele, j); if (!c) return; prets[cle] = c; await new Promise(r => setTimeout(r, 0)); }
    if (perso.modele) { perso.racine.remove(perso.modele); if (perso.mixer) perso.mixer.stopAllAction(); }
    modele.scale.setScalar(hauteur / hMod); modele.position.y = -bb.min.y * (hauteur / hMod);
    perso.racine.add(modele); Object.assign(perso, { modele, peau, hauteur, article, chemin, mixer: new THREE.AnimationMixer(modele), actions: {}, clips: {}, base: {}, corr: {}, actuelle: null });
    perso.gesteNom = null; perso.mixer.addEventListener('finished', e => finis.add(e.action));
    for (const [cle, c] of Object.entries(prets)) ajouterClip(cle, c);
    machine.etat = ETAT.REPOS; machine.depuis = t; jouer(machine.etat, true);
    chargement = false; dire(''); majEtat(); if (mode === MODE.JEU && !verrouille()) q('#j-menu').style.display = 'flex';
    try { localStorage.setItem('pm.heros', chemin); } catch (e) { /* */ }
    // le reste des mouvements arrive en arrière-plan : le jeu est déjà jouable
    const reste = Object.keys(CLIPS).filter(c => !ESSENTIELS.includes(c) && !CLIPS[c].dynamique); let n = 0;
    for (const cle of reste) {
      q('#j-charge').textContent = 'Mouvements ' + n + '/' + reste.length + '…';
      try { const c = await clipPour(article, cle, modele, j); if (!c) return; if (perso.article === article && j === etat.jeton) ajouterClip(cle, c); } catch (e) { /* ce corps n'a pas ce clip : on garde le repli */ }
      n++; await new Promise(r => setTimeout(r, 0));
    }
    q('#j-charge').textContent = '';
  }
  const majEtat = () => { const e = q('#j-etat'); if (e) e.textContent = (perso.article || '') + ' · ' + T('jeu.etat.' + machine.etat, null, TABLE[machine.etat].nom); };

  // ---------- Souris verrouillée, menus ----------
  const verrouille = () => document.pointerLockElement === rendu.domElement;
  const prendre = () => { const p = rendu.domElement.requestPointerLock && rendu.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => {}); };
  const ecouteurs = []; const sur = (c, ty, f, o) => { c.addEventListener(ty, f, o); ecouteurs.push([c, ty, f, o]); };
  sur(document, 'pointerlockchange', () => { if (verrouille()) q('#j-menu').style.display = 'none'; else if (mode === MODE.JEU && !chargement) { en.effacer(); q('#j-menu').style.display = 'flex'; } });
  sur(q('#j-menu'), 'click', () => { q('#j-menu').style.display = 'none'; prendre(); });
  sur(document, 'mousemove', e => { if (!verrouille() || mode !== MODE.JEU) return; vue.yaw -= e.movementX * 0.0025; vue.pitch = Math.max(-0.2, Math.min(1.2, vue.pitch + e.movementY * 0.002)); });
  sur(rendu.domElement, 'wheel', e => { if (mode === MODE.PAUSE) return; e.preventDefault(); vue.dist = Math.max(1.8, Math.min(14, vue.dist * (1 + Math.sign(e.deltaY) * 0.1))); }, { passive: false });
  const saisie = () => document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
  const en = creerEntrees(ctx.input, window, () => !saisie());

  // ---------- Choix du personnage (H) ----------
  const heros = q('#j-heros'); let ongletHeros = 'modeles';
  const dossierDe = ch => ch.split('/Essais/')[0];
  function dessinerHeros() {
    const modeles = (ctx.modeles || []).filter(m => m.ue5 !== false && m.groupe !== 'Animaux');
    const carte = m => '<div data-ch="' + m.chemin + '" style="width:150px;cursor:pointer;text-align:center;border:2px solid ' + (m.chemin === perso.chemin ? '#e8a64a' : '#343a44') + ';border-radius:12px;padding:8px;background:#15171b"><img src="' + ctx.urlFichier(dossierDe(m.chemin) + '/folder.jpg') + '" style="width:130px;height:130px;object-fit:cover;border-radius:8px;background:#0e1013" onerror="this.style.visibility=\'hidden\'"><div style="margin-top:6px">' + (m.nom || m.article).replace('Homme ', 'Homme ').replace(/-/g, ' ') + '</div></div>';
    const onglet = (id, t) => '<button data-onglet="' + id + '" style="background:' + (ongletHeros === id ? '#7a5320' : '#262a31') + ';border:1px solid #343a44;border-radius:8px;padding:8px 16px;color:#ece9e2;font:inherit;cursor:pointer;margin-right:8px">' + t + '</button>';
    heros.innerHTML = '<div style="font-size:22px;margin-bottom:14px">' + T('jeu.choisirPerso') + ' <span style="opacity:.6;font-size:13px">' + T('jeu.pourFermer', { k: touche('Heroes') }) + '</span></div><div style="margin-bottom:16px">' + onglet('modeles', T('jeu.modeles')) + onglet('personnages', T('jeu.personnages')) + '</div>'
      + (ongletHeros === 'modeles' ? '<div style="display:flex;flex-wrap:wrap;gap:14px">' + modeles.map(carte).join('') + '</div>'
        : '<div style="opacity:.75;max-width:520px">' + T('jeu.aucunPerso') + '</div>');
  }
  sur(heros, 'click', e => {
    const o = e.target.closest('[data-onglet]'); if (o) { ongletHeros = o.dataset.onglet; dessinerHeros(); return; }
    const c = e.target.closest('[data-ch]'); if (!c) return; const m = ctx.modeles.find(x => x.chemin === c.dataset.ch); if (!m) return;
    fermerHeros(); prendre(); if (ctx.surModele) ctx.surModele(m); chargerPerso(m.article, m.chemin).catch(err => { dire(''); toast('⚠ ' + err.message); });
  });
  function ouvrirHeros() { if (mode !== MODE.JEU) return; mode = MODE.HEROS; en.effacer(); if (document.exitPointerLock) document.exitPointerLock(); dessinerHeros(); heros.style.display = 'block'; q('#j-menu').style.display = 'none'; }
  function fermerHeros() { heros.style.display = 'none'; mode = MODE.JEU; }

  // ---------- Gestes (G) : jouer n'importe quelle animation du corps, pour la valider en jeu ----------
  const gestes = document.createElement('div'); gestes.id = 'j-gestes'; gestes.style.cssText = 'position:absolute;inset:0;display:none;pointer-events:auto;background:#05060ae6;overflow:auto;padding:28px 40px'; hud.appendChild(gestes);
  const joli = n => n.replace(/_/g, ' ');
  function dessinerGestes() {
    const noms = ((ctx.gestes && ctx.gestes(perso.article)) || []).slice().sort();
    gestes.innerHTML = '<div style="font-size:22px;margin-bottom:6px">' + T('jeu.gestes') + ' <span style="opacity:.6;font-size:13px">' + T('jeu.pourFermer', { k: touche('Gestures') }) + '</span></div><div style="opacity:.7;margin-bottom:16px">' + (perso.article || '').replace(/-/g, ' ') + ' · ' + T('jeu.gestesAide', { n: noms.length }) + '</div>'
      + '<div style="display:flex;flex-wrap:wrap;gap:8px">' + noms.map(n => '<button data-geste="' + n + '" style="background:#262a31;border:1px solid #343a44;border-radius:8px;padding:8px 14px;color:#ece9e2;font:inherit;cursor:pointer">' + joli(n) + '</button>').join('') + '</div>';
  }
  sur(gestes, 'click', e => { const b = e.target.closest('[data-geste]'); if (b) demanderGeste(b.dataset.geste); });
  function ouvrirGestes() { if (mode !== MODE.JEU || chargement) return; mode = MODE.GESTES; en.effacer(); if (document.exitPointerLock) document.exitPointerLock(); dessinerGestes(); gestes.style.display = 'block'; q('#j-menu').style.display = 'none'; }
  function fermerGestes() { gestes.style.display = 'none'; mode = MODE.JEU; }
  async function demanderGeste(nom) {
    fermerGestes(); prendre();
    try {
      const brut = await clipComplet(perso.article, nom, perso.modele, etat.jeton); if (!brut) return;
      perso.gesteNom = nom; perso.base.geste = brut; perso.clips.geste = brut; perso.corr.geste = [];
      const old = perso.actions.geste; if (old) { old.stop(); perso.mixer.uncacheAction(old.getClip(), perso.modele); }
      perso.actions.geste = creerAction('geste', brut); gesteEnAttente = true;
    } catch (err) { toast('⚠ ' + nom + ' : ' + err.message); }
  }

  // ---------- Pause : le mode correction ----------
  const pause = creerPause({
    THREE, hud, rendu, cam, scene, perso, vue, GLTFExporter: ctx.GLTFExporter, api: ctx.api, toast,
    cleActuelle: () => perso.cleJouee, etatCourant: () => machine.etat, remplacerClip,
    specDe: cle => cle === 'geste' ? { source: 'tripo', nom: perso.gesteNom || '?' } : CLIPS[cle],
    demanderReprise: () => reprendre(),
  });
  function mettreEnPause() { if (mode !== MODE.JEU || chargement) return; if (!pause.ouvrir()) return toast(T('jeu.rienCorriger')); mode = MODE.PAUSE; perso.mixer.timeScale = 0; en.effacer(); if (document.exitPointerLock) document.exitPointerLock(); q('#j-menu').style.display = 'none'; }
  function reprendre() { if (mode !== MODE.PAUSE) return; pause.fermer(); mode = MODE.JEU; perso.mixer.timeScale = 1; prendre(); }

  // ---------- Interactions (E) ----------
  const portee = o => o.rayon * perso.hauteur / 1.8;
  function interactifProche() {
    let best = null, bd = Infinity; const p = perso.racine.position;
    for (const o of salle.interactifs || []) { const d = Math.hypot(p.x - o.x, p.z - o.z); if (d < portee(o) && d < bd) { bd = d; best = o; } }
    return best;
  }

  // ---------- Boucle ----------
  const horloge = new THREE.Clock(); let t = 0; const dir = new THREE.Vector3(), cible = new THREE.Vector3();
  function surTransition(de, vers) {
    if (vers === ETAT.SAUT) { vy = SAUT_PHYS.vitesse; enAir = true; atterri = false; }   // décollage
    if (de === ETAT.SAUT) { enAir = false; atterri = false; vy = 0; }
    if (vers === ETAT.GESTE) { gesteEnAttente = false; majEtat(); }
    if (vers === ETAT.ASSIS) siege = interactifProche();
    if (de === ETAT.ASSIS) { siege = null; const p = perso.racine.position, k = 0.6 * perso.hauteur / 1.8; p.x += Math.sin(yaw) * k; p.z += Math.cos(yaw) * k; }   // on se lève en avançant d'un pas
  }
  function boucle() {
    if (etat.arrete) return; requestAnimationFrame(boucle);
    const dt = Math.min(0.05, horloge.getDelta()); const enJeu = mode === MODE.JEU && !chargement;
    if (en.presse('Pause')) { if (mode === MODE.PAUSE) reprendre(); else mettreEnPause(); }
    if (en.presse('Heroes')) { if (mode === MODE.HEROS) { fermerHeros(); prendre(); } else ouvrirHeros(); }
    if (en.presse('Gestures')) { if (mode === MODE.GESTES) { fermerGestes(); prendre(); } else ouvrirGestes(); }
    if (mode !== MODE.PAUSE) t += dt;
    const p = perso.racine.position;
    if (enJeu && perso.modele) {
      const av = (en.tenu('MoveForward') ? 1 : 0) - (en.tenu('MoveBack') ? 1 : 0), dr = (en.tenu('MoveRight') ? 1 : 0) - (en.tenu('MoveLeft') ? 1 : 0);
      const fx = -Math.sin(vue.yaw), fz = -Math.cos(vue.yaw), rx = -fz, rz = fx;
      dir.set(fx * av + rx * dr, 0, fz * av + rz * dr); const veut = dir.lengthSq() > 0;
      const proche = interactifProche(), libres = [ETAT.REPOS, ETAT.MARCHE, ETAT.COURSE];
      const de = machine.etat;
      const change = machine.pas({ avance: veut, course: en.tenu('Run'), saut: en.presse('Jump'), interagir: en.presse('Interact'), geste: gesteEnAttente, fini: !!perso.actuelle && finis.has(perso.actuelle), atterri, assisPossible: !!proche && libres.includes(machine.etat) }, t);
      if (change) { surTransition(de, machine.etat); jouer(machine.etat); majEtat(); }
      const st = machine.etat, def = TABLE[st], echelle = perso.hauteur / 1.8;
      const assis = st === ETAT.ASSIS, enSaut = st === ETAT.SAUT_DEBUT || st === ETAT.SAUT || st === ETAT.SAUT_FIN;
      if (assis && siege) {
        const k = Math.min(1, dt * 8); p.x += (siege.x - p.x) * k; p.z += (siege.z - p.z) * k; let d = siege.yaw - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * k;
      } else if (veut && def.vitesse > 0) {   // marcher, courir, ou se déplacer en l'air (vitesse du saut)
        dir.normalize(); const but = Math.atan2(dir.x, dir.z); let d = but - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * Math.min(1, dt * (enSaut ? 8 : 12));
        p.x += dir.x * def.vitesse * echelle * dt; p.z += dir.z * def.vitesse * echelle * dt;
      }
      const L = salle.limites; p.x = Math.max(L.x0, Math.min(L.x1, p.x)); p.z = Math.max(L.z0, Math.min(L.z1, p.z));
      if (!assis) { const rp = 0.3 * echelle; for (const c of salle.colliders) { const dx = p.x - c.x, dz = p.z - c.z, dd = Math.hypot(dx, dz), m = c.r + rp; if (dd < m && dd > 1e-4) { p.x = c.x + dx / dd * m; p.z = c.z + dz / dd * m; } } }
      const sol = salle.hauteurSol(p.x, p.z);
      if (st === ETAT.SAUT && enAir) {   // trajectoire du saut : montée, sommet, descente ; on atterrit quand les pieds touchent le sol (ou une marche plus haute)
        vy -= SAUT_PHYS.gravite * dt; p.y += vy * dt;
        if (vy < 0 && p.y <= sol) { p.y = sol; enAir = false; atterri = true; }
      } else p.y += (sol + (assis ? DECALAGE_ASSIS * echelle : 0) - p.y) * Math.min(1, dt * (assis ? 6 : 14));
      const inv = q('#j-invite'); if (assis) { inv.style.display = 'block'; inv.textContent = touche('Interact') + ' — Se lever'; } else if (proche && libres.includes(st)) { inv.style.display = 'block'; inv.textContent = touche('Interact') + ' — ' + proche.verbe; } else inv.style.display = 'none';
    }
    perso.racine.rotation.y = yaw;
    if (perso.mixer) perso.mixer.update(dt);
    salle.miseAJour(dt, t); pause.miseAJour(); en.finImage();
    if (vue.libre) { cam.position.copy(vue.libre.pos); cam.lookAt(vue.libre.cible); }
    else {
      const dist = vue.dist * (0.6 + perso.hauteur / 1.8 * 0.4), cp = Math.cos(vue.pitch);
      cible.set(p.x, p.y + perso.hauteur * 0.62, p.z);
      cam.position.set(cible.x + Math.sin(vue.yaw) * cp * dist, cible.y + Math.sin(vue.pitch) * dist, cible.z + Math.cos(vue.yaw) * cp * dist);
      cam.position.x = Math.max(-21.3, Math.min(21.3, cam.position.x)); cam.position.z = Math.max(-16.4, Math.min(16.4, cam.position.z)); cam.position.y = Math.max(0.35, Math.min(10.3, cam.position.y));
      cam.lookAt(cible);
    }
    rendu.render(scene, cam);
  }
  boucle();

  const api = {
    perso, machine, vue, scene, cam, rendu, salle, entrees: en, pause, canvas: rendu.domElement, get mode() { return mode; },
    changerModele: (article, chemin) => chargerPerso(article, chemin),
    regarder: (pos, cib) => { vue.libre = pos ? { pos: new THREE.Vector3(...pos), cible: new THREE.Vector3(...cib) } : null; },
    placer: (x, z, ang) => { perso.racine.position.set(x, salle.hauteurSol(x, z), z); if (ang != null) yaw = ang; },
    ouvrirHeros, mettreEnPause, reprendre,
    arreter() {
      if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
      etat.arrete = true; etat.jeton++; ro.disconnect(); en.detruire(); pause.detruire(); ecouteurs.forEach(([c, ty, f, o]) => c.removeEventListener(ty, f, o));
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); rendu.dispose(); conteneur.innerHTML = '';
    },
  };
  await chargerPerso(ctx.modele.article, ctx.modele.chemin);
  return api;
}

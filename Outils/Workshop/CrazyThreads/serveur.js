// Crazy Threads (prototype autonome, palier 1) : photo -> pièces taguées -> garde-robe -> tenues.
'use strict';
// Messages affichés par la page (erreurs) : langue de l'interface (noyau/langue, clés crazythreads.srv.*).
const LT = (k, v) => require('../noyau/langue/serveur.js').t('crazythreads.srv.' + k, v);
const fs = require('fs');
const path = require('path');
const N = require('../noyau/noyau.js');

const SLOTS = ['haut', 'bas', 'robe', 'manteau', 'souliers', 'chapeau', 'accessoire', 'sous-vetement-de-base'];
const GENRES = ['homme', 'femme', 'unisexe'];
const STATUTS = ['a-valider', 'retenu', 'a-corriger', 'elimine'];
const STATS = ['chaleur', 'style', 'durabilite', 'confort'];

const arr = v => (Array.isArray(v) ? v : String(v || '').split(',')).map(s => String(s).trim()).filter(Boolean);
function stats(o) {
  const r = {};
  for (const k of STATS) { const n = Number(o && o[k]); r[k] = isNaN(n) ? 0 : Math.max(0, Math.min(10, Math.round(n * 10) / 10)); }
  return r;
}
function zone(z) {
  if (!z) return null;
  const v = ['x', 'y', 'w', 'h'].map(k => Number(z[k]));
  if (v.some(isNaN)) return null;
  const c = x => Math.max(0, Math.min(100, Math.round(x * 100) / 100));
  const r = { x: c(v[0]), y: c(v[1]), w: c(v[2]), h: c(v[3]) };
  return r.w < 1 || r.h < 1 ? null : r;
}
// Silhouette de la personne dans la photo (segmenter.py) : place la pièce sur le mannequin 3D comme elle était portée
function silhouette(s) {
  const z = zone(s); if (!z) return null;
  const r = Number(s.ratio); return Object.assign(z, { ratio: r > 0 && r < 20 ? Math.round(r * 1e4) / 1e4 : 1, entier: s.entier === true });
}
function trouverDossier(id) {
  const a = N.listerArticles().find(x => x.id === id);
  return a ? a.chemin : null;
}
function premierGlb(dir) {
  for (const sous of ['Modeles', 'Essais', '']) {
    try {
      const f = fs.readdirSync(path.join(dir, sous)).find(n => /\.glb$/i.test(n));
      if (f) return path.join(dir, sous, f);
    } catch (e) { /* suivant */ }
  }
  return null;
}
function vue(a) {
  const o = Object.assign({}, a);
  o.photo_chemin = a.photo_source ? path.join(a.chemin, a.photo_source) : null;
  o.modele_chemin = a.modele ? path.join(a.chemin, a.modele) : null;
  o.decoupe_chemin = a.decoupe ? path.join(a.chemin, a.decoupe) : null;
  return o;
}
// Agrégation d'une tenue : stats = moyennes (les 4 standard comptent 0 si absentes), contextes = union (compat) et communs (tous d'accord),
// contextes interdits = union, conflits = contexte permis par une pièce mais interdit par une autre
function agreger(pcs) {
  const uni = l => [...new Set(l)];
  const bas = a => String(a).toLowerCase();
  const st = {}, cles = uni([].concat(STATS, ...pcs.map(x => Object.keys(x.stats || {}))));
  for (const k of cles) {
    const vals = pcs.map(x => (x.stats || {})[k]).filter(v => typeof v === 'number');
    const base = STATS.includes(k) ? pcs.map(x => Number((x.stats || {})[k]) || 0) : vals;
    if (base.length) st[k] = Math.round(base.reduce((a, b) => a + b, 0) / base.length * 10) / 10;
  }
  const ctx = uni([].concat(...pcs.map(x => x.contextes || [])));
  const inter = uni([].concat(...pcs.map(x => x.contextes_interdits || [])));
  const communs = ctx.filter(c => pcs.every(x => (x.contextes || []).map(bas).includes(bas(c))));
  const conflits = ctx.filter(c => inter.map(bas).includes(bas(c)));
  return { stats: st, contextes: ctx, contextes_communs: communs, contextes_interdits: inter, conflits };
}
// Découpage par modèle local (segmenter.py, SegFormer B2 Clothes) : un ouvrier Python garde le modèle en mémoire GPU,
// démarré à la première demande, arrêté après 5 min sans demande (libère la VRAM et la RAM pour Unreal) et à la fermeture.
const SEG = {
  py: process.env.CT_PYTHON || path.join(N.ENGINE, 'Outils', 'ComfyUI', 'ComfyUI', '.venv', 'Scripts', 'python.exe'),
  modele: process.env.CT_MODELE || path.join(N.ENGINE, 'Outils', 'ComfyUI', 'models_dl', 'segmentation', 'segformer_b2_clothes'),
  proc: null, attente: new Map(), tampon: '', minuterie: null, n: 0,
};
const segDispo = () => fs.existsSync(SEG.py) && fs.existsSync(path.join(SEG.modele, 'model.safetensors'));
function segArreter() { if (SEG.proc) { try { SEG.proc.kill(); } catch (e) { /* déjà mort */ } SEG.proc = null; } }
function segOuvrier() {
  if (SEG.proc) return SEG.proc;
  const p = require('child_process').spawn(SEG.py, ['-I', path.join(__dirname, 'segmenter.py')],
    { env: Object.assign({}, process.env, { CT_MODELE: SEG.modele, PYTHONIOENCODING: 'utf-8' }), windowsHide: true });
  SEG.proc = p; SEG.tampon = '';
  p.stdout.on('data', d => {
    SEG.tampon += d; let i;
    while ((i = SEG.tampon.indexOf('\n')) >= 0) {
      const l = SEG.tampon.slice(0, i); SEG.tampon = SEG.tampon.slice(i + 1);
      let r; try { r = JSON.parse(l); } catch (e) { continue; }
      const f = SEG.attente.get(r.id); if (f) { SEG.attente.delete(r.id); f(r); }
    }
  });
  p.stderr.on('data', () => { /* journaux de chargement de torch : ignorés */ });
  p.on('exit', () => { if (SEG.proc === p) SEG.proc = null; for (const f of SEG.attente.values()) f({ ok: false, erreur: 'ouvrier arrete' }); SEG.attente.clear(); });
  return p;
}
function segmenter(base64) {
  return new Promise(resolve => {
    clearTimeout(SEG.minuterie);
    const id = ++SEG.n, p = segOuvrier();
    const garde = setTimeout(() => { if (SEG.attente.delete(id)) resolve({ ok: false, erreur: 'delai depasse' }); }, 180000);
    SEG.attente.set(id, r => { clearTimeout(garde); SEG.minuterie = setTimeout(segArreter, 5 * 60000); resolve(r); });
    p.stdin.write(JSON.stringify({ id, base64 }) + '\n');
  });
}
process.on('exit', segArreter);

const ok = (res, o) => (N.envoyer(res, 200, o), true);
const mal = (res, m, c) => (N.envoyer(res, c || 400, { erreur: m }), true);

function api(req, res, u, c) {
  const p = u.pathname;
  if (req.method === 'GET') {
    if (p === '/api/constantes') return ok(res, { slots: SLOTS, genres: GENRES, statuts: STATUTS, stats: STATS });
    if (p === '/api/vetements') {
      const q = u.searchParams, g = k => (q.get(k) || '').toLowerCase();
      const txt = g('q');
      let l = N.listerArticles({ rayon: 'Vetements', type: 'vetement' }); // le rayon du Catalogue : Garde-robe/Vetements (catalogue.js typeOk)
      if (g('slot')) l = l.filter(a => (a.slot || '').toLowerCase() === g('slot'));
      if (g('genre')) l = l.filter(a => a.genre === g('genre') || a.genre === 'unisexe');
      if (g('contexte')) l = l.filter(a => (a.contextes || []).map(s => s.toLowerCase()).includes(g('contexte')));
      if (g('tag')) l = l.filter(a => (a.tags || []).map(s => s.toLowerCase()).includes(g('tag')));
      if (g('statut')) l = l.filter(a => a.statut === g('statut'));
      if (txt) l = l.filter(a => JSON.stringify([a.nom, a.matiere, a.couleurs, a.tags, a.note]).toLowerCase().includes(txt));
      return ok(res, { vetements: l.map(vue) });
    }
    if (p === '/api/segmentation/etat') // modèle local présent ? sinon la page découpe par couleurs (navigateur)
      return ok(res, { methode: segDispo() ? 'modele' : 'navigateur', charge: !!SEG.proc });
    if (p === '/api/tenues') return ok(res, { tenues: N.listerArticles({ rayon: 'Tenues', type: 'tenue' }) });
    if (p === '/api/personnages') { // mannequins de la cabine (Steve, 29 nov.) : les corps de base du Catalogue (Humains, Races : chauves, pose A,
      // en sous-vêtements, rig UE5), Homme base en tête (défaut). Robots et animaux exclus.
      const VIS = require('../noyau/visionneuse/visionneuse.js');
      return ok(res, { personnages: VIS.modeles().filter(m => m.ue5 && ['Humains', 'Races'].includes(m.groupe)).map(m => ({ id: m.article, nom: m.nom, groupe: m.groupe, chemin: m.chemin, glb: path.join(N.ENGINE, ...m.chemin.split('/')) })) });
    }
    if (p === '/api/cabine.js') return (N.servirFichier(req, res, path.join(__dirname, 'cabine.js'), 'text/javascript; charset=utf-8'), true);
    return false;
  }
  // POST
  if (p === '/api/segmenter') { // { base64 } -> pièces proposées avec découpe PNG ; rien n'est enregistré
    if (!c.base64) return mal(res, 'photo manquante');
    if (!segDispo()) return ok(res, { ok: false, indisponible: true, erreur: 'modele local absent' });
    segmenter(String(c.base64)).then(r => { if (!res.writableEnded) ok(res, r); });
    return true;
  }
  if (p === '/api/couture') {
    const ph = c.photo || {}; const pieces = Array.isArray(c.pieces) ? c.pieces : [];
    if (!ph.base64 || !ph.nom) return mal(res, 'photo manquante');
    if (!pieces.length) return mal(res, LT('aucunePiece'));
    const ext = path.extname(String(ph.nom)).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) return mal(res, 'format de photo non pris en charge : ' + ext);
    for (const [i, x] of pieces.entries()) {
      if (!String(x.nom || '').trim()) return mal(res, LT('nomManquant', { n: i + 1 }));
      if (!SLOTS.includes(x.slot)) return mal(res, LT('slotInvalide', { n: i + 1 }));
      if (x.genre && !GENRES.includes(x.genre)) return mal(res, LT('genreInvalide', { n: i + 1 }));
    }
    const crees = [];
    pieces.forEach((x, i) => {
      const fiche = {
        id: 'VE' + Date.now().toString(36).toUpperCase() + i + Math.random().toString(36).slice(2, 5).toUpperCase(),
        type: 'vetement', slot: x.slot, genre: x.genre || 'unisexe', matiere: String(x.matiere || '').trim(),
        couleurs: arr(x.couleurs), tags: arr(x.tags), contextes: arr(x.contextes), contextes_interdits: arr(x.contextes_interdits), stats: stats(x.stats),
        photo_source: null, zone: zone(x.zone), silhouette: silhouette(x.silhouette), origine: 'Crazy Threads (photo : ' + path.basename(ph.nom) + ')', note: String(x.note || ''),
      };
      const r = N.creerArticle({ rayon: 'Vetements', nom: String(x.nom).trim(), id: fiche.id, fiche });
      const f = N.ecrireFichierArticle(r.chemin, 'Essais', 'photo' + ext, ph.base64);
      const dc = x.decoupe ? N.ecrireFichierArticle(r.chemin, 'Essais', 'decoupe.png', String(x.decoupe).split(',').pop()) : null; // détourée par le modèle
      N.majFiche(r.chemin, o => { o.photo_source = 'Essais/' + path.basename(f); if (dc) o.decoupe = 'Essais/' + path.basename(dc); });
      N.journal('crazythreads', 'piece', fiche.id + ' ' + x.nom);
      crees.push({ id: fiche.id, nom: x.nom, chemin: r.chemin });
    });
    return ok(res, { ok: true, crees });
  }
  if (p === '/api/maj') {
    const d = trouverDossier(c.id); if (!d) return mal(res, LT('articleIntrouvable'), 404);
    const f = N.majFicheAnnulable('CrazyThreads', 'modifier la pièce', d, o => {
      if (c.tags !== undefined) o.tags = arr(c.tags);
      if (c.contextes !== undefined) o.contextes = arr(c.contextes);
      if (c.contextes_interdits !== undefined) o.contextes_interdits = arr(c.contextes_interdits);
      if (c.couleurs !== undefined) o.couleurs = arr(c.couleurs);
      if (c.stats) o.stats = stats(c.stats);
      if (c.slot && SLOTS.includes(c.slot)) o.slot = c.slot;
      if (c.genre && GENRES.includes(c.genre)) o.genre = c.genre;
      if (c.matiere !== undefined) o.matiere = String(c.matiere);
      if (c.statut && STATUTS.includes(c.statut)) o.statut = c.statut;
      if (c.statut === 'a-corriger') {
        const n = String(c.note || '').trim();
        o.corrections = (o.corrections || []).concat([{ date: new Date().toISOString().slice(0, 10), note: n || '(sans note)' }]);
      } else if (c.note !== undefined) o.note = String(c.note);
      (o.historique = o.historique || []).push({ date: new Date().toISOString().slice(0, 10), action: 'maj' });
    });
    N.journal('crazythreads', 'maj', c.id);
    return ok(res, { ok: true, fiche: f });
  }
  if (p === '/api/renommer') { // renomme la fiche (le dossier ne bouge pas) ; annulable
    const d = trouverDossier(c.id); if (!d) return mal(res, LT('articleIntrouvable'), 404);
    const nom = String(c.nom || '').trim().slice(0, 80); if (!nom) return mal(res, 'nom manquant');
    N.majFicheAnnulable('CrazyThreads', 'renommer', d, o => { o.nom = nom; (o.historique = o.historique || []).push({ date: new Date().toISOString().slice(0, 10), action: 'renommer' }); });
    return ok(res, { ok: true, nom });
  }
  if (p === '/api/modele') {
    const d = trouverDossier(c.id); if (!d) return mal(res, LT('articleIntrouvable'), 404);
    if (!/\.glb$/i.test(String(c.nom || ''))) return mal(res, LT('glbRequis'));
    if (!c.base64) return mal(res, LT('vide'));
    const f = N.ecrireFichierArticle(d, 'Modeles', c.nom, c.base64);
    N.majFiche(d, o => { o.modele = 'Modeles/' + path.basename(f); });
    N.journal('crazythreads', 'modele', c.id);
    return ok(res, { ok: true, modele: f });
  }
  if (p === '/api/tenue') {
    const ids = Array.isArray(c.pieces) ? c.pieces : [];
    if (!String(c.nom || '').trim()) return mal(res, LT('nomTenue'));
    const tous = N.listerArticles({ type: 'vetement' });
    const pcs = ids.map(id => tous.find(a => a.id === id));
    if (!pcs.length || pcs.some(x => !x)) return mal(res, LT('tenueVide'));
    const slots = pcs.map(x => x.slot);
    if (new Set(slots).size !== slots.length) return mal(res, LT('unParSlot'));
    const ag = agreger(pcs);
    const id = 'TE' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
    const r = N.creerArticle({ rayon: 'Tenues', nom: String(c.nom).trim(), id, fiche: { type: 'tenue', pieces: ids, slots, contextes: ag.contextes, contextes_communs: ag.contextes_communs, contextes_interdits: ag.contextes_interdits, conflits: ag.conflits, stats: ag.stats, tags: arr(c.tags) } });
    N.journal('crazythreads', 'tenue', id);
    return ok(res, { ok: true, id, chemin: r.chemin, fiche: r.fiche });
  }
  return false;
}

// Seul : son propre serveur (port 47842). Dans le Workshop : un module (/m/crazythreads/), mêmes routes (noyau.moduleOutil).
const OPT = { id: 'crazythreads', nom: 'Crazy Threads', port: 47842, dossierOutil: __dirname, limiteCorps: 120 * 1024 * 1024, api };
if (require.main === module) N.creerServeur(OPT);
module.exports = { module: () => N.moduleOutil(OPT) };

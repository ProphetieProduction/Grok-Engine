// Perfect Motion, module du Workshop (Steve, 23-26 nov. 2026) : l'atelier qui MODIFIE une animation, sans Blender.
// Servi par le serveur du Workshop sous /m/perfectmotion/ (aucun port à lui). Le TRI se fait au Catalogue (seul écrivain des statuts).
//
// Source : Catalogue/Animations/<article>/index.json (clips[] : fichier, clip, source…), lu par noyau/clips.js. Sans index : paquet brut.
// Enregistrer (le navigateur écrit un .glb : le squelette riggé du modèle choisi + l'animation retouchée ; rien d'externe) :
//   - « sous » : une NOUVELLE animation dans Catalogue/Animations/Retouches/<Modèle>/<nom>.glb, « à valider » ; l'originale ne bouge pas.
//   - « remplacer » : la retouche prend la place ; l'originale est DÉPLACÉE dans Archives/Catalogue/Animations/… (jamais effacée) et marquée
//     « éliminé » au Catalogue avec « remplacée par … » (elle ne traîne plus parmi les bonnes). Une retouche remplacée part aussi aux Archives.
// L'article Retouches a sa fiche.json et son index.json, tenus ICI (le script du spécialiste des personnages ne les régénère pas).
// API (sous /m/perfectmotion/api/) : GET clips · POST enregistrer { source, nom, mode: 'sous'|'remplacer', modele, base64 }
'use strict';
// Messages affichés par la page (erreurs) : langue de l'interface (noyau/langue, clés perfectmotion.srv.*).
const LT = (k, v) => require('../noyau/langue/serveur.js').t('perfectmotion.srv.' + k, v);
const fs = require('fs');
const path = require('path');
const ET = require('../noyau/etats.js');
const CL = require('../noyau/clips.js');

const ENGINE = require('../noyau/chemins.js').ENGINE;
const RACINE = () => path.resolve(process.env.PERFECTMOTION_ANIMATIONS || path.join(ENGINE, 'Catalogue', 'Animations'));
const ARCHIVES = () => path.resolve(process.env.PERFECTMOTION_ARCHIVES || path.join(ENGINE, 'Archives', 'Catalogue', 'Animations'));
const RETOUCHES = 'Retouches';
const LISIBLES = new Set(['.fbx', '.glb']);
const FI = ET.FICHE;
const posix = p => p.split(path.sep).join('/');
const relEngine = abs => posix(path.relative(ENGINE, abs));
const err = (m, s) => Object.assign(new Error(m), { statut: s || 400 });
const slug = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);

function lireJson(f) { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); }
function ecrireJson(f, o) { const t = JSON.stringify(o, null, 2) + '\n'; fs.writeFileSync(f + '.tmp', t, 'utf8'); fs.renameSync(f + '.tmp', f); }
function fichiersDe(dir, prof) {
  const l = [];
  if (prof > 5) return l;
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return l; }
  for (const e of ents) {
    if (e.name.startsWith('.') || e.name === 'Essais') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) l.push(...fichiersDe(p, prof + 1));
    else if (LISIBLES.has(path.extname(e.name).toLowerCase())) l.push(p);
  }
  return l;
}

// Tous les clips : [{ id, article, source, nom, chemin (relatif à Grok_Engine), images, statut }]
function clips() {
  const R = RACINE(), res = [], articles = [];
  let dirs = []; try { dirs = fs.readdirSync(R, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('.')); } catch (e) { return { clips: [], articles: [], erreur: LT('dossierIntrouvable', { x: relEngine(R) }) }; }
  for (const d of dirs) {
    const dir = path.join(R, d.name), ff = path.join(dir, 'fiche.json');
    if (!fs.existsSync(ff)) { articles.push({ article: d.name, nom: d.name, n: 0, brut: true, sansFiche: true, fichiers: fichiersDe(dir, 0).length }); continue; }
    let fiche = {}; try { fiche = lireJson(ff); } catch (e) { fiche = {}; }
    const liste = CL.clipsDe(dir);
    if (!liste) { articles.push({ article: d.name, nom: fiche.nom || d.name, licence: fiche.licence || '', n: 0, brut: true, fichiers: fichiersDe(dir, 0).length }); continue; }
    const verdicts = CL.statutsClips(dir);
    articles.push({ article: d.name, nom: fiche.nom || d.name, licence: fiche.licence || '', n: liste.length });
    for (const c of liste) {
      const v = verdicts[c.fichier] || {};
      res.push({ id: d.name + '/' + c.fichier, article: d.name, source: c.source || d.name, nom: c.nom, chemin: relEngine(path.join(dir, c.fichier)),
        images: c.images, statut: FI.connu(v.statut) ? v.statut : FI.A_VALIDER, remplace_par: v.remplace_par || '' });
    }
  }
  return { clips: res, articles };
}

function trouver(id) {
  id = posix(String(id || '')); const i = id.indexOf('/');
  if (i <= 0 || id.split('/').includes('..')) throw err('clip invalide');
  const article = id.slice(0, i), fichier = id.slice(i + 1), dir = path.join(RACINE(), article), abs = path.join(dir, fichier);
  if (!path.resolve(abs).startsWith(path.resolve(dir) + path.sep) || !fs.existsSync(abs)) throw err(LT('clipIntrouvable', { x: id }), 404);
  return { article, fichier, dir, abs };
}

// L'article des retouches : créé au besoin (fiche + index), tenu par Perfect Motion.
function articleRetouches() {
  const dir = path.join(RACINE(), RETOUCHES);
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(path.join(dir, 'fiche.json'))) ecrireJson(path.join(dir, 'fiche.json'), { nom: 'Animations retouchées (Perfect Motion)', type: 'Animations',
    description: 'Animations modifiées dans Perfect Motion : un .glb par animation (squelette riggé du modèle + animation). index.json tenu par Perfect Motion.', origine: 'Perfect Motion (navigateur, sans Blender)', fait_pour: 'tous les jeux', versions: {}, jeux: {} });
  if (!fs.existsSync(path.join(dir, 'index.json'))) ecrireJson(path.join(dir, 'index.json'), { format: '1 GLB par animation (squelette riggé UE5 du modèle + animation)', outil: 'Perfect Motion', clips: [] });
  return dir;
}
function archiver(abs) { // déplace un fichier vers Archives/Catalogue/Animations/<chemin d'origine>_<date>.ext (jamais effacé)
  const rel = path.relative(RACINE(), abs), ext = path.extname(rel), date = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const dest = path.join(ARCHIVES(), rel.slice(0, -ext.length) + '_' + date + '_remplace' + ext);
  fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.renameSync(abs, dest);
  return relEngine(dest);
}

function enregistrer(b) {
  const src = trouver(b.source), mode = b.mode === 'remplacer' ? 'remplacer' : 'sous';
  const base64 = String(b.base64 || ''); if (!base64) throw err('animation vide');
  const buf = Buffer.from(base64, 'base64');
  if (buf.length < 20 || buf.slice(0, 4).toString('latin1') !== 'glTF') throw err(LT('pasGlb'));
  // Le modèle = le dossier de son article (Catalogue/Personnages/<groupe>/<Modèle>/…), jamais le nom du fichier riggé
  const segs = String(b.modele || '').split('/').filter(Boolean), iP = segs.indexOf('Personnages');
  const modele = slug(iP >= 0 && segs[iP + 2] ? segs[iP + 2] : (segs.pop() || 'Modele').replace(/\.[^.]+$/, '')) || 'Modele';
  const nomBrut = String(b.nom || '').trim() || CL.joli(path.basename(src.fichier));
  const nom = slug(nomBrut) || 'animation';
  const dir = articleRetouches(), ix = lireJson(path.join(dir, 'index.json')), fichier = modele + '/' + nom + '.glb', abs = path.join(dir, ...fichier.split('/'));
  if (mode === 'sous' && fs.existsSync(abs)) throw err(LT('existeDeja', { x: nom, m: modele }), 409);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  let archivee = null;
  if (fs.existsSync(abs)) archivee = archiver(abs); // remplacer une retouche déjà faite : l'ancienne aux Archives
  fs.writeFileSync(abs, buf);
  ix.clips = (ix.clips || []).filter(c => c.fichier !== fichier);
  ix.clips.push({ clip: nom, source: 'Retouches', fichier, modele: String(b.modele || ''), depuis: relEngine(src.abs), quand: new Date().toISOString(), images: Number(b.images) || null, duree_s: Number(b.duree) || null });
  ecrireJson(path.join(dir, 'index.json'), ix);
  const res = { ok: true, mode, chemin: relEngine(abs), id: RETOUCHES + '/' + fichier, archivee };
  if (mode === 'remplacer' && src.article !== RETOUCHES) {
    res.originale = archiver(src.abs);
    try {
      CL.poserStatutClip(src.dir, src.fichier, FI.ELIMINE, 'steve');
      const ff = path.join(src.dir, 'fiche.json'), f = lireJson(ff); f.clips[src.fichier].remplace_par = res.chemin; f.clips[src.fichier].archive = res.originale; ecrireJson(ff, f);
    } catch (e) { /* le fichier est aux Archives : le Catalogue ne le liste plus de toute façon */ }
  }
  return res;
}

function corps(req, limite) { return new Promise((ok, ko) => { let t = ''; req.setEncoding('utf8'); req.on('data', x => { t += x; if (t.length > limite) req.destroy(); }); req.on('end', () => { try { ok(t ? JSON.parse(t) : {}); } catch (e) { ko(err('JSON invalide')); } }); req.on('error', ko); }); }
function envoyer(res, code, o) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); }

async function api(req, res, sous) {
  try {
    if (req.method === 'GET' && sous === 'jeu') return envoyer(res, 200, { ok: true, base: relEngine(path.join(__dirname, 'jeu')) + '/' }), true; // le mini-jeu, où qu'il soit
    if (req.method === 'GET' && sous === 'clips') { const r = clips(); return envoyer(res, 200, Object.assign({ ok: !r.erreur, etats: FI.codes.map(c => ({ code: c, nom: FI.nomDe(c) })) }, r)), true; }
    if (req.method === 'POST' && sous === 'enregistrer') return envoyer(res, 200, enregistrer(await corps(req, 80 * 1024 * 1024))), true;
    return false;
  } catch (e) { envoyer(res, e.statut || 500, { ok: false, erreur: e.message }); return true; }
}

module.exports = { id: 'perfectmotion', nom: 'Perfect Motion', page: path.join(__dirname, 'page.html'), api, clips, enregistrer, RETOUCHES };

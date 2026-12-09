// SoulForge, module du Workshop (Steve, 25-26 nov. 2026) : créer un PERSONNAGE à partir d'un MODÈLE du Catalogue et le rendre unique.
// Servi par le serveur du Workshop sous /m/soulforge/ (aucun port à lui). Marche sans les bots ; ce qu'on ne peut pas faire ici
// (bouche, dents, yeux détaillés, cheveux à créer…) devient une TÂCHE pour le rôle specialiste:assets, liée au personnage.
//
// Données : identité et bible = Classeur (noyau/personnages.js) ; de quoi il est fait = composition (noyau/composition.js) ;
// choix offerts = le Catalogue (noyau/catalogue.js : Voix, Vetements, Cheveux) ; modèles = noyau/visionneuse (rigRetenu, modeles).
// API (sous /m/soulforge/api/) :
//   GET  personnages               -> [{ id, nom, niveau, manque[], modele, article, photo }]
//   GET  personnage?id=            -> composition + bible (présentation, photos de référence)
//   GET  modeles                   -> les modèles riggés UE5, avec sexe (homme / femme / autre) et groupe
//   GET  choix?quoi=voix|vetements|cheveux -> les articles du Catalogue de ce rayon, avec un fichier d'aperçu
//   POST creer      { nom, modele } | { nom, depuis }       (Nouveau / Créer à partir de)
//   POST composer   { id, champs }                          (modèle, cheveux, voix, vêtements, animations, réglages)
//   POST demander   { id, quoi, note }                      (une tâche pour specialiste:assets : visage, cheveux, vêtement, voix, autre)
'use strict';
// Messages affichés par la page (erreurs) : langue de l'interface (noyau/langue, clés soulforge.srv.*).
const LT = (k, v) => require('../noyau/langue/serveur.js').t('soulforge.srv.' + k, v);
const fs = require('fs');
const path = require('path');
const CO = require('../noyau/composition.js');
const P = require('../noyau/personnages.js');
const CAT = require('../noyau/catalogue.js');
const VIS = require('../noyau/visionneuse/visionneuse.js');
const T = () => require('../noyau/taches.js');
const ROLE_DEMANDES = 'specialiste:assets'; // le rôle qui fait les passes d'un personnage (T-000760 : une tâche porte un rôle, jamais un nom de bot)

const ENGINE = CAT.ENGINE;
const rel = p => path.relative(ENGINE, p).split(path.sep).join('/');
const IMAGES = new Set(['.jpg', '.jpeg', '.png', '.webp']), SONS = new Set(['.wav', '.mp3', '.ogg', '.m4a']), MODELES3D = new Set(['.glb', '.gltf']);
const err = (m, s) => Object.assign(new Error(m), { statut: s || 400 });

function fichiers(dir, exts, max) {
  const out = [];
  const fouiller = (d, prof) => {
    if (out.length >= (max || 50)) return;
    let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (prof < 4) fouiller(p, prof + 1); }
      else if (exts.has(path.extname(e.name).toLowerCase())) out.push(rel(p));
    }
  };
  fouiller(dir, 0);
  return out;
}
const sexeDe = m => /^homme/i.test(m.article) ? 'homme' : /^femme/i.test(m.article) ? 'femme' : 'autre';

function personnages() {
  return CO.lister().map(c => {
    const photos = c.article ? fichiers(path.join(ENGINE, c.article), IMAGES, 1) : [];
    return { id: c.personnage.id, nom: c.personnage.nom, numero: c.personnage.numero, niveau: c.niveau, manque: c.criteres.filter(x => !x.fait).map(x => x.nom),
      modele: c.modele, article: c.article, photo: photos[0] || null };
  });
}
function personnage(id) {
  const c = CO.composition(id), p = P.voir(id);
  const photos = c.article ? fichiers(path.join(ENGINE, c.article), IMAGES, 40) : [];
  for (const a of p.assets || []) if (/\.(jpe?g|png|webp)$/i.test(a.chemin) && !photos.includes(a.chemin)) photos.push(a.chemin);
  const rig = c.modele ? VIS.rigRetenu(path.join(ENGINE, c.modele)) : null;
  return Object.assign({}, c, { presentation: p.presentation || '', photos, rig: rig && rig.ue5 ? rig.chemin : null });
}
function modeles() { return VIS.modeles().filter(m => m.ue5).map(m => Object.assign({}, m, { sexe: sexeDe(m), modele: m.chemin.split('/').slice(0, 4).join('/') })); }

const RAYON_CHOIX = { voix: 'Voix', vetements: 'Vetements', cheveux: 'Cheveux' };
function choix(quoi) {
  const r = RAYON_CHOIX[quoi]; if (!r) throw err('choix inconnu : ' + quoi + ' (voix, vetements, cheveux)');
  return CAT.listerArticles({ rayon: r }).map(a => {
    const sons = fichiers(a.chemin, SONS, 1), m3d = fichiers(a.chemin, MODELES3D, 1), img = fichiers(a.chemin, IMAGES, 1);
    return { chemin: rel(a.chemin), nom: a.nom || path.basename(a.chemin), statut: a.statut || '', ecoute: sons[0] || null, modele: m3d[0] || null, image: img[0] || null };
  });
}

// Une demande que l'outil ne peut pas faire lui-même : une tâche pour ROLE_DEMANDES (via Genie), liée au personnage (table cibles).
const DEMANDES = {
  visage: 'Passe visage : bouche qui s’ouvre, dents, yeux séparés (couleur réglable), sur le modèle du personnage',
  cheveux: 'Cheveux pour le personnage',
  vetement: 'Vêtement pour le personnage',
  voix: 'Voix pour le personnage',
  autre: 'Demande pour le personnage',
};
function demander(b) {
  const c = CO.composition(b.id), quoi = DEMANDES[b.quoi] ? b.quoi : 'autre', note = String(b.note || '').trim().slice(0, 1000);
  if (quoi === 'autre' && !note) throw err(LT('noteAutre'));
  const r = T().souhait({ idee: DEMANDES[quoi] + ' ' + c.personnage.nom + (note ? ' : ' + note : ''), de: 'steve', par: 'atelier', role: ROLE_DEMANDES, projet: 'grok-engine',
    details: 'Demandé dans SoulForge. Personnage : ' + c.personnage.nom + ' (' + c.personnage.id + ')' + (c.article ? '\nArticle : ' + c.article : '') + (c.modele ? '\nModèle : ' + c.modele : '') + (note ? '\nNote de Steve : ' + note : '') });
  const vivante = r.resultat === 'question' ? r.id : (r.cible || r.id);
  if (vivante && c.article) T().lierCible(vivante, c.article, 'soulforge');
  return { resultat: r.resultat, id: vivante, phrase: T().phraseSouhait(r) };
}

function corps(req) { return new Promise((ok, ko) => { let t = ''; req.setEncoding('utf8'); req.on('data', x => { t += x; if (t.length > 2e5) req.destroy(); }); req.on('end', () => { try { ok(t ? JSON.parse(t) : {}); } catch (e) { ko(err('JSON invalide')); } }); req.on('error', ko); }); }
function envoyer(res, code, o) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); }

async function api(req, res, sous, u) {
  const q = k => u ? u.searchParams.get(k) : null;
  try {
    if (req.method === 'GET' && sous === 'personnages') return envoyer(res, 200, { ok: true, personnages: personnages() }), true;
    if (req.method === 'GET' && sous === 'personnage') return envoyer(res, 200, { ok: true, personnage: personnage(q('id')) }), true;
    if (req.method === 'GET' && sous === 'modeles') return envoyer(res, 200, { ok: true, modeles: modeles() }), true;
    if (req.method === 'GET' && sous === 'choix') return envoyer(res, 200, { ok: true, choix: choix(q('quoi')) }), true;
    if (req.method === 'POST' && sous === 'creer') { const b = await corps(req); const c = CO.creer({ nom: b.nom, modele: b.modele, depuis: b.depuis, presentation: b.presentation }, 'steve'); return envoyer(res, 200, { ok: true, id: c.personnage.id }), true; }
    if (req.method === 'POST' && sous === 'composer') { const b = await corps(req); CO.composer(b.id, b.champs || {}, 'steve'); return envoyer(res, 200, { ok: true, personnage: personnage(b.id) }), true; }
    if (req.method === 'POST' && sous === 'demander') return envoyer(res, 200, Object.assign({ ok: true }, demander(await corps(req)))), true;
    return false;
  } catch (e) { envoyer(res, e.statut || 500, { ok: false, erreur: e.message }); return true; }
}

module.exports = { id: 'soulforge', nom: 'SoulForge', page: path.join(__dirname, 'page.html'), api, personnages, personnage, modeles, choix, demander };

// Le Catalogue : UNE racine et des chemins codés pour tous les outils du Workshop (Steve, 25-26 nov. 2026 : « tous les outils jouent
// dans le même catalogue »). Plus de petit catalogue par dossier de données : SoulForge, Crazy Threads, Voice Forge, le Jukebox, Perfect Motion et
// le tri lisent et écrivent ici. Règle « une seule copie » : un objet vit à UN endroit ; ce qui est remplacé va dans Archives/Catalogue.
//
//   racine()                         -> Grok_Engine/Catalogue (GROK_CATALOGUE pour un essai ; un dossier de données d'essai garde <GROK_DONNEES>/catalogue)
//   cheminRayon(rayon)               -> le dossier d'un rayon logique (RAYONS), ex. Voix -> Catalogue/Sons/Voix
//   listerArticles({ rayon, type })  -> les articles (dossiers avec fiche.json) du rayon, même imbriqués (Personnages/Humains/Grom)
//   creerArticle({ rayon, nom, sous, id, fiche, origine }) -> nouvel article, jamais d'écrasement (-2, -3…) ; sous = sous-dossier (ex. Humains)
// Un article = un dossier avec fiche.json ; on ne fouille pas sous un article (ses Essais/, Sources/… sont à lui).
'use strict';
const fs = require('fs');
const path = require('path');

const ENGINE = require('./chemins.js').ENGINE;
function racine() {
  if (process.env.GROK_CATALOGUE) return path.resolve(process.env.GROK_CATALOGUE);
  const essai = require('./chemins.js').donneesEssai(); if (essai) return path.join(path.resolve(essai), 'catalogue'); // essai : jamais le vrai Catalogue
  return path.join(ENGINE, 'Catalogue');
}
// Rayon logique (ce que les outils demandent) -> dossier dans le Catalogue. Un rayon absent de la table = un dossier du même nom.
const RAYONS = Object.freeze({
  Personnages: 'Personnages',
  Esquisses: 'Personnages',          // une esquisse EST un personnage pas encore complet : même endroit, niveau « esquisse » (classeur.db)
  Voix: 'Sons/Voix',
  Sons: 'Sons',
  Vetements: 'Garde-robe/Vetements',
  Tenues: 'Garde-robe/Tenues',
  'Sous-tenue': 'Garde-robe/Sous-tenue',
  Cheveux: 'Garde-robe/Cheveux',
  Musique: 'Musique',
  'Musique-prompts': 'Musique/Prompts',
  Animations: 'Animations',
});
const slug = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'sans-nom';
function cheminRayon(rayon) { return path.join(racine(), ...String(RAYONS[rayon] || slug(rayon)).split('/')); }
// Le type d'un article : les outils disent « voix », « vetement » ; les fiches du Catalogue disent souvent leur chemin (« Sons/Voix »,
// « Personnages/Humains »). Un type correspond s'il est absent, égal, ou si c'est le chemin de son rayon (ou un chemin qui le contient).
const sansAcc = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function typeOk(t, voulu, rayon) {
  if (!t) return true;
  const a = sansAcc(t), v = sansAcc(voulu).replace(/s$/, '');
  if (a === sansAcc(voulu) || a === v) return true;
  if (rayon && a === sansAcc(RAYONS[rayon] || rayon)) return true;
  return a.includes('/') && a.split('/').some(seg => seg.replace(/s$/, '') === v);
}
function lireJson(f) { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); }

function listerArticles(filtre) {
  filtre = filtre || {};
  const out = [], base = filtre.rayon ? cheminRayon(filtre.rayon) : racine();
  // Un rayon ne liste pas un AUTRE rayon rangé dedans (ex. Musique ne liste pas Musique/Prompts ; Personnages = Esquisses : même rayon).
  const autres = new Set(filtre.rayon ? Object.keys(RAYONS).map(cheminRayon).filter(c => c !== base && c.startsWith(base + path.sep)).map(c => c.toLowerCase()) : []);
  const fouiller = (dir, prof) => {
    if (autres.has(dir.toLowerCase())) return;
    const f = path.join(dir, 'fiche.json');
    if (fs.existsSync(f)) {
      let fiche; try { fiche = lireJson(f); } catch (e) { return; }
      if (filtre.type && !typeOk(fiche.type, filtre.type, filtre.rayon)) return;
      out.push(Object.assign({}, fiche, { chemin: dir, rayon: fiche.rayon || filtre.rayon || path.basename(path.dirname(dir)) }));
      return;
    }
    if (prof >= 4) return;
    let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) if (e.isDirectory() && !e.name.startsWith('.')) fouiller(path.join(dir, e.name), prof + 1);
  };
  fouiller(base, 0);
  return out;
}

function creerArticle(opt) {
  opt = opt || {};
  if (!String(opt.nom || '').trim()) throw Object.assign(new Error('nom requis'), { statut: 400 });
  const parent = path.join(cheminRayon(opt.rayon || 'Divers'), ...(opt.sous ? String(opt.sous).split('/').map(slug) : []));
  const base = slug(opt.nom);
  let dir = path.join(parent, base), n = 2;
  while (fs.existsSync(dir)) dir = path.join(parent, base + '-' + (n++));
  fs.mkdirSync(path.join(dir, 'Essais'), { recursive: true });
  try {
    if (!process.env.GROK_CATALOGUE && !require('./chemins.js').donneesEssai()) {
      require('../accueil/photo-arborescence.js').enregistrer([dir, path.join(dir, 'Essais')]);
    }
  } catch (e) { /* photo absente ou illisible : l'article est créé quand même */ }
  const fiche = Object.assign({
    id: opt.id || (slug(opt.rayon || 'Divers').slice(0, 2).toUpperCase() + Date.now().toString(36).toUpperCase()),
    nom: opt.nom, rayon: opt.rayon || 'Divers', statut: 'a-valider',
    origine: opt.origine || 'créé dans le Workshop',
    tags: [], contextes: [], corrections: [], historique: [{ date: new Date().toISOString().slice(0, 10), action: 'creation' }],
  }, opt.fiche || {});
  fs.writeFileSync(path.join(dir, 'fiche.json'), JSON.stringify(fiche, null, 1), 'utf8');
  return { chemin: dir, fiche };
}
// Un chemin est-il dans le Catalogue (sécurité : les outils n'écrivent que là) ?
function dedans(p) { const r = path.relative(racine(), path.resolve(String(p || ''))); return r !== '' && !r.startsWith('..') && !path.isAbsolute(r); }

module.exports = { ENGINE, RAYONS, racine, cheminRayon, listerArticles, creerArticle, dedans, slug, typeOk };

// Projets (T-000759) : un projet = un dossier + un filtre. Table projects de taches.db, semée à chaque ouverture depuis un fichier
// HORS du Workshop (clé « projets » de la config, chemins.js ; sinon <racine>/Sources/projets.json ; GROK_PROJETS le remplace, essais seulement). Le code générique ne connaît
// aucun projet par son nom : il lit cette table (nom, dossier, dépôt git, port, fichier des jalons).
//   assurer(db, enTransaction) : crée la table, applique la semence, migre les alias vers la clé canonique (taches, documents),
//                                puis pose les déclencheurs qui refusent une tâche dont le projet n'est pas dans projects.
//                                Sans changer user_version (comme passes, contacts) ; idempotent, aucune ligne perdue.
//   resoudre(db, v)           -> clé canonique (clé ou alias connu), sinon null
//   lire(db, cle)             -> { cle, nom, dossier, depot_git, ..., chemin, depot, fichier_jalons } (chemins absolus) ou null
//   tous(db), duChemin(db, chemin relatif à Grok_Engine) -> le projet dont le dossier contient ce chemin (le plus précis)
//   Sans db : la base des tâches (taches.js ouvrir()).
'use strict';
const fs = require('fs');
const path = require('path');

const { ENGINE, CONFIG } = require('./chemins.js');
const SEED_DEFAUT = path.resolve(ENGINE, CONFIG.projets || path.join('Sources', 'projets.json'));
const CLE = /^[a-z0-9][a-z0-9-]*$/;
const CHAMPS = ['cle', 'nom', 'dossier', 'depot_git', 'charge', 'commande_tests', 'commande_lancer', 'public', 'alias', 'port', 'jalons', 'vision'];

// Installation sans fichier de projets : un seul projet, la racine du dépôt. Un fichier donné explicitement (GROK_PROJETS) qui manque reste une erreur.
const PROJET_UNIQUE = { format: 1, projets: [{ cle: 'grok-engine', nom: 'Grok Engine', dossier: '.' }] };
function fichierSeed() { return path.resolve(process.env.GROK_PROJETS || SEED_DEFAUT); }
const texte = v => v === undefined || v === null || String(v).trim() === '' ? null : String(v).trim();

// Semence -> lignes de la table (valeurs SQL). Une semence illisible est une erreur claire : la base ne s'ouvre pas en silence sans projets.
function lireSeed(f) {
  f = f || fichierSeed();
  let o;
  try { o = JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); }
  catch (e) {
    if (e.code === 'ENOENT' && !process.env.GROK_PROJETS) o = PROJET_UNIQUE;
    else throw Object.assign(new Error('projets : semence illisible (' + f + ') : ' + e.message), { code_sortie: 1, statut: 500 });
  }
  const L = Array.isArray(o && o.projets) ? o.projets : [];
  const vus = new Map();
  return L.map(p => {
    const cle = String(p && p.cle || '').trim().toLowerCase();
    if (!CLE.test(cle)) throw Object.assign(new Error('projets : clé invalide dans ' + f + ' : « ' + cle + ' »'), { code_sortie: 1, statut: 500 });
    const alias = [...new Set((Array.isArray(p.alias) ? p.alias : []).map(a => String(a).trim().toLowerCase()).filter(a => CLE.test(a) && a !== cle))];
    for (const k of [cle, ...alias]) {
      if (vus.has(k)) throw Object.assign(new Error('projets : « ' + k + ' » vient deux fois dans ' + f), { code_sortie: 1, statut: 500 });
      vus.set(k, cle);
    }
    return { cle, nom: texte(p.nom) || cle, dossier: texte(p.dossier), depot_git: texte(p.depot_git), charge: texte(p.charge),
      commande_tests: texte(p.commande_tests), commande_lancer: texte(p.commande_lancer), public: p.public ? 1 : 0,
      alias: JSON.stringify(alias), port: Number.isInteger(p.port) ? p.port : null, jalons: texte(p.jalons), vision: texte(p.vision) };
  });
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS projects (
    cle             TEXT PRIMARY KEY,
    nom             TEXT NOT NULL,
    dossier         TEXT,
    depot_git       TEXT,
    charge          TEXT,
    commande_tests  TEXT,
    commande_lancer TEXT,
    public          INTEGER NOT NULL DEFAULT 0,
    alias           TEXT NOT NULL DEFAULT '[]',
    port            INTEGER,
    jalons          TEXT,
    vision          TEXT
  );`;
const DECLENCHEURS = `
  CREATE TRIGGER IF NOT EXISTS taches_projet_connu BEFORE INSERT ON taches
    WHEN NOT EXISTS (SELECT 1 FROM projects WHERE cle = NEW.projet)
    BEGIN SELECT RAISE(ABORT, 'projet inconnu : absent de la table projects'); END;
  CREATE TRIGGER IF NOT EXISTS taches_projet_connu_maj BEFORE UPDATE OF projet ON taches
    WHEN NOT EXISTS (SELECT 1 FROM projects WHERE cle = NEW.projet)
    BEGIN SELECT RAISE(ABORT, 'projet inconnu : absent de la table projects'); END;
  CREATE TRIGGER IF NOT EXISTS projects_garde_effacement BEFORE DELETE ON projects
    WHEN EXISTS (SELECT 1 FROM taches WHERE projet = OLD.cle)
    BEGIN SELECT RAISE(ABORT, 'un projet qui a des tâches ne s''efface pas'); END;`;

const tx = (db, fn) => { if (db.isTransaction) return fn(); db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { try { db.exec('ROLLBACK'); } catch (x) { /* annulée */ } throw e; } };
const memes = (a, b) => CHAMPS.every(k => (a[k] === undefined ? null : a[k]) === (b[k] === undefined ? null : b[k]));

// -> { ajoutes, changes, migrees, inconnus } ; n'écrit rien si tout est déjà en place (plusieurs bots ouvrent la base en même temps).
function assurer(db, enTransaction) {
  const T = enTransaction || tx;
  const graine = lireSeed();
  const aFaire = () => {
    const existe = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'projects'").get();
    if (!existe) return true;
    if (!db.prepare('PRAGMA table_info(projects)').all().some(c => c.name === 'vision')) return true; // colonne ajoutée le 9 déc. 2026
    const ici =new Map(db.prepare('SELECT * FROM projects').all().map(r => [r.cle, r]));
    if (graine.some(g => !ici.has(g.cle) || !memes(ici.get(g.cle), g))) return true;
    if (db.prepare('SELECT 1 FROM taches WHERE projet NOT IN (SELECT cle FROM projects) LIMIT 1').get()) return true;
    const alias = graine.flatMap(g => JSON.parse(g.alias));
    if (alias.length && db.prepare('SELECT 1 FROM taches WHERE projet IN (' + alias.map(() => '?').join(',') + ') LIMIT 1').get(...alias)) return true;
    const trig = db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'trigger' AND name IN ('taches_projet_connu','taches_projet_connu_maj','projects_garde_effacement')").get().n;
    return trig !== 3;
  };
  if (!aFaire()) return { ajoutes: 0, changes: 0, migrees: 0, inconnus: [] };
  return T(db, () => {
    db.exec(SCHEMA);
    if (!db.prepare('PRAGMA table_info(projects)').all().some(c => c.name === 'vision')) db.exec('ALTER TABLE projects ADD COLUMN vision TEXT');
    const R ={ ajoutes: 0, changes: 0, migrees: 0, inconnus: [] };
    const ins = db.prepare('INSERT INTO projects (' + CHAMPS.join(', ') + ') VALUES (' + CHAMPS.map(() => '?').join(',') + ')');
    const maj = db.prepare('UPDATE projects SET ' + CHAMPS.slice(1).map(k => k + ' = ?').join(', ') + ' WHERE cle = ?');
    for (const g of graine) {
      const r = db.prepare('SELECT * FROM projects WHERE cle = ?').get(g.cle);
      if (!r) { ins.run(...CHAMPS.map(k => g[k])); R.ajoutes++; }
      else if (!memes(r, g)) { maj.run(...CHAMPS.slice(1).map(k => g[k]), g.cle); R.changes++; }
    }
    // Alias -> clé canonique (une ancienne clé encore présente comme projet à part, sans tâche, est retirée : son nom vit dans alias).
    const vers = new Map();
    for (const r of db.prepare('SELECT cle, alias FROM projects').all()) for (const a of JSON.parse(r.alias || '[]')) vers.set(a, r.cle);
    const majT = db.prepare('UPDATE taches SET projet = ? WHERE projet = ?');
    for (const [a, cle] of vers) {
      if (a === cle) continue;
      R.migrees += Number(majT.run(cle, a).changes);
      db.prepare('DELETE FROM projects WHERE cle = ? AND NOT EXISTS (SELECT 1 FROM taches WHERE projet = ?)').run(a, a);
    }
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'documents'").get()) {
      for (const d of db.prepare('SELECT doc, projets FROM documents').all()) {
        let L; try { L = JSON.parse(d.projets); } catch (e) { continue; }
        const N = [...new Set((Array.isArray(L) ? L : []).map(p => vers.get(p) || p))];
        if (JSON.stringify(N) !== d.projets) db.prepare('UPDATE documents SET projets = ? WHERE doc = ?').run(JSON.stringify(N), d.doc);
      }
    }
    // Projet encore inconnu (ni clé ni alias) : gardé tel quel, sans dossier, pour ne perdre aucune tâche ; à ranger dans la semence.
    for (const r of db.prepare('SELECT DISTINCT projet FROM taches WHERE projet NOT IN (SELECT cle FROM projects)').all()) {
      db.prepare('INSERT INTO projects (cle, nom) VALUES (?, ?)').run(r.projet, r.projet); R.inconnus.push(r.projet);
    }
    db.exec(DECLENCHEURS);
    return R;
  });
}

const base = db => db || require('./taches.js').ouvrir();
function resoudre(db, v) {
  const k = String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  if (!k) return null;
  const L = base(db).prepare('SELECT cle, alias FROM projects').all();
  const r = L.find(p => p.cle === k) || L.find(p => JSON.parse(p.alias || '[]').includes(k));
  return r ? r.cle : null;
}
const absolu = rel => rel ? path.resolve(ENGINE, rel) : null;
function vue(r) {
  if (!r) return null;
  const o = Object.assign({}, r, { alias: JSON.parse(r.alias || '[]'), public: !!r.public });
  o.chemin = absolu(r.dossier);
  o.depot = absolu(r.depot_git);
  o.fichier_jalons = r.jalons && o.chemin ? path.resolve(o.chemin, r.jalons) : null;
  return o;
}
function lire(db, v) { const cle = resoudre(db, v); return cle ? vue(base(db).prepare('SELECT * FROM projects WHERE cle = ?').get(cle)) : null; }
function tous(db) { return base(db).prepare('SELECT * FROM projects ORDER BY cle').all().map(vue); }
// Chemin relatif à Grok_Engine (ou absolu) -> le projet dont le dossier le contient, le plus précis ; null si aucun.
function duChemin(db, chemin) {
  const c = path.resolve(ENGINE, String(chemin || '').replace(/\\/g, '/'));
  let mieux = null;
  for (const p of tous(db)) {
    if (!p.chemin) continue;
    const rel = path.relative(p.chemin, c);
    if (rel.startsWith('..') || path.isAbsolute(rel)) continue;
    if (!mieux || p.chemin.length > mieux.chemin.length) mieux = p;
  }
  return mieux;
}
const avecJalons = db => tous(db).filter(p => p.fichier_jalons);
const avecPort = db => tous(db).filter(p => p.port);

// Dossier Docs d'un projet (clé, alias, ou projet de la tâche d'une passe), s'il existe ; sinon ''. Pour les lanceurs (lancer-une.ps1).
function docs(db, o) {
  let cle = o.projet;
  if (!cle && o.passe) {
    const r = base(db).prepare('SELECT t.projet FROM passes p JOIN taches t ON t.id = p.tache WHERE p.id = ?').get(String(o.passe));
    cle = r && r.projet;
  }
  const p = cle ? lire(db, cle) : null;
  const d = p && p.chemin ? path.join(p.chemin, 'Docs') : '';
  return d && fs.existsSync(d) ? d : '';
}

// ---------- La porte : inscrire un projet, écrire sa vision ----------
// Le même geste pour tout le monde (le propriétaire, son assistant, un chargé, n'importe quel bot) : jamais d'édition à la main.
// Le projet entre dans la semence (le seul endroit, suivie par git : celui qui l'ajoute commite le fichier) puis dans la table,
// tout de suite. Si la table refuse, la semence revient comme avant. La vision (le but, et ce qui doit être vrai à la fin, en
// quelques phrases) s'écrit à l'inscription ou après ; après, seuls le propriétaire et le chargé du projet la changent.
const STEVE = () => require('./etats.js').ROLES.steve.qui;
const VISION_MAX = 2000;
const usage = m => Object.assign(new Error(m), { code_sortie: 2, statut: 400 });
const refus = m => Object.assign(new Error(m), { code_sortie: 4, statut: 409 });
const nomQui = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase().slice(0, 40);
function relatif(v, quoi) {
  const s = texte(v);
  if (!s) return null;
  if (path.isAbsolute(s) || /^[a-zA-Z]:/.test(s)) throw usage(quoi + ' : un chemin relatif au dossier Grok_Engine (reçu « ' + s + ' »)');
  const r = path.relative(ENGINE, path.resolve(ENGINE, s));
  if (r.startsWith('..') || path.isAbsolute(r)) throw usage(quoi + ' : le chemin sort du dossier Grok_Engine (« ' + s + ' »)');
  return (r || '.').split(path.sep).join('/');
}
function lireVision(v) {
  const s = texte(v);
  if (s && s.length > VISION_MAX) throw usage('--vision : ' + VISION_MAX + ' caractères au plus (reçu ' + s.length + ') ; quelques phrases suffisent');
  return s ? s.replace(/\r/g, '') : null;
}
// Change la semence (fn reçoit son objet), applique à la table ; en cas d'échec, la semence d'avant revient.
function changerSeed(db, fn) {
  const f = fichierSeed(), avant = fs.readFileSync(f, 'utf8');
  const o = JSON.parse(avant.replace(/^﻿/, ''));
  if (!Array.isArray(o.projets)) o.projets = [];
  fn(o);
  const ecrire = s => { const tmp = f + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, s, 'utf8'); fs.renameSync(tmp, f); };
  ecrire(JSON.stringify(o, null, 2) + '\n');
  try { assurer(db, require('./taches.js')._interne.enTransaction); }
  catch (e) { ecrire(avant); throw e; }
}
// o : { cle, nom, dossier, depot_git, alias (liste ou « a,b »), vision, qui } -> le projet lu dans la table.
function ajouter(o) {
  o = o || {};
  const qui = nomQui(o.qui);
  if (!qui) throw usage('--qui requis (qui inscrit le projet)');
  const cle = String(o.cle || '').trim().toLowerCase();
  if (!CLE.test(cle)) throw usage('clé du projet invalide : « ' + (o.cle || '') + ' » (minuscules, chiffres, tirets ; ex. prophetie)');
  const dossier = relatif(o.dossier, '--dossier');
  if (!dossier) throw usage('--dossier requis : le dossier du projet, relatif à Grok_Engine (il peut ne pas exister encore)');
  const depot = relatif(o.depot_git, '--depot-git');
  const alias = [...new Set((Array.isArray(o.alias) ? o.alias : String(o.alias || '').split(',')).map(a => String(a).trim().toLowerCase()).filter(Boolean))];
  for (const a of alias) if (!CLE.test(a) || a === cle) throw usage('--alias : « ' + a + ' » n\'est pas une autre clé valide');
  const vision = lireVision(o.vision);
  const db = base();
  for (const k of [cle, ...alias]) { const x = resoudre(db, k); if (x) throw refus('« ' + k + ' » est déjà le projet ' + x + ' (taches.js projets)'); }
  changerSeed(db, s => s.projets.push({ cle, nom: texte(o.nom) || cle, dossier, depot_git: depot, charge: null, commande_tests: null, commande_lancer: null,
    public: false, alias, port: null, jalons: null, vision, inscrit: new Date().toISOString(), inscrit_par: qui }));
  return lire(db, cle);
}
// Écrit (ou efface : texte vide) la vision d'un projet. Le propriétaire, ou le chargé du projet (rôle charge:<cle>).
function definirVision(v, txt, qui) {
  qui = nomQui(qui);
  if (!qui) throw usage('--qui requis');
  const db = base(), cle = resoudre(db, v);
  if (!cle) throw refus('projet inconnu : « ' + (v || '') + ' » (taches.js projets)');
  const charge = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'bots'").get()
    ? db.prepare('SELECT nom FROM bots WHERE role = ? AND actif = 1').get('charge:' + cle) : null;
  if (!STEVE().includes(qui) && !(charge && charge.nom === qui)) throw refus('la vision du projet ' + cle + ' : seuls le propriétaire et le chargé du projet (rôle charge:' + cle + ') l\'écrivent ; ' + qui + ' ne l\'est pas');
  const vision = lireVision(txt);
  changerSeed(db, s => { const p = s.projets.find(x => String(x.cle).toLowerCase() === cle); if (!p) throw refus('le projet ' + cle + ' n\'est pas dans la semence ' + fichierSeed()); p.vision = vision; });
  return lire(db, cle);
}

module.exports = { assurer, lireSeed, fichierSeed, SEED_DEFAUT, resoudre, lire, tous, duChemin, avecJalons, avecPort, docs, ajouter, definirVision, VISION_MAX, CHAMPS, ENGINE };

// node projets.js [liste] | lire <cle> | docs <cle> | docs --passe <P-…>
if (require.main === module) {
  const a = process.argv.slice(2), cmd = a[0] || 'liste';
  try {
    if (cmd === 'liste') console.log(JSON.stringify(tous(), null, 1));
    else if (cmd === 'lire') { const p = lire(null, a[1]); if (!p) { console.error('projet inconnu : ' + a[1]); process.exitCode = 4; } else console.log(JSON.stringify(p, null, 1)); }
    else if (cmd === 'docs') { const i = a.indexOf('--passe'); const d = docs(null, i >= 0 ? { passe: a[i + 1] } : { projet: a[1] }); if (d) console.log(d); }
    else { console.error('usage : projets.js [liste] | lire <cle> | docs <cle> | docs --passe <P-…>'); process.exitCode = 2; }
  } catch (e) { console.error(e.message); process.exitCode = e.code_sortie || 1; }
}

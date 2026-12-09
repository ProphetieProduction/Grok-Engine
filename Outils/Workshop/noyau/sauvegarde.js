// Sauvegarde des deux bases du Workshop (taches.db, classeur.db) : une copie complète et cohérente par base, datée, jamais écrasée.
// Pourquoi pas une copie de fichier : les bases sont en WAL. Les dernières écritures vivent dans <base>-wal, et copier <base> seul
// les perd. VACUUM INTO écrit la base entière (WAL compris) dans un nouveau fichier, sans bloquer les bots. La source est ouverte
// en lecture seule ; chaque copie est rouverte et vérifiée avant de prendre son nom définitif.
//   node Outils/Workshop/noyau/sauvegarde.js [--vers <dossier>] [--toujours] [--json]
//   Sans --vers : Archives/Sauvegardes/ du dépôt (hors git) ; en essai (GROK_DONNEES, GROK_TACHES_DB…) : <dossier de la base>/sauvegardes.
//   Sans --toujours : une base qui n'a pas changé depuis sa dernière copie n'est pas recopiée.
//   Rien ne s'efface : ce programme ne supprime aucune ancienne copie.
//   Code de sortie : 0 = tout va bien ; 1 = au moins une base n'a pas pu être copiée ; 2 = usage.
'use strict';
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const CH = require('./chemins.js');

const ATTENTE_MS = 8000; // même attente que taches.js : une écriture en cours finit avant la lecture
const RE_COPIE = nom => new RegExp('^' + nom + '_\\d{4}-\\d{2}-\\d{2}_\\d{6}(-\\d+)?\\.db$');

// Mêmes règles que taches.js et classeur.js : la variable d'essai d'abord, sinon l'installation.
function bases() {
  const essai = CH.donneesEssai();
  return [
    { nom: 'taches', fichier: path.resolve(process.env.GROK_TACHES_DB || path.join(CH.donnees(), 'taches.db')) },
    { nom: 'classeur', fichier: path.resolve(process.env.GROK_CLASSEUR_DB || (essai ? path.join(path.resolve(essai), 'classeur.db') : CH.CLASSEUR)) },
  ];
}
// Un essai n'écrit jamais dans les Archives de l'installation.
function dossierDefaut() {
  const essai = CH.donneesEssai() || process.env.GROK_TACHES_DB || process.env.GROK_CLASSEUR_DB;
  return essai ? path.join(path.dirname(bases()[0].fichier), 'sauvegardes') : path.join(CH.ENGINE, 'Archives', 'Sauvegardes');
}
function horodatage(d) {
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}
const mtime = f => { try { return fs.statSync(f).mtimeMs; } catch (e) { return 0; } };
// Dernière écriture connue : le fichier de la base ou son journal WAL, le plus récent des deux.
function dernierChangement(f) { return Math.max(mtime(f), mtime(f + '-wal')); }
function derniereCopie(dossier, nom) {
  let L = []; try { L = fs.readdirSync(dossier).filter(x => RE_COPIE(nom).test(x)); } catch (e) { return null; }
  const c = L.map(x => path.join(dossier, x)).sort((a, b) => mtime(a) - mtime(b)).pop();
  return c ? { fichier: c, mtime: mtime(c) } : null;
}
// Ouvre une base en lecture seule et rend { version, tables, lignes } ; lève si elle est abîmée.
function examiner(f) {
  const db = new DatabaseSync(f, { readOnly: true });
  try {
    db.exec('PRAGMA busy_timeout = ' + ATTENTE_MS);
    const etat = db.prepare('PRAGMA quick_check').all().map(r => Object.values(r)[0]).join(', ');
    if (etat !== 'ok') throw new Error('base abîmée (' + etat + ')');
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r => r.name);
    let lignes = 0; for (const t of tables) lignes += db.prepare('SELECT count(*) AS n FROM "' + t + '"').get().n;
    return { version: db.prepare('PRAGMA user_version').get().user_version, tables: tables.length, lignes };
  } finally { db.close(); }
}

function copier(b, dossier, toujours) {
  if (!fs.existsSync(b.fichier)) return { nom: b.nom, source: b.fichier, etat: 'absente' };
  const avant = derniereCopie(dossier, b.nom);
  if (!toujours && avant && avant.mtime >= dernierChangement(b.fichier)) return { nom: b.nom, source: b.fichier, etat: 'inchangee', copie: avant.fichier };
  fs.mkdirSync(dossier, { recursive: true });
  const base = path.join(dossier, b.nom + '_' + horodatage(new Date()));
  let final = base + '.db'; for (let k = 2; fs.existsSync(final); k++) final = base + '-' + k + '.db'; // deux copies dans la même seconde
  const tmp = final + '.' + process.pid + '.tmp';
  const src = new DatabaseSync(b.fichier, { readOnly: true });
  let version;
  try {
    src.exec('PRAGMA busy_timeout = ' + ATTENTE_MS);
    version = src.prepare('PRAGMA user_version').get().user_version;
    src.exec("VACUUM INTO '" + tmp.replace(/'/g, "''") + "'");
  } finally { src.close(); }
  let vu;
  try {
    vu = examiner(tmp);
    if (vu.version !== version) throw new Error('version ' + vu.version + ' dans la copie, ' + version + ' dans la source');
    if (!vu.tables) throw new Error('copie sans table');
  } catch (e) { try { fs.unlinkSync(tmp); } catch (x) { /* brouillon déjà parti */ } throw e; }
  fs.renameSync(tmp, final);
  return { nom: b.nom, source: b.fichier, etat: 'copiee', copie: final, octets: fs.statSync(final).size, tables: vu.tables, lignes: vu.lignes };
}

// -> { dossier, bases: [{ nom, source, etat: copiee | inchangee | absente | erreur, copie, octets, tables, lignes, erreur }], ok }
function sauvegarder(opt) {
  opt = opt || {};
  const dossier = path.resolve(opt.vers || dossierDefaut());
  const L = bases().map(b => { try { return copier(b, dossier, !!opt.toujours); } catch (e) { return { nom: b.nom, source: b.fichier, etat: 'erreur', erreur: e.message }; } });
  return { dossier, bases: L, ok: L.every(x => x.etat !== 'erreur') };
}

function cli(argv) {
  const opt = {}; let json = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--vers' && argv[i + 1]) opt.vers = argv[++i];
    else if (a === '--toujours') opt.toujours = true;
    else if (a === '--json') json = true;
    else { console.error('usage : node sauvegarde.js [--vers <dossier>] [--toujours] [--json]'); return 2; }
  }
  const r = sauvegarder(opt);
  if (json) console.log(JSON.stringify(r, null, 1));
  else {
    console.log('Sauvegardes : ' + r.dossier);
    for (const b of r.bases) {
      if (b.etat === 'copiee') console.log('  ' + b.nom + ' : copiée, ' + b.tables + ' tables, ' + b.lignes + ' lignes, ' + Math.round(b.octets / 1024) + ' Ko -> ' + path.basename(b.copie));
      else if (b.etat === 'inchangee') console.log('  ' + b.nom + ' : inchangée depuis ' + path.basename(b.copie));
      else if (b.etat === 'absente') console.log('  ' + b.nom + ' : base absente (' + b.source + ')');
      else console.log('  ' + b.nom + ' : ERREUR, ' + b.erreur);
    }
  }
  return r.ok ? 0 : 1;
}

module.exports = { sauvegarder, bases, dossierDefaut, examiner };
if (require.main === module) process.exitCode = cli(process.argv.slice(2));

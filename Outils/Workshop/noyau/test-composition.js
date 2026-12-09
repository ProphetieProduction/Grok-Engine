// Test : composition d'un personnage (classeur.db v5, noyau/composition.js). Classeur d'essai neuf et Catalogue d'essai dans un dépôt temporaire ;
// les nouveaux articles vont dans un dossier d'essai effacé à la fin. Le modèle est un modèle riggé factice du Catalogue d'essai.
//   node Outils/Workshop/noyau/test-composition.js
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
// Dépôt d'ESSAI : un dossier temporaire sert de racine au Workshop (WORKSHOP_CONFIG), avec son propre Catalogue, son propre Classeur et sa semence de projets.
const DEPOT = fs.mkdtempSync(path.join(os.tmpdir(), 'composition-depot-'));
{ const b = path.join(DEPOT, 'Sources', 'Base'); fs.mkdirSync(b, { recursive: true }); fs.writeFileSync(path.join(b, 'workshop.json'), JSON.stringify({ racine: DEPOT, donnees: 'Sources/Base', classeur: 'Sources/Base/classeur.db' })); }
process.env.WORKSHOP_CONFIG = path.join(DEPOT, 'Sources', 'Base', 'workshop.json');
fs.writeFileSync(path.join(DEPOT, 'Sources', 'projets.json'), JSON.stringify({ format: 1, projets: [{ cle: 'grok-engine', nom: 'Moteur', dossier: '.' }] }));
// Catalogue d'essai : Catalogue/Personnages/<groupe>/<article>/fiche.json + un .glb au nom *_rig_UE5.glb (seul le nom compte pour rigRetenu).
for (const [g, nom] of [['Humains', 'Homme-essai'], ['Humains', 'Femme-essai']]) {
  const p = path.join(DEPOT, 'Catalogue', 'Personnages', g, nom); fs.mkdirSync(p, { recursive: true });
  fs.writeFileSync(path.join(p, 'fiche.json'), JSON.stringify({ nom, type: 'personnage' }));
  fs.writeFileSync(path.join(p, nom + '_rig_UE5.glb'), '');
}
fs.writeFileSync(path.join(DEPOT, 'Catalogue', 'README.md'), 'Catalogue d\'essai\n');
const ENGINE = DEPOT;
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'test-composition-'));
// Classeur d'essai neuf (créé à l'ouverture) : aucune copie de la vraie base.
const ESSAI_REL = 'Catalogue/Personnages-essai-' + process.pid, ESSAI = path.join(ENGINE, ...ESSAI_REL.split('/'));
Object.assign(process.env, { VISIONNEUSE_RACINE: DEPOT, GROK_CLASSEUR_DB: path.join(DIR, 'classeur.db'), GROK_CLASSEUR_SANS_EXPORT: '1', GROK_PERSONNAGES_ARTICLES: ESSAI_REL,
  GROK_TACHES_DB: path.join(DIR, 'taches.db'), GROK_TACHES_SANS_MD: '1', GROK_TACHES_EXPORT: path.join(DIR, 'e.json') });
const CO = require('./composition.js'), VIS = require('./visionneuse/visionneuse.js');
let ok = 0; const cas = n => { ok++; console.log('ok   ' + n); };
try {
  const m = VIS.modeles().find(x => x.ue5);
  assert.ok(m, 'au moins un modèle riggé UE5 au Catalogue');
  const modele = m.chemin.split('/').slice(0, 4).join('/'); // Catalogue/Personnages/<groupe>/<Modèle>
  let c = CO.creer({ nom: 'Essai Zoé', modele, presentation: 'personnage d’essai' }, 'steve');
  assert.strictEqual(c.modele, modele); assert.strictEqual(c.niveau, 'esquisse');
  assert.ok(c.article.startsWith(ESSAI_REL + '/'), c.article);
  assert.ok(fs.existsSync(path.join(ENGINE, ...c.article.split('/'), 'fiche.json')));
  const crit = Object.fromEntries(c.criteres.map(x => [x.cle, x.fait]));
  assert.strictEqual(crit.modele, true); assert.strictEqual(crit.voix, false); assert.strictEqual(crit.cheveux, false);
  cas('Nouveau : personnage dans le Classeur + composition (modèle, animations du modèle si elles existent) + article au Catalogue ; esquisse');

  const voix = 'Catalogue/README.md'; // n'importe quel fichier existant joue la voix pour l'essai
  c = CO.composer(c.personnage.id, { cheveux: 'aucun', voix, vetements: 'aucun', animations: c.animations || 'aucun', reglages: { yeux: 'vert' } }, 'steve');
  assert.strictEqual(c.niveau, 'unreal', JSON.stringify(c.criteres)); assert.deepStrictEqual(c.reglages, { yeux: 'vert' });
  const fiche = JSON.parse(fs.readFileSync(path.join(ENGINE, ...c.article.split('/'), 'fiche.json'), 'utf8'));
  assert.strictEqual(fiche.personnage.niveau, 'unreal'); assert.strictEqual(fiche.nom, 'Essai Zoé');
  cas('tout décidé (« aucun » compte comme un choix) : ✔ niveau Unreal ; la fiche du Catalogue reçoit le bloc « personnage » (export)');

  c = CO.composer(c.personnage.id, { reglages: { peau: 'mate', yeux: null } }, 'steve');
  assert.deepStrictEqual(c.reglages, { peau: 'mate' });
  assert.throws(() => CO.composer(c.personnage.id, { voix: 'Catalogue/rien-du-tout.wav' }, 'steve'), /introuvable/);
  assert.throws(() => CO.composer(c.personnage.id, { voix: 'aucun' }, 'steve'), /pas permis/);
  assert.throws(() => CO.composer(c.personnage.id, { modele: 'Catalogue/README.md' }, 'steve'), /riggé/);
  assert.throws(() => CO.composer(c.personnage.id, { couleur: 'bleu' }, 'steve'), /champ inconnu/);
  assert.throws(() => CO.composer(c.personnage.id, { cheveux: '../x' }, 'steve'), /sous Grok_Engine/);
  cas('réglages fusionnés (null retire) ; refus : cible absente, voix « aucun », modèle sans rig, champ inconnu, chemin qui sort');

  const d = CO.creer({ nom: 'Essai Zoé bis', depuis: c.personnage.id }, 'steve');
  assert.strictEqual(d.derive_de, c.personnage.id); assert.strictEqual(d.voix, voix); assert.deepStrictEqual(d.reglages, { peau: 'mate' }); assert.strictEqual(d.niveau, 'unreal');
  cas('Créer à partir de : copie modèle, cheveux, voix, vêtements, animations, réglages ; garde d’où il vient');

  assert.strictEqual(CO.parArticle(d.article).personnage.id, d.personnage.id);
  assert.ok(CO.lister().some(x => x.personnage.id === d.personnage.id && x.niveau === 'unreal'));
  const db = require('./classeur.js').ouvrir();
  assert.ok(db.prepare('SELECT count(*) n FROM historique_composition WHERE personnage_id = ?').get(c.personnage.id).n >= 5);
  assert.throws(() => db.prepare('DELETE FROM historique_composition').run(), /ne s'efface pas/);
  cas('parArticle, lister ; historique gardé, jamais effacé');
} catch (e) { console.error('ÉCHEC : ', e); process.exitCode = 1; }
finally {
  try { require('./classeur.js').fermer(); } catch (e) { /* */ }
  try { fs.rmSync(ESSAI, { recursive: true, force: true }); } catch (e) { /* */ }
  if (!process.exitCode) console.log('\n' + ok + ' cas ok');
}

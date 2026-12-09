// Test du module SoulForge : personnages (esquisses), modèles, choix du Catalogue, Nouveau, composer, demander (tâche pour specialiste:assets).
// Classeur d'ESSAI neuf et Catalogue d'ESSAI (deux modèles riggés factices) construits par le test dans un dossier temporaire ; base des tâches temporaire. Aucune vraie donnée lue ni écrite.
//   node Outils/Workshop/SoulForge/test-module.js
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
// Dépôt d'ESSAI : un dossier temporaire sert de racine au Workshop (WORKSHOP_CONFIG), avec son propre Catalogue et son propre Classeur.
const DEPOT = fs.mkdtempSync(path.join(os.tmpdir(), 'soulforge-depot-'));
{ const b = path.join(DEPOT, 'Sources', 'Base'); fs.mkdirSync(b, { recursive: true }); fs.writeFileSync(path.join(b, 'workshop.json'), JSON.stringify({ racine: DEPOT, donnees: 'Sources/Base', classeur: 'Sources/Base/classeur.db' })); }
process.env.WORKSHOP_CONFIG = path.join(DEPOT, 'Sources', 'Base', 'workshop.json');
fs.writeFileSync(path.join(DEPOT, 'Sources', 'projets.json'), JSON.stringify({ format: 1, projets: [{ cle: 'grok-engine', nom: 'Moteur', dossier: '.' }] }));
const ENGINE = DEPOT;
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'test-soulforge-'));
// Catalogue d'essai : Catalogue/Personnages/<groupe>/<article>/fiche.json + un .glb au nom *_rig_UE5.glb (seul le nom compte pour rigRetenu).
const RACINE_ESSAI = DEPOT;
for (const [g, nom] of [['Humains', 'Homme-essai'], ['Humains', 'Femme-essai']]) {
  const p = path.join(RACINE_ESSAI, 'Catalogue', 'Personnages', g, nom); fs.mkdirSync(p, { recursive: true });
  fs.writeFileSync(path.join(p, 'fiche.json'), JSON.stringify({ nom, type: 'personnage' }));
  fs.writeFileSync(path.join(p, nom + '_rig_UE5.glb'), '');
}
const ESSAI_REL = 'Catalogue/Personnages-essai-' + process.pid, ESSAI = path.join(ENGINE, ...ESSAI_REL.split('/'));
Object.assign(process.env, { VISIONNEUSE_RACINE: DEPOT, GROK_CLASSEUR_DB: path.join(DIR, 'classeur.db'), GROK_CLASSEUR_SANS_EXPORT: '1', GROK_PERSONNAGES_ARTICLES: ESSAI_REL,
  GROK_TACHES_DB: path.join(DIR, 'taches.db'), GROK_TACHES_SANS_MD: '1', GROK_TACHES_EXPORT: path.join(DIR, 'e.json') });
const S = require('./module.js'), T = require('../noyau/taches.js');
let ok = 0; const cas = n => { ok++; console.log('ok   ' + n); };
try {
  const l = S.personnages();
  // Classeur d'essai neuf : aucun personnage au départ ; on en crée trois avec les modèles d'essai.
  assert.strictEqual(l.length, 0, 'le Classeur d\'essai est neuf');
  const CO = require('../noyau/composition.js');
  for (const [n, m] of [['Essai Un', 'Homme-essai'], ['Essai Deux', 'Femme-essai'], ['Essai Trois', 'Homme-essai']]) CO.creer({ nom: n, modele: 'Catalogue/Personnages/Humains/' + m }, 'steve');
  const l2 = S.personnages();
  assert.deepStrictEqual(l2.map(p => p.nom).sort(), ['Essai Deux', 'Essai Trois', 'Essai Un']); assert.ok(l2.every(p => p.niveau), 'chaque personnage a son niveau (esquisse)');
  const mods = S.modeles();
  assert.ok(mods.length > 0 && mods.every(m => m.modele.split('/').length === 4 && ['homme', 'femme', 'autre'].includes(m.sexe)));
  assert.ok(mods.some(m => m.sexe === 'homme') && mods.some(m => m.sexe === 'femme'));
  cas('personnages (esquisses du Classeur) et modèles riggés UE5 avec leur sexe');

  assert.ok(Array.isArray(S.choix('voix')) && Array.isArray(S.choix('vetements')) && Array.isArray(S.choix('cheveux')));
  assert.throws(() => S.choix('chapeaux'), /choix inconnu/);
  cas('choix du Catalogue : voix, vêtements, cheveux (rayons codés) ; un choix inconnu est refusé');

  const homme = mods.find(m => m.sexe === 'homme');
  const c = require('../noyau/composition.js').creer({ nom: 'Essai Forge', modele: homme.modele }, 'steve');
  const p = S.personnage(c.personnage.id);
  assert.ok(p.rig && /rig_UE5\.glb$/.test(p.rig), 'le corps riggé est prêt pour la vue 3D'); assert.strictEqual(p.niveau, 'esquisse');
  cas('Nouveau : le personnage a son corps riggé (vue 3D) et reste une esquisse');

  const r = S.demander({ id: c.personnage.id, quoi: 'visage' }); T.fermer();
  assert.ok(r.id); const t = T.voir(r.id).tache; assert.strictEqual(t.role, 'specialiste:assets'); assert.match(t.titre, /Passe visage/);
  assert.ok(Object.keys(T.ciblesOuvertes(ESSAI_REL)).length >= 1, 'la tâche est liée à l’article du personnage');
  assert.throws(() => S.demander({ id: c.personnage.id, quoi: 'autre', note: '' }), /note est nécessaire|note is required/);
  cas('demander la passe visage : une tâche pour specialiste:assets, liée au personnage ; une demande libre exige une note');
} catch (e) { console.error('ÉCHEC : ', e); process.exitCode = 1; }
finally {
  try { require('../noyau/classeur.js').fermer(); T.fermer(); } catch (e) { /* */ }
  try { fs.rmSync(ESSAI, { recursive: true, force: true }); } catch (e) { /* */ }
  if (!process.exitCode) console.log('\n' + ok + ' cas ok');
}

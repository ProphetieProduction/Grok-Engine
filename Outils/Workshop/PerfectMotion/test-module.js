// Test du module Perfect Motion : clips (index.json, paquets bruts), enregistrer « sous » (nouvelle retouche, originale intacte) et
// « remplacer » (originale déplacée aux Archives, marquée éliminée et « remplacée par » au Catalogue ; jamais effacée).
// Animations et Archives d'essai dans %TEMP% ; le vrai Catalogue n'est jamais écrit.   node Outils/Workshop/PerfectMotion/test-module.js
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const ENGINE = path.resolve(__dirname, '..', '..', '..');
const VRAIE = path.join(ENGINE, 'Catalogue', 'Animations', 'UE5', 'fiche.json');
const empreinte = f => { try { return crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex'); } catch (e) { return 'absent'; } };
const avant = empreinte(VRAIE);
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'test-perfectmotion-'));
const ANIM = path.join(DIR, 'Animations'), UE5 = path.join(ANIM, 'UE5'), BRUT = path.join(ANIM, 'Pack brut'), ARCH = path.join(DIR, 'Archives');
fs.mkdirSync(path.join(UE5, 'Tripo'), { recursive: true }); fs.mkdirSync(BRUT, { recursive: true });
fs.writeFileSync(path.join(UE5, 'fiche.json'), JSON.stringify({ nom: 'Animations UE5', jeux: {} }, null, 2));
fs.writeFileSync(path.join(UE5, 'index.json'), JSON.stringify({ clips: [{ clip: 'walk', source: 'Tripo', fichier: 'Tripo/walk.fbx' }, { clip: 'run', source: 'Tripo', fichier: 'Tripo/run.fbx' }, { clip: 'perdu', source: 'Tripo', fichier: 'Tripo/perdu.fbx' }] }));
for (const f of ['walk.fbx', 'run.fbx']) fs.writeFileSync(path.join(UE5, 'Tripo', f), 'x');
fs.writeFileSync(path.join(BRUT, 'fiche.json'), '{"nom":"Pack brut"}'); fs.writeFileSync(path.join(BRUT, 'tout.fbx'), 'x');
Object.assign(process.env, { PERFECTMOTION_ANIMATIONS: ANIM, PERFECTMOTION_ARCHIVES: ARCH });
const M = require('./module.js');
const glb = Buffer.concat([Buffer.from('glTF'), Buffer.alloc(40)]).toString('base64');
const MODELE = 'Catalogue/Personnages/Humains/Homme-base/Essais/v2/Homme-base_rig_UE5.glb';
let ok = 0; const cas = n => { ok++; console.log('ok   ' + n); };
try {
  const r = M.clips();
  assert.deepStrictEqual(r.clips.map(c => c.id), ['UE5/Tripo/walk.fbx', 'UE5/Tripo/run.fbx']);
  assert.ok(r.articles.find(a => a.article === 'Pack brut').brut);
  cas('clips depuis index.json (fichier absent ignoré) ; paquet brut compté, pas listé');

  let s = M.enregistrer({ source: 'UE5/Tripo/walk.fbx', nom: 'walk genou', mode: 'sous', modele: MODELE, base64: glb, duree: 1.2 });
  assert.strictEqual(s.mode, 'sous'); assert.ok(/Retouches\/Homme-base\/walk_genou\.glb$/.test(s.chemin), s.chemin);
  assert.ok(fs.existsSync(path.join(UE5, 'Tripo', 'walk.fbx')), 'l’originale ne bouge pas');
  const ix = JSON.parse(fs.readFileSync(path.join(ANIM, 'Retouches', 'index.json'), 'utf8'));
  assert.strictEqual(ix.clips[0].fichier, 'Homme-base/walk_genou.glb'); assert.ok(fs.existsSync(path.join(ANIM, 'Retouches', 'fiche.json')));
  assert.ok(M.clips().clips.some(c => c.id === 'Retouches/Homme-base/walk_genou.glb'), 'la retouche est un clip comme les autres (le Catalogue la voit)');
  assert.throws(() => M.enregistrer({ source: 'UE5/Tripo/walk.fbx', nom: 'walk genou', mode: 'sous', modele: MODELE, base64: glb }), /existe déjà|already exists/);
  assert.throws(() => M.enregistrer({ source: 'UE5/Tripo/walk.fbx', nom: 'x', mode: 'sous', modele: MODELE, base64: Buffer.from('pas un glb').toString('base64') }), /pas un \.glb|not a \.glb/);
  cas('Enregistrer sous : nouvelle retouche dans Retouches/<Modèle>/ (dossier du modèle, pas son fichier), index tenu ; même nom refusé ; pas un .glb refusé');

  s = M.enregistrer({ source: 'UE5/Tripo/run.fbx', nom: 'run', mode: 'remplacer', modele: MODELE, base64: glb });
  assert.ok(!fs.existsSync(path.join(UE5, 'Tripo', 'run.fbx')), 'l’originale a quitté le Catalogue');
  assert.ok(s.originale && fs.existsSync(path.join(ENGINE, ...s.originale.split('/'))), 'elle est aux Archives');
  const f = JSON.parse(fs.readFileSync(path.join(UE5, 'fiche.json'), 'utf8'));
  assert.strictEqual(f.clips['Tripo/run.fbx'].statut, 'elimine'); assert.strictEqual(f.clips['Tripo/run.fbx'].remplace_par, s.chemin);
  assert.ok(!M.clips().clips.some(c => c.id === 'UE5/Tripo/run.fbx'));
  cas('Enregistrer (remplacer) : l’originale va aux Archives (jamais effacée), éliminée et « remplacée par » au Catalogue');
} catch (e) { console.error('ÉCHEC : ', e); process.exitCode = 1; }
finally {
  assert.strictEqual(empreinte(VRAIE), avant, 'la vraie fiche UE5 ne doit pas bouger');
  if (!process.exitCode) console.log('ok   vraie fiche Catalogue/Animations/UE5 intacte\n' + (ok + 1) + ' cas ok');
}

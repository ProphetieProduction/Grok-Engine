// Test de verif-licences.js (audit des instructions JAP-53, lot 2, complément) : licence notée de chaque fichier audio du catalogue du son.
// Dépôts git TEMPORAIRES (hors de Grok_Engine) : aucun vrai dépôt n'est touché.
//   node Outils/Workshop/noyau/test-verif-licences.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { execFileSync, spawnSync } = require('child_process');
const V = require('./verif-licences.js');

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'verif-licences-'));
let nd = 0;
const git = (d, ...a) => execFileSync('git', ['-C', d, '-c', 'user.name=Essai', '-c', 'user.email=essai@example.com', '-c', 'core.autocrlf=false', ...a], { encoding: 'utf8', windowsHide: true });
function ecrire(d, p, t) { fs.mkdirSync(path.dirname(path.join(d, p)), { recursive: true }); fs.writeFileSync(path.join(d, p), t); }
const fiche = licence => JSON.stringify(licence === undefined ? { nom: 'x' } : { nom: 'x', licence });
// fichiers : { chemin: contenu } ; ignore : lignes de .gitignore. -> dossier du dépôt (tout commité).
function depot(fichiers, ignore) {
  const d = path.join(DIR, 'd' + (++nd)); fs.mkdirSync(d); git(d, 'init', '-q');
  if (ignore) ecrire(d, '.gitignore', ignore.join('\n') + '\n');
  for (const [p, t] of Object.entries(fichiers)) ecrire(d, p, t);
  git(d, 'add', '-A'); git(d, 'commit', '-q', '-m', 'catalogue'); return d;
}
const etatDe = (r, f) => { const a = r.articles.find(x => x.fichiers.includes(f)); return a && a.etat; };
let ok = 0; const cas = (n, f) => { f(); ok++; console.log('ok   ' + n); };

cas('licence notée = ok ; « à vérifier » et « inconnue » = non confirmée (sans casse ni accents) ; vide = problème', () => {
  assert.strictEqual(V.etatLicence('CC0 (Kenney)'), 'ok');
  assert.strictEqual(V.etatLicence('original Prophétie Production'), 'ok');
  for (const l of ['à vérifier (ancien projet)', 'A VERIFIER', '  à vérifier', 'licence inconnue', 'Inconnue']) assert.strictEqual(V.etatLicence(l), 'non-confirmee', l);
  for (const l of [undefined, null, '', '   ', '""', {}, []]) assert.strictEqual(V.etatLicence(l), 'vide', JSON.stringify(l));
  assert.strictEqual(V.etatLicence({ v1: 'CC-BY 4.0' }), 'ok');
});
cas('dépôt : ok, non confirmée (ne compte pas en problème), champ vide, champ absent, sans fiche ; totaux justes', () => {
  const d = depot({
    'Catalogue/Sons/Bruitages/Porte/fiche.json': fiche('CC0'), 'Catalogue/Sons/Bruitages/Porte/porte.wav': 'a',
    'Catalogue/Musique/Ancien/fiche.json': fiche('à vérifier (ancien projet)'), 'Catalogue/Musique/Ancien/ancien.mp3': 'a',
    'Catalogue/Sons/Bruitages/Vide/fiche.json': fiche(''), 'Catalogue/Sons/Bruitages/Vide/v.ogg': 'a',
    'Catalogue/Sons/Bruitages/Absente/fiche.json': fiche(), 'Catalogue/Sons/Bruitages/Absente/a.flac': 'a',
    'Catalogue/Musique/India/chanson.mp3': 'a',
  });
  const r = V.verifier(d);
  assert.deepStrictEqual([r.fichiers, r.ok, r.nonConfirmees, r.problemes], [5, 1, 1, 3]);
  assert.strictEqual(etatDe(r, 'Catalogue/Sons/Bruitages/Porte/porte.wav'), 'ok');
  assert.strictEqual(etatDe(r, 'Catalogue/Musique/Ancien/ancien.mp3'), 'non-confirmee');
  assert.strictEqual(etatDe(r, 'Catalogue/Sons/Bruitages/Vide/v.ogg'), 'vide');
  assert.strictEqual(etatDe(r, 'Catalogue/Sons/Bruitages/Absente/a.flac'), 'vide');
  assert.strictEqual(etatDe(r, 'Catalogue/Musique/India/chanson.mp3'), 'sans-fiche');
});
cas('la fiche la plus proche en remontant (dossier parent) ; pas au-dessus de la racine de la catégorie ; fiche illisible = problème', () => {
  const d = depot({
    'Catalogue/Sons/Generes/fiche.json': fiche('maison'), 'Catalogue/Sons/Generes/Essais/v1/Crash/alarme.wav': 'a',
    'Catalogue/Sons/Generes/Essais/v2/fiche.json': fiche(''), 'Catalogue/Sons/Generes/Essais/v2/b.wav': 'a', // la plus proche gagne, même vide
    'Catalogue/fiche.json': fiche('ne compte pas'), 'Catalogue/Musique/Seul/x.m4a': 'a',
    'Catalogue/Sons/Casse/fiche.json': '{ pas du json', 'Catalogue/Sons/Casse/c.aiff': 'a',
  });
  const r = V.verifier(d);
  assert.strictEqual(etatDe(r, 'Catalogue/Sons/Generes/Essais/v1/Crash/alarme.wav'), 'ok');
  assert.strictEqual(r.articles.find(a => a.etat === 'ok').article, 'Catalogue/Sons/Generes');
  assert.strictEqual(etatDe(r, 'Catalogue/Sons/Generes/Essais/v2/b.wav'), 'vide');
  assert.strictEqual(etatDe(r, 'Catalogue/Musique/Seul/x.m4a'), 'sans-fiche');
  assert.strictEqual(etatDe(r, 'Catalogue/Sons/Casse/c.aiff'), 'illisible');
  const d2 = depot({ 'Catalogue/Sons/fiche.json': fiche('CC0 (racine)'), 'Catalogue/Sons/Rayon/a.wav': 'a' }); // la racine de la catégorie compte
  assert.strictEqual(etatDe(V.verifier(d2), 'Catalogue/Sons/Rayon/a.wav'), 'ok');
});
cas('ignorés : Pack/ (ignoré par git, et même suivi), formats non audio, fichiers non suivis, audio hors de Sons/ et Musique/', () => {
  const d = depot({
    'Catalogue/Sons/A/fiche.json': fiche('CC0'), 'Catalogue/Sons/A/a.WAV': 'a', 'Catalogue/Sons/A/notes.md': 'x', 'Catalogue/Sons/A/folder.jpg': 'x',
    'Catalogue/Sons/A/fabriquer.ps1': 'x', 'Catalogue/Musique/Kevin/Pack/k.mp3': 'a', 'Catalogue/Sons/Pack/z.ogg': 'a', 'Catalogue/Objets/Radio/radio.mp3': 'a',
  }, ['Pack/']);
  ecrire(d, 'Catalogue/Sons/A/Pack/force.wav', 'a'); git(d, 'add', '-f', 'Catalogue/Sons/A/Pack/force.wav'); git(d, 'commit', '-q', '-m', 'pack forcé');
  assert.ok(git(d, 'ls-files').includes('Pack/force.wav') && !git(d, 'ls-files').includes('Pack/k.mp3'));
  fs.mkdirSync(path.join(d, 'Catalogue/Sons/B'), { recursive: true }); fs.writeFileSync(path.join(d, 'Catalogue/Sons/B/nouveau.wav'), 'a'); // non suivi
  const r = V.verifier(d);
  assert.deepStrictEqual([r.fichiers, r.ok, r.problemes], [1, 1, 0]);
  assert.ok(!V.estAudioCatalogue('Catalogue/Sons/X/Pack/y.wav') && V.estAudioCatalogue('Catalogue/Sons/Package/y.wav') && !V.estAudioCatalogue('Catalogue/Sons/A/y.txt'));
});
cas('rapport : totaux en tête, problèmes par article, non confirmées à part ; jamais plus de 30 lignes', () => {
  const f = {};
  for (let i = 0; i < 40; i++) f['Catalogue/Sons/Sans/A' + i + '/s.wav'] = 'a';
  for (let i = 0; i < 10; i++) { f['Catalogue/Musique/Vieux' + i + '/fiche.json'] = fiche('à vérifier'); f['Catalogue/Musique/Vieux' + i + '/m.mp3'] = 'a'; }
  const L = V.rapport(V.verifier(depot(f)));
  assert.ok(L.length <= 30, L.length + ' lignes');
  assert.match(L[0], /50 fichier\(s\).*0 ok ; 10 non confirmée.*40 problème/);
  assert.ok(L.some(l => /^Non confirmées/.test(l)) && L.some(l => /… et \d+ autre\(s\) article\(s\)/.test(l)));
  const L2 = V.rapport(V.verifier(depot({ 'Catalogue/Sons/A/fiche.json': fiche('CC0'), 'Catalogue/Sons/A/a.wav': 'a' })));
  assert.deepStrictEqual(L2.length, 1);
});
cas('ligne de commande : code 0 (des « à vérifier » seulement), 1 (un problème), 2 (usage) ; --json', () => {
  const run = (...a) => spawnSync(process.execPath, [path.join(__dirname, 'verif-licences.js'), ...a], { encoding: 'utf8' });
  const d0 = depot({ 'Catalogue/Musique/V/fiche.json': fiche('à vérifier'), 'Catalogue/Musique/V/m.mp3': 'a', 'Catalogue/Sons/A/fiche.json': fiche('CC0'), 'Catalogue/Sons/A/a.wav': 'a' });
  const s0 = run('--racine', d0); assert.strictEqual(s0.status, 0, s0.stdout + s0.stderr); assert.match(s0.stdout, /1 non confirmée/);
  const d1 = depot({ 'Catalogue/Sons/A/a.wav': 'a' });
  const s1 = run('--racine', d1); assert.strictEqual(s1.status, 1); assert.match(s1.stdout, /Catalogue\/Sons\/A : 1 fichier\(s\) ; aucune fiche\.json/);
  const j = JSON.parse(run('--racine', d1, '--json').stdout); assert.strictEqual(j.problemes, 1);
  assert.strictEqual(run('--bidon').status, 2); assert.strictEqual(run('--racine').status, 2);
  assert.strictEqual(run('--racine', path.join(DIR, 'nexiste-pas')).status, 2);
});

fs.rmSync(DIR, { recursive: true, force: true });
console.log('\n' + ok + ' cas, tous passés.');

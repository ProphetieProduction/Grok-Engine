// Test (T-000654) : l'observateur ignore les dossiers de preuves (test-kit-reports, .cap-tmp, donnees/_w<n>) : aucun conflit « hors-arborescence »
// pour eux, alors qu'un vrai intrus en fait toujours un. Observateur pur : le test vérifie aussi que rien n'est déplacé ni effacé.
// Tout est dans %TEMP% (racine, photo, base, rapport) ; instance d'essai (ACCUEIL_ESSAI=1) : rien n'est publié.
//   node Outils/Workshop/accueil/test-observateur-preuves.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const net = require('net');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const T = fs.mkdtempSync(path.join(os.tmpdir(), 'test-preuves-'));
const portLibre = () => new Promise(ok => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const dodo = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const RAC = path.join(T, 'racine'), BAB = path.join(T, 'donnees');
  const preuves = ['jeu/test-kit-reports/20261128-142146_captures', 'jeu/test-kit-reports/etats-p112b', 'racine-tkr/test-kit-reports', '.cap-tmp', 'Outils/Workshop/donnees/_w014'];
  for (const d of ['connu', 'intrus', 'jeu', 'racine-tkr', 'Outils/Workshop/donnees', ...preuves]) fs.mkdirSync(path.join(RAC, d), { recursive: true });
  fs.writeFileSync(path.join(RAC, 'jeu/test-kit-reports/etats-p112b/rapport.txt'), 'preuve');
  fs.mkdirSync(BAB, { recursive: true });
  const photo = path.join(T, 'arborescence.json');
  fs.writeFileSync(photo, JSON.stringify({ format: 1, titre: 'photo d\'essai', racine: RAC, exclus: [], regle: 'Structure figée.', dossiers: ['connu', 'jeu', 'racine-tkr', 'Outils', 'Outils/Workshop'] }));
  const port = await portLibre();
  const env = Object.assign({}, process.env, { WORKSHOP_PORT: String(port), ACCUEIL_ESSAI: '1', ACCUEIL_ARBORESCENCE: photo, ACCUEIL_CONFLITS: path.join(T, 'conflits.json'), ACCUEIL_PUBLIES: path.join(T, 'publies.json'),
    ACCUEIL_WEBHOOK: path.join(T, 'absent.json'), ACCUEIL_PASSES: '', ACCUEIL_POKES: path.join(T, 'pokes.jsonl'), ACCUEIL_POKE_WEBHOOK: path.join(T, 'absent2.json'), ACCUEIL_SANS_GARDIEN: '1', GROK_DONNEES: BAB,
    GROK_TACHES_DB: path.join(T, 'taches.db'), GROK_TACHES_EXPORT: path.join(T, 'export.json'), GROK_CLASSEUR_DB: path.join(T, 'classeur.db'), GROK_CLASSEUR_EXPORT: path.join(T, 'classeur-export.json'), GROK_TACHES_SANS_MD: '1' });
  const srv = spawn(process.execPath, ['serveur.js'], { cwd: __dirname, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let sortie = ''; srv.stdout.on('data', x => sortie += x); srv.stderr.on('data', x => sortie += x);
  try {
    let pret = false;
    for (let i = 0; i < 60 && !pret; i++) { await dodo(500); pret = await new Promise(r => http.get({ host: '127.0.0.1', port, path: '/api/ping' }, x => { x.resume(); r(x.statusCode === 200); }).on('error', () => r(false))); }
    assert.ok(pret, "l'instance ne répond pas : " + sortie);
    let C = null;
    for (let i = 0; i < 30 && !(C && C.conflits.some(c => /intrus/.test(c.chemin))); i++) { await dodo(400); try { C = JSON.parse(fs.readFileSync(env.ACCUEIL_CONFLITS, 'utf8')); } catch (e) { C = null; } }
    assert.ok(C && C.conflits.some(c => c.type === 'hors-arborescence' && c.chemin === 'intrus'), 'le vrai intrus doit rester un conflit : ' + JSON.stringify(C && C.conflits.map(c => c.chemin)));
    const chemins = C.conflits.map(c => c.chemin);
    for (const p of ['test-kit-reports', '.cap-tmp', '_w014']) assert.ok(!chemins.some(c => c.includes(p)), 'dossier de preuves « ' + p + ' » signalé : ' + JSON.stringify(chemins));
    console.log('ok   dossiers de preuves (test-kit-reports à toute profondeur, .cap-tmp, donnees/_w014) : aucun conflit ; le vrai intrus reste un conflit');
    for (const p of preuves) assert.ok(fs.existsSync(path.join(RAC, p)), 'observateur pur : ' + p + ' doit rester intact');
    assert.strictEqual(fs.readFileSync(path.join(RAC, 'jeu/test-kit-reports/etats-p112b/rapport.txt'), 'utf8'), 'preuve');
    console.log('ok   observateur pur : rien n\'est déplacé, renommé ni effacé');
    // un dossier de preuves créé PENDANT l'observation (fs.watch) n'ouvre pas non plus de conflit
    fs.mkdirSync(path.join(RAC, 'jeu/test-kit-reports/nouveau-essai/captures'), { recursive: true }); fs.mkdirSync(path.join(RAC, 'nouveau-intrus'));
    let C2 = null; for (let i = 0; i < 30 && !(C2 && C2.conflits.some(c => c.chemin === 'nouveau-intrus')); i++) { await dodo(400); try { C2 = JSON.parse(fs.readFileSync(env.ACCUEIL_CONFLITS, 'utf8')); } catch (e) { C2 = null; } }
    assert.ok(C2 && C2.conflits.some(c => c.chemin === 'nouveau-intrus'), 'un nouveau dossier ordinaire doit toujours être signalé');
    assert.ok(!C2.conflits.some(c => /nouveau-essai/.test(c.chemin)), 'un nouveau dossier de preuves ne doit pas être signalé : ' + JSON.stringify(C2.conflits.map(c => c.chemin)));
    console.log('ok   dossier de preuves créé pendant l\'observation : ignoré ; dossier ordinaire créé en même temps : signalé');
    console.log('test-observateur-preuves : OK (3 cas)');
  } finally { try { srv.kill(); } catch (e) { /* fermé */ } try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) { /* tant pis */ } }
})().catch(e => { console.error('ÉCHEC :', e); process.exit(1); });
// Test : un dossier nouveau sous une collection déjà sur la photo (niveau 3 et plus) n'est pas un conflit « hors-arborescence ».
// Seul le plus haut dossier nouveau d'une branche compte, et seulement au niveau 1 ou 2. « Team Backup » (archives zip) est ignoré.
// Tout est dans %TEMP% (racine, photo, base, rapport) ; instance d'essai (ACCUEIL_ESSAI=1) : rien n'est publié. Jamais la vraie photo.
//   node Outils/Workshop/accueil/test-observateur-collections.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const net = require('net');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const T = fs.mkdtempSync(path.join(os.tmpdir(), 'test-collections-'));
const portLibre = () => new Promise(ok => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const dodo = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const RAC = path.join(T, 'racine'), BAB = path.join(T, 'donnees');
  const dossiers = [
    'connu',
    'Catalogue/Garde-robe/Coiffures',
    'Catalogue/Garde-robe/Coiffures/mustache_essai/sous',
    'NouveauSommet/sous',
    'Outils/NouveauTruc/sous/encore',
    'Team Backup',
  ];
  for (const d of dossiers) fs.mkdirSync(path.join(RAC, d), { recursive: true });
  fs.writeFileSync(path.join(RAC, 'Catalogue/Garde-robe/Coiffures/mustache_essai/fiche.txt'), 'asset');
  fs.writeFileSync(path.join(RAC, 'Catalogue/Garde-robe/Coiffures/mustache_essai/sous/extra.txt'), 'asset');
  fs.writeFileSync(path.join(RAC, 'NouveauSommet/lire.txt'), 'x');
  fs.writeFileSync(path.join(RAC, 'NouveauSommet/sous/encore.txt'), 'x');
  fs.writeFileSync(path.join(RAC, 'Outils/NouveauTruc/lire.txt'), 'x');
  fs.writeFileSync(path.join(RAC, 'Outils/NouveauTruc/sous/encore/plus.txt'), 'x');
  fs.writeFileSync(path.join(RAC, 'Team Backup/sauvegarde.zip'), 'PK');
  fs.mkdirSync(BAB, { recursive: true });
  const photo = path.join(T, 'arborescence.json');
  fs.writeFileSync(photo, JSON.stringify({
    format: 1, titre: 'photo d\'essai', racine: RAC, exclus: [], regle: 'Structure figée.',
    dossiers: ['connu', 'Catalogue', 'Catalogue/Garde-robe', 'Catalogue/Garde-robe/Coiffures', 'Outils'],
  }));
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
    const hors = C => (C && C.conflits || []).filter(c => c.type === 'hors-arborescence').map(c => c.chemin);
    let C = null, chemins = [];
    for (let i = 0; i < 30 && !(chemins.includes('NouveauSommet') && chemins.includes('Outils/NouveauTruc')); i++) {
      await dodo(400);
      try { C = JSON.parse(fs.readFileSync(env.ACCUEIL_CONFLITS, 'utf8')); chemins = hors(C); } catch (e) { C = null; chemins = []; }
    }
    assert.ok(C, 'rapport de conflits absent : ' + sortie);
    assert.ok(!chemins.some(c => c === 'Catalogue/Garde-robe/Coiffures/mustache_essai' || c.startsWith('Catalogue/Garde-robe/Coiffures/mustache_essai/')), 'un dossier nouveau au niveau 4 (avec fichiers) ne doit pas être un conflit : ' + JSON.stringify(chemins));
    assert.deepStrictEqual(chemins.filter(c => c === 'NouveauSommet').length, 1, 'le dossier de premier niveau doit donner un seul conflit : ' + JSON.stringify(chemins));
    assert.deepStrictEqual(chemins.filter(c => c === 'Outils/NouveauTruc').length, 1, 'le dossier de deuxième niveau doit donner un seul conflit, au bon chemin : ' + JSON.stringify(chemins));
    assert.ok(!chemins.some(c => c.startsWith('NouveauSommet/') || c.startsWith('Outils/NouveauTruc/')), 'les sous-dossiers ne doivent pas ouvrir un second conflit : ' + JSON.stringify(chemins));
    assert.deepStrictEqual(chemins.slice().sort(), ['NouveauSommet', 'Outils/NouveauTruc'], 'seuls les deux dossiers nouveaux de niveau 1 et 2 : ' + JSON.stringify(chemins));
    console.log('ok   niveau 4 sous une collection de la photo : aucun conflit, même avec des fichiers');
    console.log('ok   niveau 1 (NouveauSommet) et niveau 2 (Outils/NouveauTruc) : un conflit chacun, une seule fois malgré les sous-dossiers');
    assert.ok(!chemins.some(c => c === 'Team Backup' || c.startsWith('Team Backup/')), 'Team Backup et son zip ne doivent pas être un conflit : ' + JSON.stringify(chemins));
    assert.ok(fs.existsSync(path.join(RAC, 'Team Backup/sauvegarde.zip')), 'observateur pur : le zip de Team Backup doit rester intact');
    console.log('ok   Team Backup avec un .zip : aucun conflit');
    console.log('test-observateur-collections : OK (3 cas)');
  } finally { try { srv.kill(); } catch (e) { /* fermé */ } try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) { /* tant pis */ } }
})().catch(e => { console.error('ÉCHEC :', e); process.exit(1); });

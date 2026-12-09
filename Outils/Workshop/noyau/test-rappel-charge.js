// Test du rappel au chargé de projet (plan béton P3.3) : quand des tâches de son projet finissent, la base l'annonce au chargé au
// tic suivant, en un seul message, une seule fois, jamais au propriétaire. Deux listes : prouvées (déjà validées) et à juger.
// Le chargé valide ou refuse avec la raison ; refusée, la tâche redevient à faire et la base la redonne.
// Base, dépôt git et webhooks TEMPORAIRES ; faux envoi (definirEnvoi) : jamais la vraie base, jamais un vrai envoi.
//   node Outils/Workshop/noyau/test-rappel-charge.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { execFileSync } = require('child_process');

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rappel-charge-'));
const DEPOT = path.join(DIR, 'depot'), SANS_GIT = path.join(DIR, 'sans-git'), WH = path.join(DIR, 'webhooks');
for (const d of [DEPOT, SANS_GIT, WH]) fs.mkdirSync(d);
for (const k of ['GROK_TACHES_EXPORT', 'GROK_REVEILS', 'GROK_REVEILS_JOURNAL', 'GROK_RACINE']) delete process.env[k];
Object.assign(process.env, { GROK_TACHES_DB: path.join(DIR, 'taches.db'), GROK_DONNEES: DIR, GROK_WEBHOOKS: WH, GROK_TACHES_SANS_MD: '1', GROK_TACHES_SANS_EXPORT: '1',
  GROK_TACHES_GIT: '1', GROK_DEPOTS: JSON.stringify({ 'grok-engine': DEPOT, utl: SANS_GIT }) });
for (const b of ['dev', 'chef', 'chef-utl']) fs.writeFileSync(path.join(WH, b + '.json'), JSON.stringify({ url: 'http://127.0.0.1:9/essai', cle: 'cle-essai' }));

const T = require('./taches.js'), G = require('./genie.js');
assert.ok(path.resolve(T.fichierBase()).startsWith(path.resolve(DIR)), 'base d\'essai seulement');
const recus = [];
G.definirEnvoi(({ bot, corps }) => { recus.push({ bot, corps }); return 200; });
G.ecrireVitesse('normale', { par: 'essai' });
G.ecrireBot('dev', {});
G.ecrireBot('chef', { role: 'charge:grok-engine' });
G.ecrireBot('chef-utl', { role: 'charge:utl' });

const git = (...a) => execFileSync('git', ['-C', DEPOT, '-c', 'user.name=Essai', '-c', 'user.email=essai@example.com', ...a], { encoding: 'utf8', windowsHide: true });
git('init', '-q'); fs.writeFileSync(path.join(DEPOT, 'a.txt'), '0'); git('add', '.'); git('commit', '-q', '-m', 'avant');
let k = 0; const commit = id => { fs.writeFileSync(path.join(DEPOT, 'a.txt'), String(++k)); git('add', '.'); git('commit', '-q', '-m', 'travail ' + id); };
const dodo = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const code = (fn, c) => { try { fn(); } catch (e) { assert.strictEqual(e.code_sortie, c, e.message); return e; } assert.fail('aurait dû échouer'); };
const nouvelle = (titre, o) => T.ajouter(Object.assign({ projet: 'grok-engine', titre, demandeur: 'steve', source: 'chat' }, o || {}));
const etat = id => T.voir(id).tache.etat;
const rappels = L => L.filter(x => x.etat === 'rappele');
const annonces = id => T.voir(id).historique.filter(h => h.action === 'annoncer').length;
// Le développeur reçoit la tâche par l'horloge, commite en citant l'id, puis finit.
async function faire(id) {
  const L = await G.tic();
  assert.ok(L.some(x => x.etat === 'envoye' && x.bot === 'dev' && x.tache === id), 'dev reçoit ' + id + ' : ' + JSON.stringify(L.map(x => x.etat + ' ' + x.bot + ' ' + (x.tache || ''))));
  dodo(1100); commit(id);
  return G.finir(id, { qui: 'dev', note: 'fait : ' + id });
}

let ok = 0;
const cas = async (nom, f) => { await f(); ok++; console.log('ok   ' + nom); };

(async () => {
  try {
    let aJuger, prouvee;
    await cas('une tâche finie et une tâche prouvée : au tic suivant, UN message au chargé, deux listes, rien au propriétaire', async () => {
      aJuger = nouvelle('Écran des réglages');
      prouvee = nouvelle('Fonction testée', { preuve: T.lirePreuve({ verifier: 'node -e "process.exit(0)"' }) });
      for (const t of [aJuger, prouvee]) { T.changer(t.id, 'prendre', 'dev', '', { attribuer: true }); dodo(1100); commit(t.id); G.finir(t.id, { qui: 'dev', note: 'fait' }); }
      assert.strictEqual(etat(aJuger.id), 'finie');
      assert.strictEqual(etat(prouvee.id), 'validee', 'la vérification a passé : la base l\'a validée');
      recus.length = 0;
      const L = await G.tic();
      assert.deepStrictEqual(rappels(L).map(x => x.bot), ['chef']);
      assert.deepStrictEqual(recus.map(r => r.bot), ['chef'], 'un seul message, au chargé du projet');
      const c = recus[0].corps;
      assert.deepStrictEqual(c.rappel, { prouvees: [prouvee.id], a_juger: [aJuger.id], etapes_fermees: [] });
      assert.match(c.message, /Prouvées[\s\S]*Fonction testée[\s\S]*À juger[\s\S]*Écran des réglages/);
      assert.match(c.message, new RegExp('taches\\.js valider <id> --qui chef'));
      assert.match(c.message, /refuser <id> --qui chef "raison"/);
      assert.strictEqual(annonces(aJuger.id), 1); assert.strictEqual(annonces(prouvee.id), 1);
    });
    await cas('jamais deux fois : le tic suivant n\'envoie rien', async () => {
      recus.length = 0;
      assert.deepStrictEqual(rappels(await G.tic()), []); assert.deepStrictEqual(recus, []);
    });
    await cas('juger : ni le bot qui l\'a faite, ni le chargé d\'un autre projet ; refuser demande une raison', async () => {
      code(() => T.changer(aJuger.id, 'valider', 'dev'), 4);
      code(() => T.changer(aJuger.id, 'refuser', 'dev', 'non'), 4);
      code(() => T.changer(aJuger.id, 'valider', 'chef-utl'), 4);
      code(() => T.changer(aJuger.id, 'refuser', 'chef'), 2);
      assert.strictEqual(etat(aJuger.id), 'finie');
    });
    await cas('refusée : elle redevient à faire avec sa raison, la base la redonne au développeur ; refinie, elle est annoncée une fois de plus', async () => {
      const r = T.changer(aJuger.id, 'refuser', 'chef', 'Le bouton Retour manque');
      assert.strictEqual(r.etat, 'envoyee'); assert.strictEqual(r.note, 'Le bouton Retour manque');
      recus.length = 0;
      await faire(aJuger.id);
      assert.match(recus.find(x => x.bot === 'dev').corps.message, /Refusée la dernière fois, avec cette raison : Le bouton Retour manque/);
      recus.length = 0;
      const L = await G.tic();
      assert.deepStrictEqual(rappels(L).map(x => x.taches), [[aJuger.id]]);
      assert.deepStrictEqual(recus[0].corps.rappel, { prouvees: [], a_juger: [aJuger.id], etapes_fermees: [] });
      assert.strictEqual(annonces(aJuger.id), 2);
      assert.strictEqual(T.changer(aJuger.id, 'valider', 'chef').etat, 'validee');
    });
    await cas('le propriétaire juge aussi ; une tâche finie par le propriétaire n\'est pas annoncée', async () => {
      const s = nouvelle('Faite par Steve'); T.changer(s.id, 'finir', 'steve', 'ok');
      recus.length = 0;
      assert.deepStrictEqual(rappels(await G.tic()), []);
      assert.strictEqual(T.changer(s.id, 'valider', 'steve').etat, 'validee');
    });
    await cas('chaque chargé reçoit son projet seulement ; en pause, personne n\'est rappelé', async () => {
      const u = T.ajouter({ projet: 'utl', titre: 'Tâche UTL', demandeur: 'steve', source: 'chat' }); // utl : dossier sans git, rien à commiter
      T.changer(u.id, 'prendre', 'dev', '', { attribuer: true }); G.finir(u.id, { qui: 'dev', note: 'fait' });
      const v = nouvelle('Finie avant la pause');
      T.changer(v.id, 'prendre', 'dev', '', { attribuer: true }); dodo(1100); commit(v.id); G.finir(v.id, { qui: 'dev', note: 'fait' });
      const w = T.ajouter({ projet: 'utl', titre: 'Finie par le Workshop', demandeur: 'steve', source: 'chat' });
      T.changer(w.id, 'finir', 'atelier', 'fini à la main'); // au nom du propriétaire : pas annoncée
      G.ecrireVitesse('pause', { par: 'essai' });
      recus.length = 0;
      assert.deepStrictEqual(rappels(await G.tic()), [], 'pause : aucun rappel');
      G.ecrireVitesse('normale', { par: 'essai' });
      const L = await G.tic();
      assert.deepStrictEqual(rappels(L).map(x => x.bot + ' ' + x.taches.join(',')).sort(), ['chef ' + v.id, 'chef-utl ' + u.id]);
    });
    await cas('genie.js tour : le rappel est simulé, rien n\'est écrit', async () => {
      const w = nouvelle('Vue en simulation');
      T.changer(w.id, 'prendre', 'dev', '', { attribuer: true }); dodo(1100); commit(w.id); G.finir(w.id, { qui: 'dev', note: 'fait' });
      const L = await G.tour();
      const x = L.find(r => r.rappel);
      assert.ok(x && x.etat === 'a-sec' && x.bot === 'chef' && x.taches.includes(w.id));
      assert.strictEqual(annonces(w.id), 0);
      recus.length = 0;
      await G.tic(); assert.strictEqual(annonces(w.id), 1);
    });
    console.log(ok + ' cas, tous passés.');
  } catch (e) {
    console.error('ÉCHEC : ' + (e && e.stack || e));
    process.exitCode = 1;
  } finally {
    try { T.fermer(); } catch (e) { /* rien */ }
    try { fs.rmSync(DIR, { recursive: true, force: true }); } catch (e) { /* Windows : un fichier encore tenu */ }
  }
})();

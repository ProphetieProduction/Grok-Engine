// Test de verif-profils.js : dossier TEMPORAIRE, aucun vrai profil lu, aucun fichier du dépôt modifié.  node Outils/Workshop/noyau/test-verif-profils.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { spawnSync } = require('child_process');
const V = path.join(__dirname, 'verif-profils.js');
const { chargerGabarit, cheminGabarit, generer } = require(V);
const R = fs.mkdtempSync(path.join(os.tmpdir(), 'profils-'));
// Racine d'essai : son gabarit est un texte neutre écrit ici (le vrai gabarit de l'installation n'est jamais lu).
const RACINE = path.join(R, 'racine'); fs.mkdirSync(path.join(RACINE, 'Sources', 'Gabarits_Maitre'), { recursive: true });
fs.writeFileSync(path.join(RACINE, 'Sources', 'Gabarits_Maitre', 'gabarit-profils.txt'), "# Gabarit d'essai (neutre) du bloc commun des profils : [bloc] = texte canonique ; [bot:bloc] = écart documenté ; « (aucun) » = pas ce bloc.\n\n[garde-fous]\nGarde-fous :\n- Avant un palier ou une demande floue, tu reformules en deux lignes le but et ton plan, puis tu pars. Pas de palier lancé sur un malentendu.\n- Quelle source gagne : une décision validée par le propriétaire, puis les Wiki_* (lecture seule, seul le propriétaire valide une entrée), puis la wishlist, puis le chat.\n\n[genie]\nQuand Genie te réveille avec une tâche, fais-la, puis signale-la finie ou bloquée avec `node Outils/Workshop/noyau/genie.js finir <id>` (ou `bloquer <id> --raison \"...\"`).\n\n[regle]\nUne règle du propriétaire dite une fois reste la règle. Une phrase passagère qui la contredit (ou un mot dit dans l'autre langue) ne la remplace pas : si ça change vraiment le travail, je pose la question à le propriétaire dans la liste de tâches au lieu d'inventer une nouvelle règle.\n\n[noms]\nNoms : dossiers et répertoires de travail en français (le code et le contenu du jeu restent en anglais) ; avant d'en créer un, je vérifie le lexique du projet.\n\n[charlie:garde-fous]\nGarde-fous :\n- Avant une tâche floue, reformule ; sources prioritaires = décisions du propriétaire > Wiki_* > wishlist > chat.\n\n[charlie:genie]\n(aucun)\n\n[charlie:regle]\nUne règle du propriétaire dite une fois reste la règle. Une phrase passagère qui la contredit (ou un mot dit dans l'autre langue) ne la remplace pas : si ça change vraiment le travail, je demande une clarification à le propriétaire au lieu d'inventer une nouvelle règle.\n\n[echo:garde-fous]\nGarde-fous :\n- Tu reformules avant un gros chantier.\n- Les sources gagnent dans le même ordre que pour l'équipe : ce que le propriétaire a validé, les Wiki_* (lecture seule), la wishlist, puis le chat.\n\n[india:garde-fous]\nGarde-fous :\n- Tu reformules avant un gros chantier.\n- Les sources gagnent dans cet ordre : ce que le propriétaire a validé, les Wiki_* (en lecture seule pour toi), la wishlist, puis le chat.\n");
const g = chargerGabarit(cheminGabarit(RACINE));
const cli = (...args) => spawnSync(process.execPath, [V, '--racine', RACINE, ...args], { encoding: 'utf8' });
const profil = (bot, bloc) => 'Tu es ' + bot + '. Texte métier propre au bot.\n\n' + bloc + '\nFin du profil.\n';
const ecrire = (nom, t) => { const d = fs.mkdtempSync(path.join(R, 'p-')); const f = path.join(d, nom); fs.writeFileSync(f, t); return f; };
const verif = f => { const r = cli('--json', f); return { code: r.status, ...JSON.parse(r.stdout) }; };


const C = g.canon, J = g.ecarts.echo, K = g.ecarts.charlie;
const alpha = generer(g, 'alpha');
const charlie = generer(g, 'charlie');
const echo = generer(g, 'echo');
const ancienReveil = 'Réveil : je lance `node Outils/Workshop/noyau/taches.js ' + 'prochaine alpha`. Le détail est dans Regles\\' + 'RYTHME.md.';

let ok = 0; const cas = (n, f) => { f(); ok++; console.log('ok   ' + n); };

cas('alpha standard (Garde-fous, phrase Genie, règle, Noms) passe (code 0)', () => { const r = verif(ecrire('alpha.txt', profil('alpha', alpha))); assert.strictEqual(r.code, 0); assert.strictEqual(r.vus, 1); assert.deepStrictEqual(r.ecarts, []); });
cas('kilo : en CRLF avec BOM', () => { const r = verif(ecrire('kilo.txt', '﻿' + profil('kilo', generer(g, 'kilo')).replace(/\n/g, '\r\n'))); assert.strictEqual(r.code, 0, JSON.stringify(r.ecarts)); });
cas('alpha sans la phrase Genie passe (facultative)', () => { const r = verif(ecrire('alpha.txt', profil('alpha', alpha.replace(C.genie, '')))); assert.strictEqual(r.code, 0, JSON.stringify(r.ecarts)); });
cas('alpha avec une phrase Genie altérée échoue (dérive)', () => { const r = verif(ecrire('alpha.txt', profil('alpha', alpha.replace('fais-la, puis', 'fais-la vite, puis')))); assert.strictEqual(r.code, 1); assert.deepStrictEqual(r.ecarts.map(e => [e.bloc, e.type]), [['genie', 'derive']]); });
cas('alpha avec l\'ancien Réveil (prochaine, RYTHME.md) échoue (interdit)', () => { const r = verif(ecrire('alpha.txt', profil('alpha', alpha + '\n' + ancienReveil))); assert.strictEqual(r.code, 1); assert.deepStrictEqual(r.ecarts.map(e => [e.bloc, e.type]), [['interdit', 'interdit'], ['interdit', 'interdit']]); });
cas('alpha qui parle de la vitesse de l\'équipe échoue (interdit)', () => { const r = verif(ecrire('alpha.txt', profil('alpha', alpha + '\nJe suis la vitesse de l\'équipe.'))); assert.strictEqual(r.code, 1); assert.deepStrictEqual(r.ecarts.map(e => e.type), ['interdit']); });
cas('alpha qui nomme un état de la vitesse échoue (interdit)', () => { const r = verif(ecrire('alpha.txt', profil('alpha', alpha + '\nEn mode Ironman je me clone.'))); assert.strictEqual(r.code, 1); assert.deepStrictEqual(r.ecarts.map(e => e.type), ['interdit']); });
cas('alpha sans Noms échoue (manquant)', () => { const r = verif(ecrire('alpha.txt', profil('alpha', alpha.replace(C.noms, '')))); assert.strictEqual(r.code, 1); assert.deepStrictEqual(r.ecarts.map(e => [e.bloc, e.type]), [['noms', 'manquant']]); });
cas('alpha avec un Garde-fous modifié échoue (dérive)', () => { const r = verif(ecrire('alpha.txt', profil('alpha', alpha.replace('en deux lignes', 'en trois lignes')))); assert.strictEqual(r.code, 1); assert.deepStrictEqual(r.ecarts.map(e => [e.bloc, e.type]), [['garde-fous', 'derive']]); });
cas('alpha avec le Garde-fous de Echo échoue (emprunté)', () => { const r = verif(ecrire('alpha.txt', profil('alpha', alpha.replace(C['garde-fous'], J['garde-fous'])))); assert.strictEqual(r.code, 1); assert.deepStrictEqual(r.ecarts.map(e => [e.bloc, e.type]), [['garde-fous', 'emprunte']]); });
cas('charlie avec ses écarts documentés, sans phrase Genie, passe', () => { const r = verif(ecrire('charlie.txt', profil('charlie', charlie))); assert.strictEqual(r.code, 0, JSON.stringify(r.ecarts)); });
cas('charlie qui gagne la phrase Genie échoue (interdit)', () => { const r = verif(ecrire('charlie.txt', profil('charlie', charlie + '\n' + C.genie))); assert.strictEqual(r.code, 1); assert.deepStrictEqual(r.ecarts.map(e => [e.bloc, e.type]), [['genie', 'interdit']]); });
cas('charlie avec un écart altéré échoue', () => { const r = verif(ecrire('charlie.txt', profil('charlie', charlie.replace('demande une clarification', 'demande une précision')))); assert.strictEqual(r.code, 1); assert.deepStrictEqual(r.ecarts.map(e => [e.bloc, e.type]), [['regle', 'derive']]); });
cas('charlie avec la règle canonique à la place de son écart échoue', () => { const r = verif(ecrire('charlie.txt', profil('charlie', charlie.replace(K.regle, C.regle)))); assert.strictEqual(r.code, 1); assert.deepStrictEqual(r.ecarts.map(e => [e.bloc, e.type]), [['regle', 'emprunte']]); });
cas('echo avec son Garde-fous documenté passe', () => { const r = verif(ecrire('echo.txt', profil('echo', echo))); assert.strictEqual(r.code, 0, JSON.stringify(r.ecarts)); });
cas('india avec son Garde-fous documenté passe ; avec le canonique, échoue', () => {
  const s = generer(g, 'india');
  assert.strictEqual(verif(ecrire('india.txt', profil('india', s))).code, 0);
  assert.strictEqual(verif(ecrire('india.txt', profil('india', s.replace(g.ecarts.india['garde-fous'], C['garde-fous'])))).code, 1);
});
cas('dossier : seuls les .txt, non récursif ; un écart suffit pour le code 1', () => {
  const d = fs.mkdtempSync(path.join(R, 'd-'));
  fs.writeFileSync(path.join(d, 'alpha.txt'), profil('alpha', alpha));
  fs.writeFileSync(path.join(d, 'vide.txt'), 'rien');
  fs.writeFileSync(path.join(d, 'notes.md'), 'ignoré');
  fs.mkdirSync(path.join(d, 'sous')); fs.writeFileSync(path.join(d, 'sous', 'x.txt'), 'ignoré');
  const r = verif(d); assert.strictEqual(r.code, 1); assert.strictEqual(r.vus, 2);
  assert.ok(r.ecarts.every(e => e.bot === 'vide')); assert.strictEqual(r.ecarts.length, 3);
});
cas('--generer alpha : la phrase Genie, sans ancien Réveil', () => { const r = cli('--generer', 'alpha'); assert.strictEqual(r.status, 0); assert.ok(r.stdout.includes('genie.js finir <id>')); assert.ok(!/taches\.js|RYTHME/.test(r.stdout)); for (const b of ['garde-fous', 'genie', 'regle', 'noms']) assert.ok(r.stdout.includes(C[b])); });
cas('--generer charlie : pas de phrase Genie, écarts documentés', () => { const r = cli('--generer', 'charlie'); assert.strictEqual(r.status, 0); assert.ok(!/Genie/.test(r.stdout)); assert.ok(r.stdout.includes(K['garde-fous'])); assert.ok(r.stdout.includes(K.regle)); assert.ok(!r.stdout.includes(C.regle)); assert.ok(r.stdout.includes(C.noms)); });
cas('--racine : lit le gabarit sous <racine>/Sources/Gabarits_Maitre', () => {
  const rac = fs.mkdtempSync(path.join(R, 'rac-')); const n = path.join(rac, 'Sources', 'Gabarits_Maitre'); fs.mkdirSync(n, { recursive: true });
  fs.writeFileSync(path.join(n, 'gabarit-profils.txt'), '# essai\n[garde-fous]\nGF\n[genie]\nG\n[regle]\nRG\n[noms]\nN\n');
  const r = cli('--racine', rac, '--generer', 'x'); assert.strictEqual(r.status, 0); assert.strictEqual(r.stdout, 'GF\n\nG\n\nRG\n\nN\n');
});
cas('sans argument : usage, code 2', () => { const r = cli(); assert.strictEqual(r.status, 2); assert.ok(/usage/i.test(r.stderr + r.stdout)); });
cas('les profils écrits ne sont pas modifiés (lecture seule)', () => { const t = profil('alpha', alpha); const f = ecrire('alpha.txt', t); cli(f); assert.strictEqual(fs.readFileSync(f, 'utf8'), t); });

fs.rmSync(R, { recursive: true, force: true });
console.log('\n' + ok + ' cas, tous passés.');

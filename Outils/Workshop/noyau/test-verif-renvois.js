// Test de verif-renvois.js : dossier TEMPORAIRE, aucun vrai fichier lu.  node Outils/Workshop/noyau/test-verif-renvois.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { verifier } = require('./verif-renvois.js');
const R = fs.mkdtempSync(path.join(os.tmpdir(), 'renvois-'));
const ecrire = (p, t) => { fs.mkdirSync(path.dirname(path.join(R, p)), { recursive: true }); fs.writeFileSync(path.join(R, p), t); };
ecrire('Regles/REGLES-GROK-ENGINE.md', '| Date | Règle |\n|---|---|\n| 2026-11-20 ; complétée le 2026-12-03 | Cycle |\n');
ecrire('Outils/Workshop/noyau/taches.js', ''); ecrire('Jeux/Space Junker/OUTILS.md', '');
ecrire('doc.md', [
  'Voir `Outils/Workshop/noyau/taches.js` et Regles\\REGLES-GROK-ENGINE.md.',
  'Recette : `Outils/Workshop/noyau/absent.ps1`.',
  'Notes : `Jeux/Space Junker/OUTILS.md` et `Jeux/Space Junker/ABSENT.md`.',
  'Gabarit : `Jeux/<jeu>/Docs/MECANISMES.md` (ignoré).',
  '~~Ancien : `Plugins/X`~~',
  'REGLES, ligne du 20 nov. ; ligne du 3 déc. ; ligne du 28 nov.',
].join('\n'));
let ok = 0; const cas = (n, f) => { f(); ok++; console.log('ok   ' + n); };
const r = verifier(R, [path.join(R, 'doc.md')]);
cas('un chemin qui existe passe, en / ou en \\', () => assert.ok(!r.morts.some(m => /taches\.js|REGLES-GROK/.test(m.renvoi))));
cas('un chemin absent est signalé avec sa ligne', () => assert.deepStrictEqual(r.morts.filter(m => m.type === 'chemin').map(m => [m.ligne, m.renvoi]), [[2, 'Outils/Workshop/noyau/absent.ps1'], [3, 'Jeux/Space Junker/ABSENT.md']]));
cas('chemin avec espace entre backticks : résolu en entier', () => assert.ok(!r.morts.some(m => m.renvoi === 'Jeux/Space' || m.renvoi.endsWith('OUTILS.md'))));
cas('gabarit (<jeu>) et texte barré ignorés', () => assert.ok(!r.morts.some(m => /Jeux\/<|Plugins/.test(m.renvoi))));
cas('« ligne du » : 20 nov. et 3 déc. (précision) existent, 28 nov. est signalé', () => assert.deepStrictEqual(r.morts.filter(m => m.type === 'ligne-regles').map(m => m.renvoi), ['ligne du 28 nov.']));
fs.rmSync(R, { recursive: true, force: true });
console.log('\n' + ok + ' cas, tous passés.');

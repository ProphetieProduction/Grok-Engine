// Vérification git à la fin d'une tâche de code. Appelée par taches.js (preparerFin).
//   - Le dépôt est celui du projet de la tâche : colonne depot_git de la table projects (noyau/projets.js)
//     (lecture seule : seulement « git log » et « git status »). Projet inconnu ou dossier sans .git : rien à vérifier.
//   - La preuve est un commit de n'importe quelle branche, fait depuis l'ouverture de la passe, dont le message cite l'id de la tâche.
//     Pas de push demandé : commit local seulement. Les fichiers non commités ne comptent pas : ce sont souvent ceux d'un autre bot.
//   - Une tâche sans code se finit sans commit seulement si le chargé du projet l'a marquée (taches.sans_code). Steve et le Workshop ne sont pas concernés.
//   - Base d'essai (GROK_TACHES_DB) : pas de vérification, sauf GROK_TACHES_GIT=1 ; GROK_DEPOTS = {"projet": "dossier"} remplace les dépôts (essais).
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// Dépôt d'un projet : la table projects (clé ou alias) ; GROK_DEPOTS = {"projet": "dossier"} la remplace (essais).
function depotDe(projet) {
  let d = null;
  if (process.env.GROK_DEPOTS) { let D = {}; try { D = JSON.parse(process.env.GROK_DEPOTS); } catch (e) { D = {}; } d = D[String(projet || '').toLowerCase()]; }
  else { const p = require('./projets.js').lire(null, projet); d = p && p.depot; }
  return d && fs.existsSync(path.join(d, '.git')) ? d : null;
}
// Faut-il vérifier ? Non pour une base d'essai (sauf GROK_TACHES_GIT=1).
const actif = () => !process.env.GROK_TACHES_DB || process.env.GROK_TACHES_GIT === '1';

// Commits de HEAD faits à partir de depuisMs (au plus 200 derniers) : [{ sha, ms, sujet }]. Lève une erreur si git échoue.
function commitsDepuis(depot, depuisMs) {
  const sortie = execFileSync('git', ['-C', depot, 'log', '--all', '-n', '200', '--format=%H%x09%ct%x09%s'], { encoding: 'utf8', windowsHide: true, timeout: 20000, maxBuffer: 1 << 22, stdio: ['ignore', 'pipe', 'pipe'] });
  const seuil = Math.floor(depuisMs / 1000);
  return sortie.split('\n').filter(Boolean).map(l => { const [sha, ct, ...s] = l.split('\t'); return { sha, ms: Number(ct) * 1000, sujet: s.join('\t') }; }).filter(c => Math.floor(c.ms / 1000) >= seuil);
}
// Fichiers modifiés ou nouveaux (non ignorés) dont l'heure de modification est postérieure à depuisMs et qui ne sont pas commités : [chemin].
// Une suppression n'a pas d'heure : elle n'est pas comptée (limite connue).
function nonCommitesDepuis(depot, depuisMs) {
  const sortie = execFileSync('git', ['-C', depot, 'status', '--porcelain', '-z', '--untracked-files=all'], { encoding: 'utf8', windowsHide: true, timeout: 20000, maxBuffer: 1 << 24, stdio: ['ignore', 'pipe', 'pipe'] });
  const e = sortie.split('\0'); const out = [];
  for (let i = 0; i < e.length; i++) {
    const l = e[i]; if (!l) continue;
    const st = l.slice(0, 2), p = l.slice(3);
    if (st[0] === 'R' || st[0] === 'C') i++; // -z : l'ancien nom suit
    let ms; try { ms = fs.statSync(path.join(depot, p)).mtimeMs; } catch (er) { continue; }
    if (ms >= depuisMs) out.push(p);
  }
  return out;
}
// -> { verifie: false, raison } | { verifie: true, depot, commits } ; { verifie: true, depot, commits: [] } = refus
function verifier(projet, depuisIso) {
  if (!actif()) return { verifie: false, raison: 'base d\'essai' };
  const depot = depotDe(projet);
  if (!depot) return { verifie: false, raison: 'aucun dépôt git connu pour le projet « ' + projet + ' »' };
  const ms = Date.parse(depuisIso);
  const depuis = Number.isFinite(ms) ? ms : 0;
  const commits = commitsDepuis(depot, depuis);
  return { verifie: true, depot, commits, sales: nonCommitesDepuis(depot, depuis), depuis: depuisIso };
}
function messageRefus(id, v) {
  return id + ' : « finir » refusé : aucun commit local dans ' + path.basename(v.depot) + ' depuis l\'ouverture de ta passe (' + v.depuis + ') ne cite ' + id + ' dans son message. '
    + 'Commite ton travail avec cet id dans le message (git commit, jamais de push), puis relance finir. '
    + 'Une tâche sans code se finit seulement si le chargé du projet l\'a marquée sans code.';
}
module.exports = { verifier, messageRefus, nonCommitesDepuis, depotDe, commitsDepuis, actif };
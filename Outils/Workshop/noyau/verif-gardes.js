// Gardes de « genie.js finir » (audit des instructions JAP-53, lot 1, 4 déc. 2026) : des consignes écrites que rien ne vérifiait deviennent un contrôle.
// Regarde ce qui a changé dans le dépôt depuis l'ouverture de la passe (même « depuis » que verif-commit.js : les commits de git log --all faits depuis
// cette heure, plus les fichiers modifiés ou nouveaux, non commités, dont l'heure de modification est postérieure). Ne lit que les lignes AJOUTÉES et
// les chemins touchés : ce qui existait avant n'est jamais signalé. Lecture seule. Appelée par taches.js (gardeCommit) quand verif-commit.js vérifie.
// Attribution (4 déc. 2026) : tous les commits sont signés du même auteur, donc un bot ne répond que des commits que son message lui attribue.
// git log --all sert seulement à DÉCOUVRIR les commits faits depuis la passe (les worktrees Grok Build vivent sur d'autres branches). taches.js donne
// l'id de la tâche, l'id de la passe et les AUTRES passes qui chevauchent la mienne (table passes). Chaque commit, dans cet ordre :
//   a) son message cite l'id de ma tâche ou de ma passe : à moi, vérifié ;
//   b) il cite l'id de la tâche ou de la passe d'une autre passe de la liste, ou le nom d'un autre bot entre parenthèses, « (nom-du-bot) » (noms lus
//      dans la table bots de taches.db, T-000760) : pas à moi, ignoré ;
//   c) il ne cite rien d'attribuable : à moi si aucune autre passe ne chevauche (le bot était seul) ; sinon NON ATTRIBUABLE : pas vérifié, pas
//      bloquant, compté (verifier() -> .nonAttribuables ; taches.js l'écrit dans la note de finir).
// Les fichiers non commités sont toujours vérifiés ; pendant des passes parallèles ils sont marqués non attribuables (attribue: false) et taches.js
// accepte alors --pas-a-moi, même pour un secret. Un secret dans un commit attribué reste sans issue. Limite connue : un commit sans id fait pendant
// des passes parallèles n'est pas vérifié ; d'où la consigne de citer l'id de la tâche dans chaque message de commit.
// Règles (et leurs sources) :
//   secret    : une ligne ajoutée porte une clé de forme connue (xai-, sk-, msy_, ghp_, github_pat_ + 20 caractères ou plus ; AKIA + 16 ;
//               un bloc de clé privée), une URL complète de webhook (Discord, Slack) ou une définition de la variable XAI_API_KEY avec une valeur.
//               Sources : Regles/DECISIONS.md, 16 nov. (clé API seulement dans Grok_Engine\.keys) ; Outils/Workshop/LISEZMOI.md (aucun secret dans les
//               données, les journaux ou le code) ; noyau/LISEZMOI.md (ne jamais copier une URL de webhook, une clé ou un jeton) ;
//               Outils/PERFORMANCE-OUTILS.md (ne pas définir XAI_API_KEY : elle facture des crédits API).
//               Une simple mention du nom, un gabarit (<…>, ..., xxxx) et les fichiers sous .keys/ ne comptent pas. Le secret n'est jamais affiché.
//               Aucune issue : il faut retirer la ligne (et du commit local) ; sauf un fichier non commité non attribuable (--pas-a-moi).
//   protege   : un fichier Wiki_* (hors Archives/, où le responsable des archives range des copies datées), sous Outils/Workshop/noyau/langue/ ou sous Outils/Workshop/TriCatalogue/
//               ajouté, modifié, renommé ou supprimé : refusé sauf go de Steve. Sous Mecanismes/ ou Regles/REGLES-GROK-ENGINE.md : refusé sauf le responsable des archives
//               ou go de Steve. Sources : Regles/DECISIONS.md, 15 et 20 nov. (Wiki_* en lecture seule ; seul le responsable des archives écrit dans Mecanismes/ et
//               REGLES-GROK-ENGINE.md) ; accueil/LISEZMOI.md (ne pas toucher à noyau/langue/, Outils/Workshop/TriCatalogue/, aux Wiki_*).
//   interdit  : un fichier ajouté (ou renommé) sous Tools/ ou Workshop/ à la racine (sans casse), ou sous Outils/<bot>/ (nom d'un bot de l'équipe, sans
//               casse ni accents ; liste lue dans la table bots de taches.db, le registre de Genie). Sources : Regles/LEXIQUE.md (jamais
//               de dossier Tools ni Workshop ; jamais Outils/<nom de bot>) ; Regles/DECISIONS.md, 20 nov. 18 h 21.
//   registre  : Regles/DECISIONS.md touché : dans un tableau dont l'en-tête commence par « | Date | », chaque ligne ajoutée a autant de cellules que
//               l'en-tête et une première cellule qui commence par une date AAAA-MM-JJ valide (un complément suit au besoin : heure, « ; complétée le … »).
//               Source : Regles/DECISIONS.md (une décision par ligne : date, décision, source, ce qu'elle remplace).
//   licence   : un fichier audio (wav, mp3, ogg, flac, m4a, aif, aiff) AJOUTÉ (ou renommé depuis hors du catalogue du son) sous Catalogue/Sons/ ou
//               Catalogue/Musique/, hors Pack/, et toujours présent, dont l'article n'a pas de licence notée : pas de fiche.json en remontant jusqu'à la
//               racine de la catégorie, fiche illisible, ou champ « licence » absent ou vide. Une licence « à vérifier » (ou « inconnue ») ne bloque pas.
//               La fiche est lue telle qu'elle est maintenant dans le dossier de travail. Logique commune : verif-licences.js (qui fait aussi le
//               tour du catalogue). Source : le profil du spécialiste du son (seulement des sons originaux ou sous licence libre, la licence notée pour chaque fichier).
// Steve et le Workshop ne sont pas concernés par protege et interdit. Limite connue (comme verif-commit.js) : une suppression non commitée n'a pas d'heure.
//   node Outils/Workshop/noyau/verif-gardes.js [--depot <dir>] [--depuis <date ISO>] [--qui <bot>] [--tache <T-…>] [--passe <P-…>]
//        [--autres '<JSON [{bot, passe, tache, debut, fin}]>'] [--go-steve "pourquoi"] [--json]
//   node Outils/Workshop/noyau/verif-gardes.js --decisions Regles/DECISIONS.md
//   Code de sortie : 0 = rien à signaler ; 1 = au moins un problème ; 2 = usage.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ET = require('./etats.js');
const PROG = require('./chemins.js').PROGRAMME_REL; // « Outils/Workshop » : le dossier du programme, relatif au dépôt
const LIC = require('./verif-licences.js');

const STEVE = ET.ROLES.steve.qui;
const GIT = { encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] };
const git = (depot, ...a) => execFileSync('git', ['-C', depot, '-c', 'core.quotePath=false', ...a], GIT);

// ---------- Secrets ----------
// Motifs écrits en morceaux pour que ce fichier ne se reconnaisse pas lui-même (il passe son propre contrôle).
const J = '[A-Za-z0-9_-]';
const CLES = [
  ['xai-', new RegExp('\\b' + 'xa' + 'i-' + '(' + J + '{20,})')],
  ['sk-', new RegExp('\\b' + 's' + 'k-' + '(' + J + '{20,})')],
  ['msy_', new RegExp('\\b' + 'ms' + 'y_' + '(' + J + '{20,})')],
  ['ghp_', new RegExp('\\b' + 'gh' + 'p_' + '(' + J + '{20,})')],
  ['github_pat_', new RegExp('\\b' + 'github' + '_pat_' + '(' + J + '{20,})')],
  ['AKIA', new RegExp('\\b' + 'AK' + 'IA' + '([0-9A-Z]{16})\\b')],
];
const CLE_PRIVEE = new RegExp('-----' + 'BEG' + 'IN (?:[A-Z0-9]+ )*' + 'PRIVATE' + ' KEY-----');
const WEBHOOKS = [
  ['webhook Discord', new RegExp('discord(?:app)?\\.com/api/' + 'web' + 'hooks/' + '\\d+/(' + J + '+)', 'i')],
  ['webhook Slack', new RegExp('hooks\\.slack\\.com/' + 'serv' + 'ices/' + '([A-Za-z0-9]+/[A-Za-z0-9]+/[A-Za-z0-9]+)', 'i')],
];
const NOM_XAI = 'XAI' + '_API_KEY';
const DEF_XAI = [
  new RegExp('\\b' + NOM_XAI + '["\']?\\s*=(?!=)\\s*(.*)$'),                 // XAI…=v, set XAI…=v, $env:XAI… = v, process.env.XAI… = v, .env
  new RegExp('\\bsetx\\s+' + NOM_XAI + '\\s+(.+)$', 'i'),                    // setx XAI… v
  new RegExp('["\']' + NOM_XAI + '["\']\\s*:\\s*(.+)$'),                     // "XAI…": "v" (JSON)
];
// Gabarit visible : <…>, ..., …, xxxx ; ou valeur vide / nulle (on retire la variable, on ne la définit pas).
const gabarit = s => /<[^>]*>|\.\.\.|…|x{4,}|X{4,}/.test(s);
const VIDES = /^(?:''|""|``|\$?null|undefined|none)?[;,]?$/i;
// Une vraie clé est aléatoire : au moins un chiffre ou une majuscule (évite les noms en kebab-case comme « sk-… » de mots).
const aleatoire = s => /[0-9A-Z]/.test(s);

// -> [libellé] des secrets d'une ligne (jamais la valeur).
function secretsDansLigne(l) {
  const out = [];
  for (const [nom, re] of CLES) { const m = l.match(re); if (m && aleatoire(m[1]) && !gabarit(m[0])) out.push('clé ' + nom + '…'); }
  if (CLE_PRIVEE.test(l)) out.push('clé privée');
  for (const [nom, re] of WEBHOOKS) { const m = l.match(re); if (m && !gabarit(m[1])) out.push('URL de ' + nom); }
  for (const re of DEF_XAI) {
    const m = l.match(re); if (!m) continue;
    const v = m[1].trim().replace(/^["'`]|["'`;,]+$/g, '').replace(/\s*(\/\/|#).*$/, '').trim();
    if (!v || VIDES.test(m[1].trim()) || VIDES.test(v) || gabarit(v)) continue;
    out.push('définition de ' + NOM_XAI + ' avec une valeur'); break;
  }
  return out;
}

// ---------- Chemins ----------
const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s_-]+/g, '-');
let BOTS = null, GROUPES = null, LU = 0;
const DUREE_NOMS_MS = 10000; // relus au plus toutes les 10 s (un bot inscrit pendant que le processus vit)
// Noms des bots de l'équipe (normalisés) : la table bots de taches.db (registre de Genie : nom ; nom affiché = nom, tirets en espaces),
// Pas Steve, le Workshop ni les programmes. T-000760 : plus lus dans accueil/postes.js (positions et visuel seulement).
// GROUPES : un ensemble de noms (nom, nom affiché) par bot, pour savoir si un nom est celui d'un AUTRE bot.
// La base est celle de taches.js (GROK_TACHES_DB pour les tests) ; si cet appel l'a ouverte, il la referme.
function nomsBots() {
  if (BOTS && Date.now() - LU < DUREE_NOMS_MS) return BOTS;
  const Tb = require('./taches.js'), deja = Tb._interne.ouverte();
  let L = [];
  try { L = Tb.ouvrir().prepare('SELECT nom FROM bots').all().map(r => r.nom); } catch (e) { L = []; }
  finally { if (!deja) { try { Tb.fermer(); } catch (e) { /* rien */ } } }
  const affiche = n => String(n || '').split(/[-_\s]+/).filter(Boolean).map(m => m[0].toUpperCase() + m.slice(1)).join(' ');
  const g = [...new Set(L)].map(n => [n, affiche(n)]);
  GROUPES = g.map(l => new Set(l.filter(Boolean).map(norm)));
  BOTS = new Set(GROUPES.flatMap(s => [...s])); LU = Date.now();
  return BOTS;
}
// Le nom n (normalisé) est-il celui d'un bot de l'équipe autre que qui ?
function autreBot(n, qui) {
  nomsBots(); const q = norm(qui);
  return GROUPES.some(s => s.has(n)) && !GROUPES.some(s => s.has(n) && s.has(q));
}
const PROTEGES_STEVE = [
  [p => /(^|\/)wiki_[^/]*$/i.test(p) && !/^archives\//i.test(p), 'fichier Wiki_* (lecture seule)'],
  [p => p.startsWith(PROG + '/noyau/langue/'), PROG + '/noyau/langue/'],
  [p => p.startsWith(PROG + '/TriCatalogue/'), PROG + '/TriCatalogue/'], // TriCatalogue vit dans Outils/Workshop/ depuis le 6 déc. 2026
];
// Chemins réservés à un bot : réglage <config>/gardes.json, défaut aucun.
//   { "reserves": [{ "seul": "<bot>", "nom": "texte du refus", "prefixes": ["Dossier/"], "exacts": ["Fichier.md"] }] }
const RESERVES = require('./chemins.js').reglage('gardes', {}).reserves || [];
function cheminProtege(p, qui, goSteve) {
  if (goSteve) return null;
  for (const [f, nom] of PROTEGES_STEVE) if (f(p)) return nom + ' : go de Steve seulement';
  for (const r of RESERVES) if (qui !== r.seul && ((r.prefixes || []).some(x => p.startsWith(x)) || (r.exacts || []).includes(p))) return r.nom;
  return null;
}
function cheminInterdit(p) {
  const s = p.split('/');
  if (s.length > 1 && /^(tools|workshop)$/i.test(s[0])) return 'dossier ' + s[0] + '/ à la racine (on range dans Outils/)';
  if (s.length > 2 && s[0] === 'Outils' && nomsBots().has(norm(s[1]))) return 'Outils/' + s[1] + '/ porte le nom d\'un bot (un script de bot vit dans ' + PROG + '/noyau/)';
  return null;
}

// ---------- Registre (DECISIONS.md) ----------
const cellules = l => { const c = l.trim().split(/(?<!\\)\|/); return c.slice(1, c[c.length - 1].trim() === '' ? -1 : c.length); };
function dateValide(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?![\d])/.exec(s); if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}
// -> [{ ligne, texte, detail }] pour un texte de registre.
function verifierRegistre(texte) {
  const out = []; let n = 0;
  const L = String(texte).replace(/^\uFEFF/, '').split(/\r?\n/);
  L.forEach((l, i) => {
    if (!l.trim().startsWith('|')) { n = 0; return; }
    if (/^\|\s*Date\s*\|/.test(l.trim())) { n = cellules(l).length; return; }
    if (!n || /^\|[\s:|-]+$/.test(l.trim())) return; // pas dans un tableau daté, ou la ligne de séparation
    const c = cellules(l);
    if (c.length !== n) out.push({ ligne: i + 1, texte: l, detail: c.length + ' cellules au lieu de ' + n });
    else if (!dateValide(c[0].trim())) out.push({ ligne: i + 1, texte: l, detail: 'la première cellule ne commence pas par une date AAAA-MM-JJ (« ' + c[0].trim().slice(0, 40) + ' »)' });
  });
  return out;
}
// Regles/ rangé sous Sources/ le 6 déc. 2026 ; l'ancien chemin est encore lu (un dépôt plus ancien, les essais).
const REGISTRES = ['Sources/Regles/DECISIONS.md', 'Regles/DECISIONS.md'];

// ---------- Ce qui a changé depuis la passe ----------
function unquote(p) {
  if (!p.startsWith('"')) return p;
  return p.slice(1, -1).replace(/\\(["\\tn])/g, (t, c) => c === 't' ? '\t' : c === 'n' ? '\n' : c);
}
// Lignes ajoutées d'un patch unifié (-U0) : Map chemin -> [lignes].
function ajoutsDuPatch(sortie, ajouts) {
  let cour = null, dansHunk = false;
  for (const brut of sortie.split('\n')) {
    const l = brut.replace(/\r$/, '');
    if (l.startsWith('diff --git ')) { cour = null; dansHunk = false; continue; }
    if (!dansHunk && l.startsWith('+++ ')) { const p = l.slice(4); cour = p === '/dev/null' ? null : unquote(p).replace(/^b\//, ''); continue; }
    if (l.startsWith('@@')) { dansHunk = true; continue; }
    if (dansHunk && cour && l.startsWith('+')) { if (!ajouts.has(cour)) ajouts.set(cour, []); ajouts.get(cour).push(l.slice(1)); }
  }
}
// name-status -z : [{ statut, chemin, ancien }].
function cheminsDuStatut(sortie) {
  const e = sortie.split('\0'), out = [];
  for (let i = 0; i < e.length; i++) {
    const st = e[i]; if (!st) continue;
    if (st[0] === 'R' || st[0] === 'C') { out.push({ statut: st[0], ancien: e[i + 1], chemin: e[i + 2] }); i += 2; }
    else { out.push({ statut: st[0], chemin: e[i + 1] }); i += 1; }
  }
  return out;
}
const texteLisible = f => { try { const s = fs.statSync(f); if (!s.isFile() || s.size > 4 << 20) return null; const b = fs.readFileSync(f); return b.subarray(0, 8000).includes(0) ? null : b.toString('utf8'); } catch (e) { return null; } };

// ---------- Attribution des commits (voir l'en-tête) ----------
// Commits de toutes les branches faits depuis depuisMs (au plus 200, comme verif-commit.js), avec leur message entier : [{ sha, ms, message }].
function commitsCandidats(depot, depuisMs) {
  const seuil = Math.floor(depuisMs / 1000);
  return git(depot, 'log', '--all', '-n', '200', '--format=%x1e%H%x1f%ct%x1f%B').split('\x1e').filter(b => b.trim()).map(b => {
    const [sha, ct, ...m] = b.split('\x1f'); return { sha: sha.trim(), ms: Number(ct) * 1000, message: m.join('\x1f') };
  }).filter(c => c.sha && Math.floor(c.ms / 1000) >= seuil);
}
const echapper = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const citeId = (message, id) => !!id && new RegExp('(^|[^A-Za-z0-9])' + echapper(id) + '(?![A-Za-z0-9])').test(message);
// ctx = { qui, tache, passe, autres: [{ bot, passe, tache }] } -> 'moi' | 'autre' | 'inconnu'
function attribuer(message, ctx) {
  if (citeId(message, ctx.tache) || citeId(message, ctx.passe)) return 'moi';
  for (const p of ctx.autres) if (citeId(message, p.tache) || citeId(message, p.passe)) return 'autre';
  for (const m of String(message).matchAll(/\(([^()\n]{1,40})\)/g)) if (autreBot(norm(m[1].trim()), ctx.qui)) return 'autre';
  return ctx.autres.length ? 'inconnu' : 'moi';
}

// -> { commits: { chemins, ajouts } (commits attribués à moi), travail: { chemins, ajouts } (non commités), nonAttribuables, ignores }
//    chemins : [{ statut, chemin, ancien }] ; ajouts : Map chemin -> [lignes]
function changements(depot, depuisMs, ctx) {
  ctx = ctx || { qui: '', tache: '', passe: '', autres: [] };
  let chemins = [], ajouts = new Map(), nonAttribuables = 0, ignores = 0;
  for (const c of commitsCandidats(depot, depuisMs)) {
    const a = attribuer(c.message, ctx);
    if (a === 'autre') { ignores++; continue; }
    if (a === 'inconnu') { nonAttribuables++; continue; }
    chemins.push(...cheminsDuStatut(git(depot, 'diff-tree', '--no-commit-id', '-r', '-M', '--root', '-z', '--name-status', c.sha)));
    ajoutsDuPatch(git(depot, 'diff-tree', '--no-commit-id', '-r', '-M', '--root', '-p', '-U0', '--src-prefix=a/', '--dst-prefix=b/', '--no-color', '--no-ext-diff', '--no-textconv', c.sha), ajouts);
  }
  const commits = { chemins, ajouts };
  chemins = []; ajouts = new Map();
  // Non commités, modifiés depuis la passe (même règle d'heure que verif-commit.js).
  const e = git(depot, 'status', '--porcelain', '-z', '--untracked-files=all').split('\0'), suivis = [];
  for (let i = 0; i < e.length; i++) {
    const l = e[i]; if (!l) continue;
    const st = l.slice(0, 2), p = l.slice(3); let ancien;
    if (st[0] === 'R' || st[0] === 'C') ancien = e[++i];
    let ms; try { ms = fs.statSync(path.join(depot, p)).mtimeMs; } catch (er) { continue; }
    if (ms < depuisMs) continue;
    if (st === '??') {
      chemins.push({ statut: 'A', chemin: p });
      const t = texteLisible(path.join(depot, p));
      if (t !== null) { if (!ajouts.has(p)) ajouts.set(p, []); ajouts.get(p).push(...t.split(/\r?\n/)); }
    } else { chemins.push(ancien ? { statut: 'R', ancien, chemin: p } : { statut: st.includes('A') ? 'A' : 'M', chemin: p }); suivis.push(p); }
  }
  for (let i = 0; i < suivis.length; i += 100) {
    try { ajoutsDuPatch(git(depot, 'diff', 'HEAD', '-U0', '--src-prefix=a/', '--dst-prefix=b/', '--no-color', '--no-ext-diff', '--no-textconv', '--', ...suivis.slice(i, i + 100)), ajouts); }
    catch (er) { for (const p of suivis.slice(i, i + 100)) { const t = texteLisible(path.join(depot, p)); if (t !== null) ajouts.set(p, t.split(/\r?\n/)); } } // dépôt sans HEAD
  }
  return { commits, travail: { chemins, ajouts }, nonAttribuables, ignores };
}

// opt = { qui, goSteve, tache, passe, autres: [{ bot, passe, tache, debut, fin }] } (sans tache ni autres : le bot est seul, tout commit est à lui).
// -> [{ regle: 'secret'|'protege'|'interdit'|'registre'|'licence', fichier, detail, origine: 'commit'|'travail', attribue }], avec .nonAttribuables (non énumérable).
//    attribue = false : fichier non commité pendant des passes parallèles (taches.js accepte --pas-a-moi).
function verifier(depot, depuisMs, opt) {
  opt = opt || {};
  const qui = String(opt.qui || '').toLowerCase(), goSteve = !!opt.goSteve, steve = STEVE.includes(qui);
  const tache = String(opt.tache || ''), passe = String(opt.passe || '');
  const autres = (opt.autres || []).filter(p => p && !(tache && p.tache === tache) && !(passe && p.passe === passe));
  const C = changements(depot, depuisMs, { qui, tache, passe, autres });
  const out = [], vus = new Set(), ficheCache = new Map();
  // Les commits d'abord : un même problème vu dans un commit attribué et dans le dossier de travail reste attribué.
  for (const [{ chemins, ajouts }, origine, attribue] of [[C.commits, 'commit', true], [C.travail, 'travail', !autres.length]]) {
    const signaler = (regle, fichier, detail) => { const k = regle + '\0' + fichier + '\0' + detail; if (!vus.has(k)) { vus.add(k); out.push({ regle, fichier, detail, origine, attribue }); } };
    for (const [f, lignes] of ajouts) {
      if (/^\.keys\//.test(f)) continue;
      lignes.forEach(l => { for (const s of secretsDansLigne(l)) signaler('secret', f, s + ' dans une ligne ajoutée'); });
    }
    if (!steve) for (const c of chemins) {
      for (const p of [c.chemin, c.ancien].filter(Boolean)) { const r = cheminProtege(p, qui, goSteve); if (r) signaler('protege', p, r); }
      if (c.statut === 'A' || c.statut === 'R' || c.statut === 'C') { const r = cheminInterdit(c.chemin); if (r) signaler('interdit', c.chemin, r); }
    }
    for (const REGISTRE of REGISTRES) {
      if (!chemins.some(c => c.chemin === REGISTRE) || !fs.existsSync(path.join(depot, REGISTRE))) continue;
      const ajoutees = new Set((ajouts.get(REGISTRE) || []).map(l => l.replace(/\r$/, '')));
      for (const p of verifierRegistre(fs.readFileSync(path.join(depot, REGISTRE), 'utf8'))) if (ajoutees.has(p.texte)) signaler('registre', REGISTRE, 'ligne ' + p.ligne + ' : ' + p.detail);
    }
    for (const c of chemins) {
      if (!(c.statut === 'A' || ((c.statut === 'R' || c.statut === 'C') && !(c.ancien && LIC.estAudioCatalogue(c.ancien))))) continue;
      if (!LIC.estAudioCatalogue(c.chemin) || !fs.existsSync(path.join(depot, c.chemin))) continue;
      const l = LIC.licenceDe(depot, c.chemin, ficheCache);
      if (LIC.estProbleme(l.etat)) signaler('licence', c.chemin, 'fichier audio ajouté sans licence notée : ' + LIC.RAISONS[l.etat]
        + ' ; note la licence dans ' + (l.fiche || l.article + '/fiche.json') + ' (« à vérifier » si elle n\'est pas confirmée)');
    }
  }
  Object.defineProperty(out, 'nonAttribuables', { value: C.nonAttribuables, enumerable: false });
  return out;
}
const NOMS = { secret: 'secret', protege: 'chemin protégé', interdit: 'chemin interdit', registre: 'format du registre', licence: 'licence du son' };
const ligneProbleme = p => NOMS[p.regle] + ' : ' + p.fichier + ' : ' + p.detail + (p.attribue === false ? ' (non commité, non attribuable : passes parallèles)' : '');

module.exports = { verifier, verifierRegistre, secretsDansLigne, cheminProtege, cheminInterdit, nomsBots, autreBot, attribuer, commitsCandidats, changements, ligneProbleme, NOMS };

if (require.main === module) {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--json') o.json = true;
    else if (/^--(depot|depuis|qui|tache|passe|autres|go-steve|decisions)$/.test(a[i]) && a[i + 1] !== undefined) o[a[i].slice(2)] = a[++i];
    else { console.error('usage : verif-gardes.js [--depot <dir>] [--depuis <date ISO>] [--qui <bot>] [--tache <T-…>] [--passe <P-…>] [--autres <JSON>] [--go-steve "pourquoi"] [--json] | --decisions <DECISIONS.md>'); process.exit(2); }
  }
  if (o.decisions) {
    const r = verifierRegistre(fs.readFileSync(o.decisions, 'utf8'));
    if (o.json) console.log(JSON.stringify(r, null, 1));
    else { for (const p of r) console.log(o.decisions + ':' + p.ligne + '  ' + p.detail); console.log(r.length + ' écart(s) de format.'); }
    process.exit(r.length ? 1 : 0);
  }
  const depot = path.resolve(o.depot || process.cwd());
  const ms = o.depuis ? Date.parse(o.depuis) : Date.now() - 2 * 3600e3;
  if (!Number.isFinite(ms)) { console.error('--depuis : date illisible'); process.exit(2); }
  let autres = [];
  if (o.autres) { try { autres = JSON.parse(o.autres); if (!Array.isArray(autres)) throw new Error(); } catch (e) { console.error('--autres : liste JSON illisible'); process.exit(2); } }
  const r = verifier(depot, ms, { qui: o.qui, goSteve: o['go-steve'], tache: o.tache, passe: o.passe, autres });
  if (o.json) console.log(JSON.stringify({ problemes: r, nonAttribuables: r.nonAttribuables }, null, 1));
  else { for (const p of r) console.log(ligneProbleme(p)); console.log(r.length + ' problème(s) depuis ' + new Date(ms).toISOString() + ' ; ' + r.nonAttribuables + ' commit(s) non attribuable(s), non vérifié(s).'); }
  process.exit(r.length ? 1 : 0);
}

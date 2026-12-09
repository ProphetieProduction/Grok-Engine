// Observateur pur du Workshop : lit les mêmes fichiers que les bots, ne pilote rien, n'écrit dans AUCUN fichier du repo
// sauf son propre rapport de conflits (accueil/conflits.json, ou ACCUEIL_CONFLITS). Ne déplace, ne renomme, n'efface jamais rien.
//  - Registres : fs.watch (dossiers) + ronde de 500 ms sur date/taille ; on ne relit que ce qui a changé (anti-rebond 150 ms).
//  - Arborescence : papier de référence (voir LISEZMOI) -> règles ; scan complet au démarrage, contrôle incrémental (fs.watch récursif).
//  - Conflits : id stable = sha1(type|chemin), sans doublon, résolus d'eux-mêmes quand la condition disparaît.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), vm = require('vm'), { EventEmitter } = require('events');

// Les tâches de la base portent le slug du poste (id : mon-bot), pas seulement le nom affiché (« Mon Bot »).
function collecterNomsBots(POSTES) {
  const l = [];
  for (const p of POSTES.postes || []) if (p.bot) l.push(p.bot.nom, ...(p.bot.alias || []), p.id, p.bot.cle);
  for (const it of POSTES.itinerants || []) l.push(it.nom, ...(it.alias || []), it.id);
  for (const e of (POSTES.scene && POSTES.scene.elements) || []) if (e.bot) l.push(e.bot.nom, ...(e.bot.alias || []), e.bot.cle); // pas l'id du meuble (accueil, outils…)
  return [...new Set(l.concat(POSTES.botsConnus || []).filter(Boolean))];
}

module.exports = function creerObservateur(N, opt) {
  opt = opt || {};
  const ev = new EventEmitter();
  const ENGINE = N.ENGINE;
  const PROPH = require('../noyau/chemins.js').DONNEES_DEFAUT;        // dossier des données du Workshop (arborescence)
  const DB = path.join(require('../noyau/chemins.js').PROGRAMME, 'noyau', 'liste.js'); // lecteur de la liste de tâches (mêmes règles de lecture)
  let D = require(DB);
  const rel = f => path.relative(ENGINE, f).split(path.sep).join('/');

  // ---------- Bots connus (postes.js de l'accueil, lu sans navigateur) ----------
  function lirePostes() {
    try { const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(require('./postes-fichier.js').fichierPostes(), 'utf8'), ctx, { timeout: 500 }); const NB = require('./noms-bots.js'); return NB.completer(ctx.window.POSTES || {}, NB.table()); } // noms : table bots (T-000760)
    catch (e) { return {}; }
  }
  let POSTES = lirePostes();
  function nomsBots() { return collecterNomsBots(POSTES); }
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  function botConnu(s) { // « CLI de code + le spécialiste des personnages » : chaque partie doit être connue
    const noms = nomsBots().map(norm);
    return String(s || '').split(/\s*(?:\+|,|&|\bet\b)\s*/).filter(Boolean).every(x => noms.includes(norm(x)));
  }
  function botProbable(chemin) {
    const c = norm(chemin);
    for (const n of nomsBots()) { const k = norm(n); if (k.length >= 3 && new RegExp('(^|[^a-z0-9])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)').test(c)) return n; }
    return '';
  }

  // ---------- Registres ----------
  const REG = [
    // Jalons du projet : le fichier que donne la table projects (liste.js jalons(), T-000759) ; aucun = rien à surveiller (nom d'attente).
    { cle: 'paliers', f: (() => { try { return D.jalons().fichier; } catch (e) { return ''; } })() || path.join(PROPH, 'jalons-absents.json'), part: 'wishlist', recharger: true },
    // Tâches : taches.db (noyau/taches.js). taches-export.json est réécrit après CHAQUE écriture dans la base (bot.js, Workshop, CLI) : c'est le signal.
    { cle: 'taches', f: require('../noyau/taches.js').fichierExport(), part: 'taches' },
    // Questions des bots : dans la base aussi (table questions) ; même signal, l'état « attente » et la bulle ❓ suivent.
    { cle: 'questions', f: require('../noyau/taches.js').fichierExport(), part: 'aRepondre' },
    // Prises (tâches en cours à un bot) : dans la base aussi ; même signal, la wishlist relit ses prises.
    { cle: 'prises', f: require('../noyau/taches.js').fichierExport(), part: 'wishlist' },
    // Cadran : la variable lue par Genie dans taches.db. Signal = le journal WAL de la base, réécrit à chaque écriture ; la relecture est une ligne.
    { cle: 'rythme', f: require('../noyau/taches.js').fichierBase() + '-wal', part: 'rythme' },
  ];
  const sig = f => { try { const s = fs.statSync(f); return s.mtimeMs + ':' + s.size; } catch (e) { return 'absent'; } };
  const sigs = new Map(REG.map(r => [r.cle, sig(r.f)]));
  const etat = { wishlist: null, paliers: null, aRepondre: null, taches: [], rythme: null, rythmeErreur: '', lu: {} };
  function relire(parts, recharger) {
    const t0 = Date.now();
    if (parts.has('wishlist')) {
      if (recharger) { delete require.cache[require.resolve(DB)]; D = require(DB); } // le cache 10 s du lecteur repart à zéro
      try { etat.wishlist = D.wishlist(); } catch (e) { etat.wishlist = { ok: false, erreur: e.message, sections: [], prises: [] }; }
      try { const p = D.paliers(); etat.paliers = { ok: p.ok, projet: p.projet || '' }; } catch (e) { etat.paliers = { ok: false, projet: '' }; }
    }
    if (parts.has('aRepondre')) { try { etat.aRepondre = D.aRepondre(); } catch (e) { etat.aRepondre = { ok: false, erreur: e.message, questions: [], reponses: [] }; } }
    if (parts.has('taches')) { try { etat.taches = D.taches().slice(-60).reverse(); } catch (e) { etat.taches = []; } } // comme l'ancien /api/etat
    if (parts.has('rythme')) { try { etat.rythme = require('../noyau/genie.js').lireVitesse(); etat.rythmeErreur = ''; } catch (e) { etat.rythmeErreur = e.message; } }
    for (const p of parts) etat.lu[p] = new Date().toISOString();
    return Date.now() - t0;
  }
  relire(new Set(['wishlist', 'aRepondre', 'taches', 'rythme']), false);

  let minuterie = null, derniereRonde = 0;
  const stats = { rondes: 0, changements: 0, dernierChangement: null, derniereLectureMs: 0 };
  function ronde(cause) {
    stats.rondes++;
    const parts = new Set(), changes = []; let recharger = false;
    for (const r of REG) { const s = sig(r.f); if (s !== sigs.get(r.cle)) { sigs.set(r.cle, s); parts.add(r.part); changes.push(r.cle); if (r.recharger) recharger = true; } }
    if (!parts.size) return;
    stats.changements++; stats.dernierChangement = { le: new Date().toISOString(), registres: changes, cause };
    stats.derniereLectureMs = relire(parts, recharger);
    verifierRegistres();
    ev.emit('change', { parts: [...parts], registres: changes });
  }
  const bientot = cause => { clearTimeout(minuterie); minuterie = setTimeout(() => ronde(cause), 150); }; // anti-rebond
  const tic = setInterval(() => ronde('ronde 500 ms'), 500);
  const surveillants = [];
  for (const d of [...new Set(REG.map(r => path.dirname(r.f)))]) {
    try {
      const noms = new Set(REG.filter(r => path.dirname(r.f) === d).map(r => path.basename(r.f).toLowerCase()));
      surveillants.push(fs.watch(d, (t, nom) => { if (!nom || noms.has(String(nom).toLowerCase())) bientot('fs.watch'); }));
    } catch (e) { /* dossier absent : la ronde suffit */ }
  }

  // ---------- Conflits ----------
  const conflits = new Map(); // id -> conflit
  const idDe = (type, chemin) => crypto.createHash('sha1').update(type + '|' + chemin).digest('hex').slice(0, 12);
  function poser(source, type, chemin, regle, extra) {
    const id = idDe(type, chemin);
    if (!conflits.has(id)) conflits.set(id, Object.assign({ id, source, type, chemin, regle, bot: botProbable(chemin), depuis: new Date().toISOString() }, extra || {}));
    return id;
  }
  function retirerSi(pred) { for (const [id, c] of conflits) if (pred(c)) conflits.delete(id); }
  let signatureConflits = '';
  function publierConflits() {
    const l = listeConflits(), s = JSON.stringify(l.map(c => c.id)) + '|' + ref.etat;
    if (s === signatureConflits) return;
    signatureConflits = s;
    ecrireRapport(l);
    ev.emit('conflits', l);
  }
  const ordre = { 'reference-absente': 0, 'reference-illisible': 0 };
  function listeConflits() { return [...conflits.values()].sort((a, b) => (ordre[a.type] ?? 1) - (ordre[b.type] ?? 1) || (a.depuis < b.depuis ? -1 : 1)); }
  const FICHIER_CONFLITS = process.env.ACCUEIL_CONFLITS ? path.resolve(process.env.ACCUEIL_CONFLITS) : path.join(require('../noyau/chemins.js').DONNEES_DEFAUT, 'conflits.json');
  function ecrireRapport(l) { // seul fichier écrit par le Workshop ; écriture atomique (temporaire dans le même dossier puis remplacement)
    const o = { format: 1, outil: "Accueil du Workshop (observateur)", maj: new Date().toISOString(), pour: 'à valider ou nettoyer (le Workshop ne touche à rien)',
      reference: { etat: ref.etat, chemin: ref.chemin ? rel(ref.chemin) : '', essayes: ref.essayes.map(rel), erreur: ref.erreur },
      n: l.length, conflits: l.map(c => ({ id: c.id, niveau: c.niveau === 'jaune' || c.niveau === 'avertissement' ? c.niveau : 'rouge', type: c.type, chemin: c.chemin, regle: c.regle, bot: c.bot, depuis: c.depuis, source: c.source })) };
    const tmp = FICHIER_CONFLITS + '.' + process.pid + '.tmp';
    try { fs.writeFileSync(tmp, JSON.stringify(o, null, 2) + '\n', 'utf8'); fs.renameSync(tmp, FICHIER_CONFLITS); } catch (e) { try { fs.unlinkSync(tmp); } catch (x) { /* rien */ } }
  }

  // Incohérences entre registres (prises et tâches de taches.db, wishlist).
  function verifierRegistres() {
    retirerSi(c => c.source === 'registres');
    const W = etat.wishlist || { sections: [], prises: [] };
    const items = new Map(); for (const s of W.sections || []) for (const i of s.items || []) if (i.id) items.set(i.id, i);
    const prises = W.prises || [];
    const fT = rel(require('../noyau/taches.js').fichierBase()), fP = fT;
    for (const p of prises) {
      const i = items.get(p.id);
      if (!i) poser('registres', 'prise-sans-souhait', fP + '#' + p.id, 'Une prise doit viser un souhait existant de la base (id ' + p.id + ' introuvable)', { bot: p.bot });
      else if (i.fait) poser('registres', 'prise-sur-fait', fP + '#' + p.id, 'Prise sur un souhait déjà coché [x] (' + p.id + ')', { bot: p.bot });
      if (!botConnu(p.bot)) poser('registres', 'bot-inconnu', fP + '#' + p.id, 'Bot « ' + p.bot + ' » inconnu (ni poste, ni itinérant, ni botsConnus de postes.js)', { bot: p.bot });
    }
    for (const t of etat.taches || []) {
      if ((t.etat === 'en-cours' || t.etat === 'bloque') && !botConnu(t.bot)) poser('registres', 'bot-inconnu', fT + '#' + t.id, 'Bot « ' + t.bot + ' » inconnu (taches.db)', { bot: t.bot });
    }
    // (« souhait en cours sans prise » retiré le 22 nov. 2026 : le [~] de WISHLIST.md est généré depuis la base, il ne peut plus diverger.)
    publierConflits();
  }

  // ---------- Arborescence de référence ----------
  const CANDIDATS = [process.env.ACCUEIL_ARBORESCENCE, path.join(PROPH, 'arborescence.json'), path.join(PROPH, 'ARBORESCENCE.md'), path.join(PROPH, 'arborescence.md'),
    path.join(ENGINE, 'Regles', 'arborescence.json'), path.join(ENGINE, 'Regles', 'ARBORESCENCE.md'),
    path.join(__dirname, 'arborescence.json')].filter(Boolean).map(f => path.resolve(f));
  const ref = { etat: 'absente', chemin: '', essayes: CANDIDATS, erreur: '', regles: null, racine: ENGINE, scan: null };
  // Dossiers de PREUVES (T-000654, 28 nov. 2026) : captures et rapports des essais (test-kit-reports du jeu, .cap-tmp, donnees/_w<n> des essais du Workshop) ; ils naissent à chaque essai,
  // ce ne sont ni de l'arborescence ni du travail à ranger : plus de conflit « hors-arborescence » (22 questions inutiles le 28 nov.). L'observateur reste un pur observateur : on ignore, on ne touche à rien.
  const IGNORE_PREUVES = ['**/test-kit-reports/**', '**/.cap-tmp/**', require('../noyau/chemins.js').PROGRAMME_REL + '/data/_w*/**', path.relative(ENGINE, require('../noyau/chemins.js').DONNEES_DEFAUT).split(path.sep).join('/') + '/_w*/**'];
  // « Team Backup » : archives zip générées par la sauvegarde de l'équipe, pas un dossier du dépôt à signaler.
  const IGNORE_SAUVEGARDE = ['Team Backup/**'];
  const IGNORE_DEFAUT = ['**/.git/**', '**/node_modules/**', '**/*.tmp', '**/~$*', '**/.~*', '**/*.swp', '**/Thumbs.db', '**/desktop.ini'].concat(IGNORE_PREUVES, IGNORE_SAUVEGARDE);
  function glob(g) { // ** = n'importe quels dossiers ; * = dans un nom ; ? = un caractère ; insensible à la casse (Windows)
    let s = ''; g = String(g).split('\\').join('/');
    for (let i = 0; i < g.length; i++) {
      const c = g[i];
      if (c === '*' && g[i + 1] === '*') { if (g[i + 2] === '/') { s += '(?:.*/)?'; i += 2; } else { s += '.*'; i++; } }
      else if (c === '*') s += '[^/]*'; else if (c === '?') s += '[^/]'; else s += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
    return new RegExp('^' + s + '$', 'i');
  }
  function chargerReference() {
    ref.etat = 'absente'; ref.chemin = ''; ref.erreur = ''; ref.regles = null; ref.racine = ENGINE;
    for (const f of CANDIDATS) {
      let t; try { t = fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''); } catch (e) { continue; }
      ref.chemin = f;
      try {
        let j;
        if (/\.md$/i.test(f)) { const m = /```json\s*\n([\s\S]*?)```/i.exec(t); if (!m) throw new Error('aucun bloc ```json``` de règles dans le papier'); j = JSON.parse(m[1]); }
        else j = JSON.parse(t);
        const dossiers = Array.isArray(j.dossiers) ? j.dossiers : null; // photo : dossiers figés (fichiers permis dedans)
        if ((!Array.isArray(j.permis) || !j.permis.length) && !dossiers) throw new Error('ni « permis » ni « dossiers »');
        // « exclus » : noms de dossiers ou fichiers ignorés à toute profondeur ({ techniques: [], securite: [] } ou liste).
        const exclus = [].concat(...(Array.isArray(j.exclus) ? [j.exclus] : Object.values(j.exclus || {}).filter(Array.isArray)));
        const R = {
          permis: (j.permis || []).map(glob), ignorer: IGNORE_DEFAUT.concat(j.ignorer || [], ...exclus.map(x => ['**/' + x, '**/' + x + '/**'])).map(glob),
          dossiers: dossiers ? new Set([''].concat(dossiers.map(d => String(d).split('\\').join('/').replace(/^\/+|\/+$/g, '').toLowerCase()))) : null,
          noms: (j.noms || []).map(n => ({ dans: glob(n.dans || '**'), motif: new RegExp(n.motif), texte: (n.dans || '**') + ' : ' + n.motif })),
          assets: j.assets ? { ext: (j.assets.extensions || []).map(x => String(x).toLowerCase()), dossiers: (j.assets.dossiers || []).map(glob), texte: (j.assets.dossiers || []).join(', ') } : null,
          brut: j,
        };
        ref.regles = R; ref.racine = path.resolve(path.dirname(f), process.env.ACCUEIL_RACINE || j.racine || '.'); ref.etat = 'ok';
      } catch (e) { ref.etat = 'illisible'; ref.erreur = e.message; }
      return;
    }
  }
  const ignore = r => ref.regles ? ref.regles.ignorer.some(g => g.test(r) || g.test(r + '/')) : /(^|\/)(\.git|node_modules)(\/|$)/.test(r);
  // Un dossier nouveau n'est un conflit que s'il est le plus haut d'une branche et au niveau 1 ou 2 du dépôt (plus bas : contenu d'une collection).
  const NIVEAU_MAX_DOSSIER_NOUVEAU = 2;
  function dossierNouveau(d) {
    const R = ref.regles; if (!R || !R.dossiers || d === '') return '';
    const p = d.split('/'); let haut = '';
    for (let k = p.length; k >= 1; k--) { const x = p.slice(0, k).join('/'); if (R.dossiers.has(x.toLowerCase())) break; haut = x; }
    if (!haut || haut.split('/').length > NIVEAU_MAX_DOSSIER_NOUVEAU) return '';
    return haut;
  }
  function verifierDossier(d) {
    const h = dossierNouveau(d);
    if (h) poser('arborescence', 'hors-arborescence', h, 'Dossier absent de la photo de référence (structure figée) : créé après la photo');
  }
  function verifierFichier(r) {
    retirerSi(c => c.source === 'arborescence' && c.chemin === r);
    const R = ref.regles; if (!R || ignore(r)) return;
    const parent = r.includes('/') ? r.slice(0, r.lastIndexOf('/')) : '';
    if (R.dossiers) { if (!R.permis.some(g => g.test(r))) verifierDossier(parent); }
    else if (!R.permis.some(g => g.test(r))) poser('arborescence', 'hors-arborescence', r, 'Aucune entrée « permis » du papier ne couvre ce chemin');
    const nom = r.split('/').pop();
    for (const n of R.noms) if (n.dans.test(r) && !n.motif.test(nom)) poser('arborescence', 'nom-non-conforme', r, 'Nom attendu : ' + n.texte);
    if (R.assets && R.assets.ext.includes(path.extname(nom).toLowerCase()) && !R.assets.dossiers.some(g => g.test(r))) poser('arborescence', 'asset-mal-place', r, 'Les assets ' + path.extname(nom) + ' vont dans : ' + R.assets.texte);
  }
  function scanner(sous, limite) { // parcours complet (lecture seule)
    const t0 = Date.now(); let n = 0, tronque = false; if (sous) verifierDossier(sous);
    const pile = [sous ? path.join(ref.racine, sous) : ref.racine];
    while (pile.length) {
      const d = pile.pop(); let l; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { continue; }
      for (const e of l) {
        const abs = path.join(d, e.name), r = path.relative(ref.racine, abs).split(path.sep).join('/');
        if (ignore(r)) continue;
        if (e.isDirectory()) { verifierDossier(r); pile.push(abs); } else if (e.isFile()) { verifierFichier(r); if (++n >= (limite || 200000)) { tronque = true; pile.length = 0; break; } }
      }
    }
    return { fichiers: n, ms: Date.now() - t0, tronque };
  }
  let surveillantArbo = null, attente = new Set(), minArbo = null;
  function demarrerArborescence() {
    retirerSi(c => c.source === 'arborescence' || c.source === 'reference');
    if (surveillantArbo) { try { surveillantArbo.close(); } catch (e) { /* rien */ } surveillantArbo = null; }
    chargerReference();
    if (ref.etat === 'absente') poser('reference', 'reference-absente', rel(PROPH) + '/arborescence.json', 'Papier « arborescence » introuvable : rien à valider. Chemins essayés : ' + CANDIDATS.map(rel).join(', '), { niveau: 'jaune' });
    else if (ref.etat === 'illisible') poser('reference', 'reference-illisible', rel(ref.chemin), 'Papier « arborescence » illisible : ' + ref.erreur, { niveau: 'jaune' });
    else {
      ref.scan = scanner('');
      try { // contrôle incrémental : fs.watch récursif (Windows)
        surveillantArbo = fs.watch(ref.racine, { recursive: true }, (t, nom) => {
          if (!nom) return; const r = String(nom).split(path.sep).join('/'); if (ignore(r)) return;
          attente.add(r); clearTimeout(minArbo); minArbo = setTimeout(traiterAttente, 150);
        });
      } catch (e) { ref.erreur = 'fs.watch récursif indisponible : ' + e.message; }
    }
    publierConflits();
  }
  function traiterAttente() {
    const l = [...attente]; attente = new Set();
    for (const r of l) {
      let st = null; try { st = fs.statSync(path.join(ref.racine, r)); } catch (e) { /* disparu */ }
      if (!st) retirerSi(c => c.source === 'arborescence' && (c.chemin === r || c.chemin.startsWith(r + '/')));
      else if (st.isDirectory()) scanner(r);
      else verifierFichier(r);
    }
    publierConflits();
  }
  // ---------- CLI vivants (marqueur CLI de la scène) ----------
  // Relevé toutes les 10 s par UN PowerShell de fond (lancé une fois, jamais bloquant, relancé 30 s après une panne) :
  // chaque claude.exe / grok.exe, sa ligne de commande et son heure de départ. Lecture pure : temoin-cli.js (lireCli).
  const T = require('./temoin-cli.js'), { spawn } = require('child_process');
  const NOMS_CLI = process.env.ACCUEIL_TEMOIN_CLI || '^(claude|grok)\\.exe$'; // tests : un nom introuvable simule « aucun CLI »
  const PS = `$ErrorActionPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8
while ($true) {
  if (-not (Get-Process -Id ${process.pid})) { exit }
  $all = Get-CimInstance Win32_Process -Property ProcessId,Name,CommandLine,CreationDate
  $cli = @()
  foreach ($p in $all) {
    if ($p.Name -notmatch '${NOMS_CLI.replace(/'/g, "''")}') { continue }
    if ($p.CommandLine -match '--chrome-native-host') { continue }
    $dep = 0; if ($p.CreationDate) { $dep = [int64](($p.CreationDate.ToUniversalTime() - [datetime]'1970-01-01').TotalMilliseconds) }
    $cli += ,@{ pid = [int]$p.ProcessId; nom = [string]$p.Name; ligne = [string]$p.CommandLine; depuis = $dep }
  }
  '@@' + (ConvertTo-Json -Compress -Depth 5 @{ cli = $cli })
  Start-Sleep -Seconds 10
}`;
  // Marqueur CLI (21 h 01) : qui utilise un CLI en ce moment. En mémoire seulement (jamais sur disque) ; servi par /api/bureau et /api/flux.
  //   parBot : { <nom du bot>: { outil, depuis (ISO), passe } } (un CLI dont le bot est introuvable est ignoré).
  const MARQ = { parBot: {} };
  function resoudreBot(s) { // nom ou alias (insensible à la casse et aux accents) -> nom affiché du bot (scène d'abord)
    const k = norm(s); if (!k) return '';
    const groupes = [];
    for (const e of (POSTES.scene && POSTES.scene.elements) || []) if (e.bot) groupes.push([e.bot.nom, e.id].concat(e.bot.alias || []));
    for (const p of POSTES.postes || []) if (p.bot) groupes.push([p.bot.nom, p.bot.cle].concat(p.bot.alias || []));
    for (const it of POSTES.itinerants || []) groupes.push([it.nom, it.cle].concat(it.alias || []));
    for (const g of groupes) if (g.some(x => norm(x) === k)) return g[0];
    return '';
  }
  function majMarqueurs(cli) {
    const parBot = {};
    for (const c of cli) {
      const x = T.lireCli(c, resoudreBot, botProbable); if (!x || !x.bot) continue;
      const o = { outil: x.outil, depuis: x.depuis ? new Date(x.depuis).toISOString() : '', passe: x.passe };
      const d = parBot[x.bot]; // plusieurs processus du même bot (CLI + sous-agent) : le plus ancien
      if (!d || (o.depuis && o.depuis < d.depuis)) parBot[x.bot] = o;
    }
    if (JSON.stringify({ parBot }) === JSON.stringify(MARQ)) return;
    MARQ.parBot = parBot;
    ev.emit('cli', MARQ);
  }

  let releveur = null;
  function demarrerReleve() {
    try { releveur = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', PS], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); }
    catch (e) { setTimeout(demarrerReleve, 30000).unref(); return; }
    let tampon = '';
    releveur.stdout.on('data', b => {
      tampon += b.toString('utf8'); const l = tampon.split(/\r?\n/); tampon = l.pop();
      for (const x of l) {
        if (!x.startsWith('@@')) continue;
        let r; try { r = JSON.parse(x.slice(2)); } catch (e) { continue; }
        majMarqueurs([].concat(r.cli || []));
      }
    });
    releveur.on('error', () => { /* l'événement exit relance */ });
    releveur.on('exit', () => { releveur = null; majMarqueurs([]); setTimeout(demarrerReleve, 30000).unref(); });
  }
  demarrerReleve();
  process.on('exit', () => { if (releveur) try { releveur.kill(); } catch (e) { /* rien */ } });

  demarrerArborescence();
  verifierRegistres();
  // Le papier lui-même : s'il apparaît, change ou disparaît, on recharge les règles et on refait un scan complet.
  const sigRef = () => CANDIDATS.map(sig).join('|'); let derniereSigRef = sigRef();
  setInterval(() => { const s = sigRef(); if (s !== derniereSigRef) { derniereSigRef = s; demarrerArborescence(); } }, 2000);
  // postes.js (bots connus) relu s'il change.
  let sigPostes = sig(require('./postes-fichier.js').fichierPostes());
  setInterval(() => { const s = sig(require('./postes-fichier.js').fichierPostes()); if (s !== sigPostes) { sigPostes = s; POSTES = lirePostes(); verifierRegistres(); } }, 2000);

  // ---------- Arbre réel (lecture seule) pour le panneau ----------
  // Jamais dépliés ni listés à l'intérieur : dépôt git, dépendances, et tout ce qui ressemble à des secrets (.keys, .env, .ssh…).
  const FERME = /(^|\/)(\.git|node_modules|\.keys|\.ssh|\.gnupg|\.env[^/]*|secrets?)$/i;
  function arbre(sous) {
    sous = String(sous || '').split('\\').join('/').replace(/^\/+|\/+$/g, '');
    if (sous.split('/').includes('..') || sous.split('/').some((x, k, a) => FERME.test(a.slice(0, k + 1).join('/')))) throw Object.assign(new Error('chemin refusé'), { statut: 403 });
    const base = ref.racine, dir = path.resolve(base, sous);
    if (dir !== base && !dir.startsWith(base + path.sep)) throw Object.assign(new Error('chemin refusé'), { statut: 403 });
    let l; try { l = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return { ok: false, erreur: 'illisible : ' + (e.code || e.message), entrees: [] }; }
    const parConflit = new Map(); for (const c of conflits.values()) if (c.source === 'arborescence') parConflit.set(c.chemin, (parConflit.get(c.chemin) || []).concat(c));
    const entrees = [];
    for (const e of l) {
      const r = (sous ? sous + '/' : '') + e.name;
      const ign = FERME.test(r), exclu = !ign && !!ref.regles && ignore(r);
      const o = { nom: e.name, chemin: r, dossier: e.isDirectory(), ignore: ign, exclu };
      if (o.dossier) { const ici = parConflit.get(r) || []; o.conflits = ici.length; if (ici.length) o.regle = ici.map(x => x.regle).join(' · '); for (const k of parConflit.keys()) if (k.startsWith(r + '/')) o.conflits += parConflit.get(k).length; }
      else { try { o.taille = fs.statSync(path.join(dir, e.name)).size; } catch (x) { o.taille = 0; } const c = parConflit.get(r); if (c) o.conflits = c.map(x => ({ id: x.id, type: x.type, regle: x.regle })); }
      entrees.push(o);
    }
    entrees.sort((a, b) => (b.dossier - a.dossier) || a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }));
    return { ok: true, sous, racine: base, total: entrees.length, entrees: entrees.slice(0, 600) };
  }

  return {
    ev, etat: () => etat, conflits: listeConflits, stats: () => Object.assign({ registres: REG.map(r => ({ cle: r.cle, chemin: r.f, sig: sigs.get(r.cle) })) }, stats),
    reference: () => ({ etat: ref.etat, chemin: ref.chemin ? rel(ref.chemin) : '', essayes: ref.essayes.map(rel), erreur: ref.erreur, racine: ref.racine, scan: ref.scan,
      regles: ref.regles ? { permis: ref.regles.brut.permis || [], ignorer: ref.regles.brut.ignorer || [], exclus: ref.regles.brut.exclus || [], noms: ref.regles.brut.noms || [], assets: ref.regles.brut.assets || null,
        nDossiers: ref.regles.dossiers ? ref.regles.dossiers.size - 1 : 0, prise_le: ref.regles.brut.prise_le || '', compte: ref.regles.brut.compte || null, titre: ref.regles.brut.titre || '' } : null,
      fichierConflits: FICHIER_CONFLITS }),
    arbre, fichierConflits: FICHIER_CONFLITS,
    cli: () => ({ parBot: MARQ.parBot }),
  };
};
module.exports.collecterNomsBots = collecterNomsBots;

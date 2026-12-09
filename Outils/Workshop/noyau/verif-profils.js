// Vérifie les profils de bots contre gabarit-profils.txt (audit JAP-53, T-000741) : chaque profil porte le bloc commun
// (Garde-fous, règle dite une fois, Noms) mot pour mot ; la phrase Genie est facultative, mais exacte si elle est là ; les écarts
// documentés (un bot itinérant, un bot de sons…) passent seulement s'ils restent exacts. Un profil qui parle encore de « prochaine », de
// RYTHME.md ou de la vitesse de l'équipe est un écart (c'est Genie qui donne la tâche, noyau/genie.js). Lecture seule : n'écrit jamais un profil. --generer écrit le bloc d'un bot sur stdout.
//   node Outils/Workshop/noyau/verif-profils.js [--racine <Grok_Engine>] [--json] <fichier.txt|dossier> ...
//   node Outils/Workshop/noyau/verif-profils.js [--racine <Grok_Engine>] --generer <bot>
//   Code de sortie : 0 = tout conforme ; 1 = au moins un écart ; 2 = usage.
'use strict';
const fs = require('fs');
const path = require('path');

const BLOCS = ['garde-fous', 'genie', 'regle', 'noms'];
const FACULTATIFS = new Set(['genie']); // absent : permis ; présent : mot pour mot
const NOM = { 'garde-fous': 'Garde-fous', genie: 'phrase Genie', regle: 'règle dite une fois', noms: 'Noms' };
// Trace d'un bloc dans un profil, même s'il a dérivé : sert à distinguer « dérivé » de « manquant », et à repérer un bloc interdit.
const TRACE = {
  'garde-fous': /^\s*Garde-fous\s*:/m,
  genie: /Quand Genie te réveille|genie\.js (?:finir|bloquer)/,
  regle: /dite une fois reste la règle/,
  noms: /^\s*Noms\s*:/m,
};
const AUCUN = '(aucun)';
// Ce qu'un profil ne dit plus : c'est Genie qui choisit la tâche et réveille le bot (décision du 5 déc. 2026).
const INTERDITS = [
  [/prochaine/i, '« prochaine » (le bot ne demande pas sa tâche : Genie la donne)'],
  [/RYTHME\.md/i, 'renvoi à RYTHME.md (supprimé)'],
  [/\b(?:vitesse|rythme)\s+(?:de\s+l['’]équipe|de\s+l['’]atelier|des\s+bots|global(?:e)?)/i, 'mention de la vitesse de l\'équipe (elle vit dans Genie)'],
  [/\bVITESSE\s+[A-Z]|\b(?:[Ii]ronman|IRONMAN|[Mm]arathon|MARATHON)\b/,'mention d\'un état de la vitesse (il vit dans Genie)'],
];
const lire = f => fs.readFileSync(f, 'utf8').replace(/^﻿/, '').replace(/\r\n?/g, '\n');

function cheminGabarit(racine) {
  return path.join(racine || require('./chemins.js').ENGINE, 'Sources', 'Gabarits_Maitre', 'gabarit-profils.txt');
}

// Gabarit → { canon: { bloc: texte }, ecarts: { bot: { bloc: texte | null } } } (null = le bot n'a pas ce bloc).
function chargerGabarit(fichier) {
  const canon = {}, ecarts = {};
  let cle = null, buf = [];
  const fermer = () => {
    if (!cle) return;
    const t = buf.join('\n').replace(/\s+$/, '');
    const [a, b] = cle.includes(':') ? cle.split(':') : [null, cle];
    if (!BLOCS.includes(b)) throw new Error('bloc inconnu dans le gabarit : [' + cle + ']');
    if (a) (ecarts[a] = ecarts[a] || {})[b] = t === AUCUN ? null : t;
    else canon[b] = t;
  };
  for (const l of lire(fichier).split('\n')) {
    const m = l.match(/^\[([a-z0-9-]+(?::[a-z-]+)?)\]\s*$/);
    if (m) { fermer(); cle = m[1]; buf = []; }
    else if (cle) buf.push(l);
    // avant la première section : en-tête (#), ignoré
  }
  fermer();
  for (const b of BLOCS) if (!canon[b]) throw new Error('bloc canonique absent du gabarit : [' + b + ']');
  return { canon, ecarts };
}

const avecSlug = (t, bot) => t.split('{{bot}}').join(bot);

// Texte attendu de chaque bloc pour un bot (null = interdit).
function attendu(g, bot) {
  const out = {};
  for (const b of BLOCS) {
    const e = g.ecarts[bot];
    const t = e && b in e ? e[b] : g.canon[b];
    out[b] = t === null ? null : avecSlug(t, bot);
  }
  return out;
}

function generer(g, bot) {
  const a = attendu(g, bot);
  return BLOCS.filter(b => a[b] !== null).map(b => a[b]).join('\n\n') + '\n';
}

function verifierTexte(g, bot, texte) {
  const a = attendu(g, bot);
  const ecarts = [];
  for (const b of BLOCS) {
    const voulu = a[b];
    if (voulu === null) {
      if (TRACE[b].test(texte)) ecarts.push({ bloc: b, type: 'interdit', detail: bot + ' ne doit pas avoir de bloc ' + NOM[b] });
      continue;
    }
    if (texte.includes(voulu)) continue;
    if (FACULTATIFS.has(b) && !TRACE[b].test(texte)) continue; // facultatif et absent : permis
    // Variante d'un autre bot (ou le canonique à la place d'un écart documenté) ?
    const autres = [g.canon[b], ...Object.values(g.ecarts).map(e => e[b])]
      .filter(t => typeof t === 'string').map(t => avecSlug(t, bot)).filter(t => t !== voulu);
    if (autres.some(t => texte.includes(t))) ecarts.push({ bloc: b, type: 'emprunte', detail: NOM[b] + ' d\'un autre profil' });
    else if (TRACE[b].test(texte)) ecarts.push({ bloc: b, type: 'derive', detail: NOM[b] + ' présent mais différent du gabarit' });
    else ecarts.push({ bloc: b, type: 'manquant', detail: NOM[b] + ' absent' });
  }
  for (const [re, detail] of INTERDITS) if (re.test(texte)) ecarts.push({ bloc: 'interdit', type: 'interdit', detail });
  return ecarts;
}

function fichiersDe(cibles) {
  const out = [];
  for (const c of cibles) {
    const s = fs.statSync(c);
    if (s.isDirectory()) { for (const f of fs.readdirSync(c).sort()) if (/\.txt$/i.test(f) && fs.statSync(path.join(c, f)).isFile()) out.push(path.join(c, f)); }
    else out.push(c);
  }
  return out;
}

function verifier(g, cibles) {
  const ecarts = [];
  let vus = 0;
  for (const f of fichiersDe(cibles)) {
    vus++;
    const bot = path.basename(f).replace(/\.[^.]+$/, '').toLowerCase();
    for (const e of verifierTexte(g, bot, lire(f))) ecarts.push({ fichier: f, bot, ...e });
  }
  return { vus, ecarts };
}

if (require.main === module) {
  const USAGE = 'usage : verif-profils.js [--racine <Grok_Engine>] [--json] <fichier.txt|dossier> ...\n'
    + '        verif-profils.js [--racine <Grok_Engine>] --generer <bot>';
  const a = process.argv.slice(2);
  let racine = null, json = false, gen = null; const cibles = [];
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--racine') { racine = a[++i]; if (!racine) { console.error(USAGE); process.exit(2); } }
    else if (a[i] === '--json') json = true;
    else if (a[i] === '--generer') { gen = a[++i]; if (!gen) { console.error(USAGE); process.exit(2); } }
    else if (a[i].startsWith('--')) { console.error('option inconnue : ' + a[i] + '\n' + USAGE); process.exit(2); }
    else cibles.push(a[i]);
  }
  if ((gen && cibles.length) || (!gen && !cibles.length)) { console.error(USAGE); process.exit(2); }
  let g;
  try { g = chargerGabarit(cheminGabarit(racine)); }
  catch (e) { console.error('gabarit illisible : ' + e.message); process.exit(2); }
  // exitCode plutôt que exit() : la sortie standard est vidée en entier, même dans un tube.
  if (gen) { process.stdout.write(generer(g, gen.toLowerCase())); process.exitCode = 0; }
  else {
    for (const c of cibles) if (!fs.existsSync(c)) { console.error('introuvable : ' + c); process.exit(2); }
    const r = verifier(g, cibles);
    if (json) console.log(JSON.stringify(r, null, 1));
    else {
      for (const e of r.ecarts) console.log(e.fichier + '  ' + e.bot + '  ' + e.type + '  ' + e.detail);
      console.log(r.vus + ' profils lus, ' + r.ecarts.length + ' écarts.');
    }
    process.exitCode = r.ecarts.length ? 1 : 0;
  }
}
module.exports = { chargerGabarit, cheminGabarit, attendu, generer, verifierTexte, verifier, BLOCS, INTERDITS };

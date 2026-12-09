// Vérifie les renvois des textes pour agents (audit poteto, 4 déc. 2026) : un chemin cité dans un texte (règles, profils, skills, LISEZMOI)
// doit exister, et un renvoi « ligne du <jour> <mois> » doit pointer une ligne datée de REGLES-GROK-ENGINE.md.
// Remplace la prose « vérifie que le fichier existe » par un contrôle. Lecture seule : ne modifie rien.
//   node Outils/Workshop/noyau/verif-renvois.js [--racine <Grok_Engine>] [--json] <fichier.md|dossier> ...
//   Code de sortie : 0 = tout résout ; 1 = au moins un renvoi mort ; 2 = usage.
'use strict';
const fs = require('fs');
const path = require('path');

const RACINES = ['Regles', 'Outils', 'Catalogue', 'Mecanismes', 'Sources', 'Jeux', 'Archives', 'Plugins', 'personnages', '.keys'];
const MOIS = { janv: 1, 'févr': 2, fevr: 2, mars: 3, avr: 4, mai: 5, juin: 6, juil: 7, 'août': 8, aout: 8, sept: 9, oct: 10, nov: 11, 'déc': 12, dec: 12 };
const RE_CHEMIN = new RegExp('(?:^|[\\s`(«"\'])((?:' + RACINES.map(r => r.replace('.', '\\.')).join('|') + ')(?:[\\\\/][^\\s`)»"\',;:]+)+)', 'g');
const RE_LIGNE = /ligne du (\d{1,2})(?:er)? (janv|févr|fevr|mars|avr|mai|juin|juil|août|aout|sept|oct|nov|déc|dec)\.?/g;

function fichiersDe(cibles) {
  const out = [];
  const voir = p => {
    const s = fs.statSync(p);
    if (s.isDirectory()) for (const f of fs.readdirSync(p)) voir(path.join(p, f));
    else if (/\.(md|txt|json)$/i.test(p)) out.push(p);
  };
  for (const c of cibles) voir(c);
  return out;
}
function nettoyer(c) { return c.replace(/[.\]]+$/, '').replace(/\\/g, '/').replace(/\/+$/, ''); }
const gabarit = c => /[<>*{}…]|\.\.\.|\bX\b|<bot>/.test(c);

// Dates (AAAA-MM-JJ) des lignes de REGLES-GROK-ENGINE.md, y compris « ; précisée le … ».
function datesRegles(racine) {
  // Sources/Regles/ depuis le 6 déc. 2026 ; Regles/ pour un dépôt plus ancien.
  const f = [path.join(racine, 'Sources', 'Regles', 'REGLES-GROK-ENGINE.md'), path.join(racine, 'Regles', 'REGLES-GROK-ENGINE.md')].find(c => fs.existsSync(c));
  if (!f) return null;
  const d = new Set();
  for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
    const cell = l.startsWith('|') ? l.split('|')[1] || '' : '';
    for (const m of cell.matchAll(/2026-(\d\d)-(\d\d)/g)) d.add(Number(m[1]) + '-' + Number(m[2]));
  }
  return d;
}

function verifier(racine, cibles) {
  const dates = datesRegles(racine);
  const morts = [];
  let vus = 0;
  for (const f of fichiersDe(cibles)) {
    const lignes = fs.readFileSync(f, 'utf8').split('\n');
    lignes.forEach((l, i) => {
      if (/~~/.test(l)) return; // texte barré : déjà retiré
      const candidats = [];
      // Entre backticks, un chemin peut contenir des espaces (`Jeux/Space Junker/OUTILS.md`) ; hors backticks, il s'arrête à l'espace.
      const horsCode = l.replace(/`([^`]+)`/g, (t, c) => { if (RACINES.some(r => c.startsWith(r + '/') || c.startsWith(r + '\\'))) candidats.push(c.split(' (')[0]); return ' '; });
      for (const m of horsCode.matchAll(RE_CHEMIN)) candidats.push(m[1]);
      for (const brut of candidats) {
        const c = nettoyer(brut);
        if (gabarit(c)) continue;
        vus++;
        if (!fs.existsSync(path.join(racine, c))) morts.push({ fichier: f, ligne: i + 1, type: 'chemin', renvoi: c });
      }
      if (dates) for (const m of l.matchAll(RE_LIGNE)) {
        vus++;
        const k = MOIS[m[2]] + '-' + Number(m[1]);
        if (!dates.has(k)) morts.push({ fichier: f, ligne: i + 1, type: 'ligne-regles', renvoi: m[0] });
      }
    });
  }
  return { vus, morts };
}

if (require.main === module) {
  const a = process.argv.slice(2);
  let racine = process.cwd(), json = false; const cibles = [];
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--racine') racine = a[++i];
    else if (a[i] === '--json') json = true;
    else cibles.push(a[i]);
  }
  if (!cibles.length) { console.error('usage : verif-renvois.js [--racine <dir>] [--json] <fichier|dossier> ...'); process.exit(2); }
  const r = verifier(racine, cibles);
  if (json) console.log(JSON.stringify(r, null, 1));
  else {
    for (const m of r.morts) console.log(m.fichier + ':' + m.ligne + '  ' + m.type + '  ' + m.renvoi);
    console.log(r.vus + ' renvois lus, ' + r.morts.length + ' morts.');
  }
  process.exit(r.morts.length ? 1 : 0);
}
module.exports = { verifier, datesRegles };

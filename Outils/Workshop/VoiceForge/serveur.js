// Voice Forge : laboratoire de voix. Voix = speechSynthesis du navigateur (local, gratuit) ; échantillons sonores :
// voix Windows (System.Speech, local, sans navigateur), enregistrement du micro ou fichier importé.
// Fournisseurs de voix en ligne : adaptateurs désactivés (noyau/fournisseurs.js). Rien n'est supprimé.
'use strict';
// Messages affichés par la page (erreurs) : langue de l'interface (noyau/langue, clés voiceforge.srv.*).
const LT = (k, v) => require('../noyau/langue/serveur.js').t('voiceforge.srv.' + k, v);
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const N = require('../noyau/noyau.js');

let four = null;
try { four = require('../noyau/fournisseurs.js'); } catch (e) { /* pas là : l'inventaire suffit */ }

const num = (v, d, a, b) => { v = Number(v); return isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
const txt = (v, max) => String(v === undefined || v === null ? '' : v).slice(0, max || 500);
const AUJ = () => new Date().toISOString().slice(0, 10);
const EXT_SON = ['.wav', '.mp3', '.ogg', '.m4a', '.flac'];
const MAX_SON = 25 * 1024 * 1024;
const STATUTS = ['a-valider', 'retenu', 'a-corriger', 'elimine'];

const liste = (t, n) => (Array.isArray(t) ? t : String(t || '').split(/[,;]/)).map(x => txt(x, 60).trim().toLowerCase()).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).slice(0, n || 30);
function stats(s) {
  const o = {};
  if (s && typeof s === 'object') for (const k of Object.keys(s).slice(0, 30)) { const v = Number(s[k]); const n = txt(k, 40).trim(); if (n && isFinite(v)) o[n] = v; }
  return o;
}
function nettoyerFiche(c) {
  const rep = Array.isArray(c.repliques) ? c.repliques.map(x => txt(x, 300).trim()).filter(Boolean).slice(0, 200) : [];
  const tags = Array.isArray(c.tags) ? c.tags.map(x => txt(x, 40).trim()).filter(Boolean).slice(0, 30) : [];
  return {
    type: 'voix',
    voix_systeme: txt(c.voix_systeme, 200), langue: txt(c.langue, 20),
    vitesse: num(c.vitesse, 1, 0.1, 10), hauteur: num(c.hauteur, 1, 0, 2), volume: num(c.volume, 1, 0, 1),
    accent: txt(c.accent, 200), personnalite: txt(c.personnalite, 1000), texte_essai: txt(c.texte_essai, 1000),
    repliques: rep, notes: txt(c.notes, 2000), tags,
    contextes: liste(c.contextes), contextes_interdits: liste(c.contextes_interdits), stats: stats(c.stats),
    echantillons: [], personnages: [], repertoire: [],
  };
}
const STATUTS_REP = ['a-ecouter', 'retenue', 'a-corriger', 'ecartee'];
const idRep = () => 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// Liste de répliques depuis un .txt / .md : une par ligne ; « texte | contexte | émotion » accepté ;
// puces (-, *, 1.), citations (>), titres (#) et lignes vides ignorés.
function lignesRepliques(contenu) {
  const out = [];
  for (let l of String(contenu).replace(/^﻿/, '').split(/\r?\n/)) {
    l = l.trim();
    if (!l || /^#{1,6}\s/.test(l) || /^(---+|\*\*\*+|```.*)$/.test(l)) continue;
    l = l.replace(/^(?:[-*+]|\d+[.)])\s+/, '').replace(/^>\s*/, '').trim();
    if (!l) continue;
    const p = l.split('|').map(x => x.trim());
    out.push({ texte: txt(p[0], 300), contexte: txt(p[1] || '', 80), emotion: txt(p[2] || '', 40) });
    if (out.length >= 300) break;
  }
  return out;
}
function vue(a) {
  const ech = (a.echantillons || []).map(e => Object.assign({}, e, { abs: path.join(a.chemin, e.fichier || '') }));
  return { chemin: a.chemin, id: a.id, nom: a.nom, statut: a.statut, tags: a.tags || [], corrections: a.corrections || [],
    voix_systeme: a.voix_systeme, langue: a.langue, vitesse: a.vitesse, hauteur: a.hauteur, volume: a.volume, accent: a.accent,
    personnalite: a.personnalite, texte_essai: a.texte_essai, repliques: a.repliques || [], notes: a.notes || '',
    version_de: a.version_de || '', contextes: a.contextes || [], contextes_interdits: a.contextes_interdits || [], stats: a.stats || {},
    repertoire: (a.repertoire || []).map(r => Object.assign({}, r, { abs: r.fichier ? path.join(a.chemin, r.fichier) : '' })),
    echantillons: ech, personnages: a.personnages || [], peut_annuler: (a.historique || []).some(h => h.geste) };
}
function lireVoix(chemin) {
  if (!N.sousLeCatalogue(chemin)) throw Object.assign(new Error('chemin invalide'), { statut: 400 });
  const f = N.lireJson(path.join(chemin, 'fiche.json'));
  if (f.type !== 'voix') throw new Error(LT('pasVoix'));
  return f;
}
const voixParId = id => id ? N.listerArticles({ type: 'voix' }).find(x => x.id === id) : null;
function persoLu(chemin) {
  if (!N.sousLeCatalogue(chemin)) throw new Error(LT('persoHors'));
  const f = N.lireJson(path.join(chemin, 'fiche.json'));
  if (f.type !== 'personnage') throw new Error(LT('pasPerso'));
  return f;
}
// annulation : chaque geste empile de quoi revenir (dans la fiche, survit à l'arrêt du serveur)
function empiler(o, action, note, annuler) {
  (o.historique = o.historique || []).push({ date: AUJ(), action, note: note || '', geste: true, annuler });
  const g = o.historique.filter(h => h.geste);
  if (g.length > 50) { const i = o.historique.indexOf(g[0]); o.historique[i] = Object.assign({}, o.historique[i], { geste: false }); }
}
function rendre(res, chemin, extra) {
  const f = N.lireJson(path.join(chemin, 'fiche.json'));
  N.envoyer(res, 200, Object.assign({ ok: true, voix: vue(Object.assign({}, f, { chemin })) }, extra || {}));
  return true;
}
function dureeWav(buf) {
  try {
    if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') return null;
    let o = 12, byteRate = 0;
    while (o + 8 <= buf.length) {
      const id = buf.toString('ascii', o, o + 4), n = buf.readUInt32LE(o + 4);
      if (id === 'fmt ') byteRate = buf.readUInt32LE(o + 16);
      if (id === 'data') return byteRate ? Math.round(Math.min(n, buf.length - o - 8) / byteRate * 100) / 100 : null;
      o += 8 + n + (n % 2);
    }
  } catch (e) { /* illisible */ }
  return null;
}

// ---------- Voix Windows (System.Speech) : liste et synthèse en fichier .wav, sans navigateur ----------
let cacheVoixSys = null;
function ps(script, env, cb) {
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
    { env: Object.assign({}, process.env, env || {}), timeout: 60000, maxBuffer: 1 << 20, windowsHide: true }, (e, so, se) => cb(e, String(so || ''), String(se || '')));
}
function voixSysteme(cb) {
  if (cacheVoixSys) return cb(null, cacheVoixSys);
  if (process.platform !== 'win32') return cb(null, []);
  ps("Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; " +
    "$s.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object { $_.VoiceInfo.Name + '|' + $_.VoiceInfo.Culture.Name + '|' + $_.VoiceInfo.Gender }", {}, (e, so) => {
    if (e) return cb(e);
    cacheVoixSys = so.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => { const p = l.split('|'); return { nom: p[0], langue: p[1], genre: p[2] }; });
    cb(null, cacheVoixSys);
  });
}
function synthese(opt, cb) {
  if (process.platform !== 'win32') return cb(new Error(LT('windowsSeul')));
  const sortie = path.join(os.tmpdir(), 'voiceforge-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6) + '.wav');
  const script = "Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; " +
    "if ($env:VF_VOIX) { try { $s.SelectVoice($env:VF_VOIX) } catch { } } " +
    "$s.SetOutputToWaveFile($env:VF_SORTIE); " +
    "$t = [System.Security.SecurityElement]::Escape($env:VF_TEXTE); $lang = $s.Voice.Culture.Name; " +
    "$ssml = '<speak version=\"1.0\" xmlns=\"http://www.w3.org/2001/10/synthesis\" xml:lang=\"' + $lang + '\"><prosody rate=\"' + $env:VF_RATE + '\" pitch=\"' + $env:VF_PITCH + '\" volume=\"' + $env:VF_VOL + '\">' + $t + '</prosody></speak>'; " +
    "$s.SpeakSsml($ssml); $s.Dispose(); [Console]::Out.Write($lang)";
  const pct = x => (x >= 0 ? '+' : '') + Math.round(x) + '%';
  ps(script, { VF_VOIX: opt.voix || '', VF_SORTIE: sortie, VF_TEXTE: opt.texte,
    VF_RATE: pct((opt.vitesse - 1) * 100), VF_PITCH: pct((opt.hauteur - 1) * 50), VF_VOL: String(Math.round(opt.volume * 100)) }, (e, so, se) => {
    if (e) { try { fs.unlinkSync(sortie); } catch (x) { /* */ } return cb(new Error(LT('synthImpossible', { e: se.split(/\r?\n/)[0] || e.message }))); }
    try { const buf = fs.readFileSync(sortie); try { fs.unlinkSync(sortie); } catch (x) { /* temp à nous */ } cb(null, buf, so.trim()); } catch (x) { cb(x); }
  });
}
// Range un échantillon dans la fiche (fichier gardé pour toujours ; seule la référence peut être annulée)
function ajouterEchantillon(chemin, nomFichier, buf, source, note) {
  const f = N.ecrireFichierArticle(chemin, 'Echantillons', nomFichier, buf.toString('base64'));
  const e = { fichier: path.relative(chemin, f).replace(/\\/g, '/'), source, date: AUJ(), duree: path.extname(f).toLowerCase() === '.wav' ? dureeWav(buf) : null, note: txt(note, 200) };
  N.majFiche(chemin, o => {
    const avant = JSON.parse(JSON.stringify(o.echantillons || []));
    (o.echantillons = o.echantillons || []).push(e);
    empiler(o, 'échantillon (' + source + ')', e.fichier, { type: 'champs', avant: { echantillons: avant } });
  });
  return e;
}

const CO = () => require('../noyau/composition.js'); // personnages : composition dans classeur.db
function api(req, res, u, c) {
  const p = u.pathname, E = N.envoyer;
  if (four && four.routes(req, res, u, c, { outil: 'voix' })) return true;
  if (req.method === 'GET') {
    if (p === '/api/voix') {
      const q = N.slug(u.searchParams.get('q') || '').toLowerCase();
      const brut = (u.searchParams.get('q') || '').toLowerCase().trim();
      let l = N.listerArticles({ rayon: 'Voix', type: 'voix' }); // toutes les voix du Catalogue (Sons/Voix) ; type « voix », « Sons/Voix » ou absent (catalogue.js typeOk)
      if (brut) l = l.filter(a => (a.nom || '').toLowerCase().includes(brut) || (a.tags || []).some(t => t.toLowerCase().includes(brut)) || (q && N.slug(a.nom).toLowerCase().includes(q)));
      if (u.searchParams.get('acorriger')) l = l.filter(a => a.statut === 'a-corriger');
      l.sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'fr'));
      E(res, 200, { voix: l.map(vue) }); return true;
    }
    if (p === '/api/personnages') { // les personnages du Classeur (composition : noyau/composition.js), la même liste que SoulForge
      E(res, 200, { personnages: CO().lister().map(x => ({ chemin: x.personnage.id, id: x.personnage.id, nom: x.personnage.nom, sexe: null, voix: x.voix ? { id: x.voix, nom: String(x.voix).split('/').pop() } : null })) });
      return true;
    }
    if (p === '/api/voix/systeme') { // voix installées dans Windows, lues sans navigateur
      voixSysteme((e, l) => E(res, e ? 500 : 200, e ? { erreur: 'voix Windows illisibles : ' + e.message } : { ok: true, voix: l }));
      return true;
    }
    return false;
  }

  if (p === '/api/voix/creer') {
    const nom = txt(c.nom, 100).trim();
    if (!nom) { E(res, 400, { erreur: 'nom requis' }); return true; }
    const f = nettoyerFiche(c);
    if (c.version_de) f.version_de = txt(c.version_de, 200);
    f.origine = 'Voice Forge (voix du navigateur)';
    const r = N.creerArticle({ rayon: 'Voix', nom, fiche: f });
    N.journal('voiceforge', 'creer', nom);
    E(res, 200, { ok: true, voix: vue(Object.assign({}, r.fiche, { chemin: r.chemin })) }); return true;
  }

  if (p === '/api/voix/maj') { // nom, tags, statut (+ note), notes, contextes, contextes interdits, stats ; annulable
    const a = lireVoix(String(c.chemin || ''));
    if (c.statut !== undefined && !STATUTS.includes(c.statut)) { E(res, 400, { erreur: 'statut invalide' }); return true; }
    if (c.statut === 'a-corriger' && !txt(c.note, 1000).trim()) { E(res, 400, { erreur: LT('noteRequise') }); return true; }
    N.majFiche(c.chemin, o => {
      const avant = {}, quoi = [];
      const poser = (k, v) => { avant[k] = o[k] === undefined ? null : JSON.parse(JSON.stringify(o[k])); o[k] = v; quoi.push(k); };
      if (c.nom !== undefined) { const n = txt(c.nom, 100).trim(); if (n && n !== o.nom) poser('nom', n); }
      if (c.tags !== undefined) poser('tags', (Array.isArray(c.tags) ? c.tags : String(c.tags).split(',')).map(x => txt(x, 40).trim()).filter(Boolean).slice(0, 30));
      if (c.contextes !== undefined) poser('contextes', liste(c.contextes));
      if (c.contextes_interdits !== undefined) poser('contextes_interdits', liste(c.contextes_interdits));
      if (c.stats !== undefined) poser('stats', stats(c.stats));
      if (c.notes !== undefined) poser('notes', txt(c.notes, 2000));
      if (c.statut !== undefined) {
        poser('statut', c.statut);
        if (c.statut === 'a-corriger') poser('corrections', (o.corrections || []).concat([{ date: AUJ(), note: txt(c.note, 1000).trim() }]));
      }
      if (quoi.length) empiler(o, 'maj: ' + quoi.join(', ') + (c.statut ? ' (' + c.statut + ')' : ''), c.note, { type: 'champs', avant });
    });
    N.journal('voiceforge', 'maj', a.nom);
    return rendre(res, c.chemin);
  }

  if (p === '/api/voix/echantillon') { // ajoute un échantillon : fichier envoyé (micro ou import)
    const a = lireVoix(String(c.chemin || ''));
    const nf = String(c.nomFichier || 'echantillon.wav'), ext = path.extname(nf).toLowerCase();
    if (!EXT_SON.includes(ext)) { E(res, 400, { erreur: LT('formatRefuse') }); return true; }
    const buf = Buffer.from(String(c.base64 || ''), 'base64');
    if (!buf.length) { E(res, 400, { erreur: LT('vide') }); return true; }
    if (buf.length > MAX_SON) { E(res, 400, { erreur: LT('tropGros') }); return true; }
    if (ext === '.wav' && dureeWav(buf) === null) { E(res, 400, { erreur: LT('wavIllisible') }); return true; }
    ajouterEchantillon(c.chemin, nf, buf, c.source === 'micro' ? 'micro' : 'import', c.note);
    N.journal('voiceforge', 'echantillon', a.nom);
    return rendre(res, c.chemin);
  }
  if (p === '/api/voix/synthese') { // fabrique un échantillon avec la voix Windows (sans navigateur) ; ajoute à la fiche si chemin
    const texte = txt(c.texte, 1000).trim();
    if (!texte) { E(res, 400, { erreur: 'texte requis' }); return true; }
    let chemin = '';
    if (c.chemin) { try { lireVoix(String(c.chemin)); chemin = String(c.chemin); } catch (e) { E(res, 400, { erreur: e.message }); return true; } }
    synthese({ texte, voix: txt(c.voix_systeme, 200), vitesse: num(c.vitesse, 1, 0.5, 2), hauteur: num(c.hauteur, 1, 0, 2), volume: num(c.volume, 1, 0, 1) }, (e, buf, langue) => {
      if (e) return E(res, 500, { erreur: e.message });
      if (!chemin) return E(res, 200, { ok: true, duree: dureeWav(buf), octets: buf.length, langue });
      try {
        ajouterEchantillon(chemin, 'voix-systeme.wav', buf, 'systeme', 'Voix Windows : ' + txt(c.voix_systeme, 100));
        N.journal('voiceforge', 'synthese', chemin);
        rendre(res, chemin, { duree: dureeWav(buf), langue });
      } catch (x) { E(res, 500, { erreur: x.message }); }
    });
    return true;
  }

  // ---------- Répertoire de répliques (palier 2) : texte, contexte, émotion, échantillon, statut ----------
  if (p.startsWith('/api/voix/repliques/')) {
    const a = lireVoix(String(c.chemin || ''));
    const act = p.slice('/api/voix/repliques/'.length);
    const pose = (quoi, fn) => N.majFiche(c.chemin, o => {
      const avant = JSON.parse(JSON.stringify(o.repertoire || []));
      o.repertoire = o.repertoire || []; fn(o.repertoire, o);
      empiler(o, 'répliques : ' + quoi, '', { type: 'champs', avant: { repertoire: avant } });
    });
    if (act === 'ajouter' || act === 'importer') {
      let lignes;
      if (act === 'ajouter') lignes = [{ texte: txt(c.texte, 300).trim(), contexte: txt(c.contexte, 80).trim(), emotion: txt(c.emotion, 40).trim() }];
      else lignes = lignesRepliques(String(c.contenu || ''));
      lignes = lignes.filter(l => l.texte);
      if (!lignes.length) { E(res, 400, { erreur: act === 'ajouter' ? LT('texteRequis') : LT('aucuneLigne') }); return true; }
      let ajoutees = 0, doublons = 0;
      pose((act === 'ajouter' ? 'ajout' : 'import de ' + lignes.length), (rep) => {
        for (const l of lignes) {
          if (rep.length >= 300) break;
          if (rep.some(r => r.texte.toLowerCase() === l.texte.toLowerCase())) { doublons++; continue; }
          rep.push({ id: idRep(), texte: l.texte, contexte: l.contexte || '', emotion: l.emotion || '', statut: 'a-ecouter', note: '', fichier: '', duree: null, date: '' }); ajoutees++;
        }
      });
      N.journal('voiceforge', 'repliques-' + act, a.nom + ' +' + ajoutees);
      return rendre(res, c.chemin, { ajoutees, doublons });
    }
    if (act === 'modifier') {
      const r0 = (a.repertoire || []).find(r => r.id === c.id);
      if (!r0) { E(res, 404, { erreur: LT('repIntrouvable') }); return true; }
      if (c.statut !== undefined && !STATUTS_REP.includes(c.statut)) { E(res, 400, { erreur: 'statut invalide' }); return true; }
      if (c.statut === 'a-corriger' && !txt(c.note, 300).trim() && !r0.note) { E(res, 400, { erreur: LT('noteRequise') }); return true; }
      if (c.texte !== undefined && !txt(c.texte, 300).trim()) { E(res, 400, { erreur: 'texte vide' }); return true; }
      pose('modification', rep => {
        const r = rep.find(x => x.id === c.id);
        if (c.texte !== undefined && txt(c.texte, 300).trim() !== r.texte) { r.texte = txt(c.texte, 300).trim(); if (r.fichier) r.statut = 'a-ecouter', r.perime = true; }
        if (c.contexte !== undefined) r.contexte = txt(c.contexte, 80).trim();
        if (c.emotion !== undefined) r.emotion = txt(c.emotion, 40).trim();
        if (c.note !== undefined) r.note = txt(c.note, 300).trim();
        if (c.statut !== undefined) r.statut = c.statut;
      });
      return rendre(res, c.chemin);
    }
    if (act === 'generer') { // une réplique (id) ou toutes celles sans échantillon / périmées
      const rep = a.repertoire || [];
      const cibles = c.id ? rep.filter(r => r.id === c.id) : rep.filter(r => r.statut !== 'ecartee' && (!r.fichier || r.perime || c.tout));
      if (!cibles.length) { E(res, c.id ? 404 : 200, c.id ? { erreur: LT('repIntrouvable') } : { ok: true, voix: vue(Object.assign({}, a, { chemin: c.chemin })), faites: 0 }); return true; }
      const dossier = path.join(c.chemin, 'Repliques'); fs.mkdirSync(dossier, { recursive: true });
      const faits = {}; let erreur = '';
      let i = 0;
      const suite = () => {
        if (i >= cibles.length || erreur) {
          if (Object.keys(faits).length) pose('échantillons de ' + Object.keys(faits).length + ' réplique(s)', r2 => { for (const r of r2) if (faits[r.id]) Object.assign(r, faits[r.id], { perime: false }); });
          N.journal('voiceforge', 'repliques-generer', a.nom + ' ' + Object.keys(faits).length);
          if (erreur && !Object.keys(faits).length) return E(res, 500, { erreur });
          return rendre(res, c.chemin, { faites: Object.keys(faits).length, erreur });
        }
        const r = cibles[i++];
        synthese({ texte: r.texte, voix: a.voix_systeme || '', vitesse: num(a.vitesse, 1, 0.5, 2), hauteur: num(a.hauteur, 1, 0, 2), volume: num(a.volume, 1, 0, 1) }, (e, buf) => {
          if (e) { erreur = e.message; return suite(); }
          try {
            const nf = r.id + '.wav'; fs.writeFileSync(path.join(dossier, nf), buf);
            faits[r.id] = { fichier: 'Repliques/' + nf, duree: dureeWav(buf), date: AUJ(), statut: r.statut === 'retenue' || r.statut === 'a-corriger' ? 'a-ecouter' : r.statut };
          } catch (x) { erreur = x.message; }
          suite();
        });
      };
      suite();
      return true;
    }
    if (act === 'exporter') { // lot de .wav nommés voix_replique.wav, retenues seulement (ou toutes si c.toutes)
      const rep = (a.repertoire || []).filter(r => r.fichier && !r.perime && (c.toutes ? r.statut !== 'ecartee' : r.statut === 'retenue'));
      if (!rep.length) { E(res, 400, { erreur: c.toutes ? LT('aucuneEch') : LT('aucuneRetenue') }); return true; }
      const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
      const base = path.join(c.chemin, 'Lots', 'lot-' + stamp); fs.mkdirSync(base, { recursive: true });
      const sv = N.slug(a.nom).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'voix';
      const noms = [], index = [];
      rep.forEach((r, k) => {
        const mots = N.slug(r.texte).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').slice(0, 5).join('-') || 'replique';
        let nom = sv + '_' + mots + '.wav'; if (noms.includes(nom)) nom = sv + '_' + mots + '-' + (k + 1) + '.wav';
        noms.push(nom);
        fs.copyFileSync(path.join(c.chemin, r.fichier), path.join(base, nom));
        index.push({ fichier: nom, texte: r.texte, contexte: r.contexte, emotion: r.emotion, duree: r.duree });
      });
      fs.writeFileSync(path.join(base, 'lot.json'), JSON.stringify({ voix: a.nom, voix_id: a.id, date: new Date().toISOString(), repliques: index }, null, 2));
      N.journal('voiceforge', 'repliques-exporter', a.nom + ' ' + noms.length);
      return rendre(res, c.chemin, { lot: { dossier: base, fichiers: noms } });
    }
    E(res, 404, { erreur: 'action inconnue' }); return true;
  }

  // Attribuer une voix à un personnage (le personnage reçoit `voix: {id, nom}` comme dans SoulForge ; la voix garde la liste)
  if (p === '/api/voix/attribuer' || p === '/api/voix/retirer') {
    const a = lireVoix(String(c.chemin || ''));
    // Un personnage du Classeur : la voix va dans sa COMPOSITION (une source, celle que SoulForge lit) ; la fiche de la voix garde la liste.
    let comp = null; try { comp = CO().composition(String(c.personnage || '')); } catch (e) { comp = null; }
    if (comp) {
      const att = p === '/api/voix/attribuer', relVoix = require('path').relative(N.ENGINE, require('path').resolve(String(c.chemin))).split(require('path').sep).join('/');
      if (!att && comp.voix !== relVoix) { E(res, 400, { erreur: LT('pasVoixPerso') }); return true; }
      CO().composer(comp.personnage.id, { voix: att ? relVoix : null }, 'steve');
      N.majFiche(c.chemin, o => { o.personnages = (o.personnages || []).filter(x => x.id !== comp.personnage.id); if (att) o.personnages.push({ id: comp.personnage.id, nom: comp.personnage.nom }); });
      N.journal('voiceforge', att ? 'attribuer' : 'retirer', a.nom + ' / ' + comp.personnage.nom);
      return rendre(res, c.chemin);
    }
    const pf = persoLu(String(c.personnage || ''));
    const avantVoixPerso = pf.voix ? JSON.parse(JSON.stringify(pf.voix)) : null;
    const attribuer = p === '/api/voix/attribuer';
    if (!attribuer && !(a.personnages || []).some(x => x.id === pf.id)) { E(res, 400, { erreur: LT('pasAttribuee') }); return true; }
    // l'autre voix qu'il avait perd ce personnage de sa liste
    const autre = attribuer && avantVoixPerso && avantVoixPerso.id !== a.id ? voixParId(avantVoixPerso.id) : null;
    if (autre) N.majFiche(autre.chemin, o => { o.personnages = (o.personnages || []).filter(x => x.id !== pf.id); });
    N.majFiche(c.personnage, o => {
      if (attribuer) o.voix = { id: a.id, nom: a.nom }; else if (o.voix && o.voix.id === a.id) o.voix = null;
      (o.historique = o.historique || []).push({ date: AUJ(), action: attribuer ? 'voix attribuée (Voice Forge) : ' + a.nom : 'voix retirée (Voice Forge)' });
    });
    N.majFiche(c.chemin, o => {
      const avant = JSON.parse(JSON.stringify(o.personnages || []));
      o.personnages = (o.personnages || []).filter(x => x.id !== pf.id);
      if (attribuer) o.personnages.push({ id: pf.id, nom: pf.nom });
      empiler(o, attribuer ? 'attribuer à ' + pf.nom : 'retirer de ' + pf.nom, '', { type: 'attribution', perso: c.personnage, persoId: pf.id, persoNom: pf.nom, avantVoixPerso, avantListe: avant, autreId: autre ? autre.id : '' });
    });
    N.journal('voiceforge', attribuer ? 'attribuer' : 'retirer', a.nom + ' / ' + pf.nom);
    return rendre(res, c.chemin);
  }

  if (p === '/api/voix/annuler') { // annule le dernier geste de la fiche
    const a = lireVoix(String(c.chemin || ''));
    let fait = false;
    N.majFiche(c.chemin, o => {
      const h = o.historique || [];
      for (let i = h.length - 1; i >= 0; i--) {
        const g = h[i]; if (!g.geste || !g.annuler) continue;
        const an = g.annuler;
        if (an.type === 'champs') { for (const k of Object.keys(an.avant)) { if (an.avant[k] === null) delete o[k]; else o[k] = an.avant[k]; } }
        else if (an.type === 'attribution') {
          if (N.sousLeCatalogue(an.perso) && fs.existsSync(path.join(an.perso, 'fiche.json'))) N.majFiche(an.perso, x => { x.voix = an.avantVoixPerso; });
          o.personnages = an.avantListe;
          const autre = voixParId(an.autreId);
          if (autre) N.majFiche(autre.chemin, x => { x.personnages = (x.personnages || []).filter(y => y.id !== an.persoId).concat([{ id: an.persoId, nom: an.persoNom }]); });
        }
        h.splice(i, 1); fait = true; return;
      }
    });
    if (!fait) { E(res, 400, { erreur: LT('rienAnnuler') }); return true; }
    N.journal('voiceforge', 'annuler', a.nom);
    return rendre(res, c.chemin);
  }
  return false;
}

// Seul : son propre serveur (port 47844). Dans le Workshop : un module (/m/voiceforge/), mêmes routes (noyau.moduleOutil).
const OPT = { id: 'voiceforge', nom: 'Voice Forge', port: 47844, dossierOutil: __dirname, limiteCorps: 60 * 1024 * 1024, api };
if (require.main === module) N.creerServeur(OPT);
module.exports = { dureeWav, module: () => N.moduleOutil(OPT) };

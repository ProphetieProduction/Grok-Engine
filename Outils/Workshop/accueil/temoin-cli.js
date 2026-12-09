// Lecture des CLI vivants (claude.exe / grok.exe relevés par observateur.js) : fonctions PURES, sans E/S.
// Sert au marqueur CLI de la scène (/api/flux, champ cli). Testé par test-temoin-cli.js.
'use strict';

// Ligne de commande d'un CLI -> arguments après l'exécutable (guillemets Windows simples).
function argsDe(ligne) {
  const s = String(ligne || ''), a = [];
  const re = /"((?:[^"\\]|\\.)*)"|(\S+)/g; let m;
  while ((m = re.exec(s))) a.push(m[1] !== undefined ? m[1].replace(/\\"/g, '"') : m[2]);
  return a.slice(1);
}
// Un prompt = au moins un argument qui n'est pas une option (claude -p "…", claude "…", grok -p "…").
const OPTIONS_A_VALEUR = /^--?(model|permission-mode|output-format|input-format|allowedTools|allowed-tools|disallowedTools|disallowed-tools|add-dir|cwd|max-turns|resume|r|session-id|settings|mcp-config|append-system-prompt|system-prompt|fallback-model|agents|plugin-dir|effort|directory|d|api-key|base-url)$/i;
function promptDe(ligne) {
  const a = argsDe(ligne);
  for (let k = 0; k < a.length; k++) {
    const x = a[k];
    if (/^--?[A-Za-z]/.test(x)) { if (OPTIONS_A_VALEUR.test(x) && !x.includes('=')) k++; continue; }
    if (x.trim()) return x;
  }
  return '';
}

// Lecture d'un CLI vivant (convention REGLES-GROK-ENGINE 21 h 01 : le prompt commence par « [NomDuBot] »).
// p = { nom (exe), ligne, depuis (ms) } ; resoudre(nom) -> nom canonique du bot ou '' ; probable(texte) -> nom ou ''.
// Renvoie null si le processus est à ignorer (pas de prompt, hôte natif de Chrome), sinon { bot, outil, depuis, passe, ligne }.
function lireCli(p, resoudre, probable) {
  const ligne = String((p && p.ligne) || '');
  if (/--chrome-native-host/i.test(ligne)) return null;
  const prompt = promptDe(ligne); if (!prompt) return null;
  const outil = /^grok/i.test(String(p.nom || '')) ? 'Grok CLI' : 'Claude Code';
  const brief = (/[A-Za-z]:[\\/][^"\r\n]*?[\\/]([^\\/"\r\n]+)[\\/][^\\/"\s\r\n]*\.(?:txt|md)\b/.exec(prompt) || []);
  const passe = brief[1] || '';
  let bot = '';
  const r = /\[([^\]\r\n]{2,40})\]/g; let m;
  while (!bot && (m = r.exec(prompt))) bot = (resoudre && resoudre(m[1].trim())) || '';
  if (!bot && brief[0] && probable) bot = probable(brief[0]) || ''; // repli : chemin du brief
  return { bot, outil, depuis: +p.depuis || null, passe, ligne: ligne.replace(/\s+/g, ' ').slice(0, 240) };
}

module.exports = { promptDe, lireCli };

'use strict';
// L'heure du Workshop : un seul endroit qui sait dans quel fuseau on écrit les dates.
// Fuseau = la variable WORKSHOP_TIMEZONE, sinon la clé « fuseau » de workshop.json (nom IANA, ex. Europe/London),
// sinon le fuseau de la machine. Un nom invalide est ignoré (le fuseau de la machine s'applique).
//   FUSEAU            : le nom du fuseau retenu.
//   parties(d)        : { year, month, day, hour, minute, second } à l'heure locale (chaînes à 2 chiffres).
//   isoLocal(d)       : ISO 8601 avec le décalage réel (2026-11-21T15:02:00-05:00).
//   jourLocal(d)      : AAAA-MM-JJ à l'heure locale.
const machine = Intl.DateTimeFormat().resolvedOptions().timeZone;
function valide(z) { try { new Intl.DateTimeFormat('en-US', { timeZone: z }); return true; } catch (e) { return false; } }
function choisir() {
  let cfg = '';
  try { cfg = String(require('./chemins.js').CONFIG.fuseau || ''); } catch (e) { /* pas de config */ }
  for (const z of [process.env.WORKSHOP_TIMEZONE, cfg]) if (z && valide(z)) return z;
  return machine;
}
const FUSEAU = choisir();
function parties(d) {
  const p = {};
  new Intl.DateTimeFormat('en-US', { timeZone: FUSEAU, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(d).forEach(x => { p[x.type] = x.value; });
  return p;
}
function isoLocal(d) {
  const p = parties(d);
  const loc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  const min = Math.round((loc - Math.floor(d.getTime() / 1000) * 1000) / 60000), a = Math.abs(min);
  return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute + ':' + p.second +
    (min < 0 ? '-' : '+') + String(Math.floor(a / 60)).padStart(2, '0') + ':' + String(a % 60).padStart(2, '0');
}
function jourLocal(d) { const p = parties(d || new Date()); return p.year + '-' + p.month + '-' + p.day; }
module.exports = { FUSEAU, parties, isoLocal, jourLocal };

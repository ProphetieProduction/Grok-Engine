'use strict';
// Test de heure.js : fuseau configurable (WORKSHOP_TIMEZONE), ISO 8601 avec le décalage réel, jour local, nom invalide ignoré.
const assert = require('assert');
const { spawnSync } = require('child_process');
const path = require('path');

const ici = path.join(__dirname, 'heure.js');
const lancer = (tz, code) => {
  const env = Object.assign({}, process.env); delete env.WORKSHOP_TIMEZONE; delete env.WORKSHOP_CONFIG;
  if (tz) env.WORKSHOP_TIMEZONE = tz;
  const r = spawnSync(process.execPath, ['-e', "const H = require(" + JSON.stringify(ici) + "); console.log(JSON.stringify(" + code + "));"], { encoding: 'utf8', env, cwd: path.dirname(__dirname) });
  assert.strictEqual(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};
const cas = (nom, f) => { f(); console.log('ok  ', nom); };

cas('fuseau donné par WORKSHOP_TIMEZONE : décalage réel (été et hiver)', () => {
  assert.strictEqual(lancer('Asia/Kolkata', "H.isoLocal(new Date('2026-01-01T00:00:00Z'))"), '2026-01-01T05:30:00+05:30');
  assert.strictEqual(lancer('America/New_York', "H.isoLocal(new Date('2026-07-01T12:00:00Z'))"), '2026-07-01T08:00:00-04:00');
  assert.strictEqual(lancer('America/New_York', "H.isoLocal(new Date('2026-12-01T12:00:00Z'))"), '2026-12-01T07:00:00-05:00');
  assert.strictEqual(lancer('Europe/London', "H.isoLocal(new Date('2026-07-01T12:00:00Z'))"), '2026-07-01T13:00:00+01:00');
});
cas('jour local : le jour change avec le fuseau', () => {
  assert.strictEqual(lancer('Pacific/Auckland', "H.jourLocal(new Date('2026-06-30T20:00:00Z'))"), '2026-07-01');
  assert.strictEqual(lancer('Pacific/Honolulu', "H.jourLocal(new Date('2026-07-01T02:00:00Z'))"), '2026-06-30');
});
cas('sans variable : le fuseau de la machine ; un nom invalide est ignoré', () => {
  const machine = Intl.DateTimeFormat().resolvedOptions().timeZone;
  assert.strictEqual(lancer('', 'H.FUSEAU'), machine);
  assert.strictEqual(lancer('Pas/UnFuseau', 'H.FUSEAU'), machine);
});
cas('minuit : heure « 00 », jamais « 24 »', () => {
  assert.strictEqual(lancer('Europe/Paris', "H.isoLocal(new Date('2026-12-31T23:00:00Z'))"), '2027-01-01T00:00:00+01:00');
});
console.log('4 cas, tous passés.');

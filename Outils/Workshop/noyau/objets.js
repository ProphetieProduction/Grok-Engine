// Les verbes communs à tous les outils du Workshop sur un objet du catalogue (Steve, 23 nov. 2026 ; ARCHITECTURE.md).
// Une seule pièce, pour que le Catalogue, Perfect Motion, Voice Forge, SoulForge… aient les mêmes gestes et le même sens.
//
//   correctif({ outil, cible, nom, note, pour, projet })  -> demande à un bot : une TÂCHE (souhait de Steve via Genie), liée à l'objet
//                                                            par la table cibles de taches.db. Rien n'est écrit dans la fiche de l'objet.
//   annulerCorrectif({ id, resultat, cible, outil })     -> Steve se ravise : tâche neuve jetée ; tâche existante (fusion, ajout) :
//                                                            une note « annulé » et le lien retiré ; question : lien retiré.
//   correctifs(prefixe)                                   -> { <cible>: [{ tache, sorte, etat, titre, pour, outil }] } en cours (pour = adresse : rôle ou palier)
//   cibleDe(abs)                                          -> chemin relatif à Grok_Engine, en « / » (la clé des liens)
// Enregistrer (remplacer, l'ancienne version gardée), Enregistrer sous / Créer à partir de, Nouveau : arrivent avec les ateliers qui
// modifient un objet (Perfect Motion d'abord). Supprimer : chaque outil garde sa corbeille (Windows pour un dossier d'article).
'use strict';
const path = require('path');
const T = () => require('./taches.js');
const V = () => require('./validation.js');

const ENGINE = require('./chemins.js').ENGINE;
const err = (m, s) => Object.assign(new Error(m), { statut: s || 400 });
function cibleDe(abs) {
  const a = path.resolve(ENGINE, String(abs || '')), rel = path.relative(ENGINE, a); // un chemin relatif est pris sous Grok_Engine
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return a.replace(/\\/g, '/'); // hors de Grok_Engine (catalogue libre) : le chemin complet
  return rel.split(path.sep).join('/');
}

function correctif(c) {
  c = c || {};
  const note = String(c.note || '').trim(), outil = String(c.outil || '').trim(), cible = cibleDe(c.cible);
  if (!note) throw err('dis ce qui ne va pas : une note est nécessaire');
  if (!outil) throw err('outil requis');
  const r = V().correctionVersBase({ outil, nom: c.nom, chemin: c.cible, note, pour: c.pour, projet: c.projet });
  const vivante = r.resultat === 'question' ? r.id : (r.cible || r.id); // fusion ou ajout : la demande vit dans la tâche existante
  if (vivante) T().lierCible(vivante, cible, outil);
  return { resultat: r.resultat, id: r.id, tache: vivante, phrase: r.phrase, cible, pour: c.pour || V().responsableDe(outil) };
}

function annulerCorrectif(c) {
  c = c || {};
  const B = T(), cible = cibleDe(c.cible), outil = String(c.outil || 'le Workshop');
  if (!c.tache) throw err('rien à annuler');
  if (c.resultat === 'nouvelle') {
    try { B.changer(c.tache, 'jeter', 'atelier', 'Steve a annulé ce correctif dans ' + outil); } catch (e) { /* déjà prise ou fermée : on laisse une note */ B.noter(c.tache, 'atelier', 'Steve a annulé ce correctif dans ' + outil + ' (' + cible + ')'); }
  } else if (c.resultat !== 'question') B.noter(c.tache, 'atelier', 'Steve a annulé sa demande sur ' + cible + ' (' + outil + ')');
  B.retirerCible(c.tache, cible);
  return { ok: true, tache: c.tache };
}

function correctifs(prefixe) { return T().ciblesOuvertes(prefixe ? cibleDe(prefixe) : ''); }

module.exports = { correctif, annulerCorrectif, correctifs, cibleDe, ENGINE };

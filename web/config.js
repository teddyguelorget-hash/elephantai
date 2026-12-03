// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI — CONFIGURATION de l'appli (un seul petit fichier à modifier pour régler l'appli ; pas besoin de toucher aux modules).
// La version est propagée depuis le fichier VERSION (outils/appliquer_version.py). Aucun secret ici, jamais.
"use strict";
const EAI_CONFIG = {
  version: "4.0.0",
  // Modules chargés par index.html, dans l'ordre. Chaque module est un petit fichier indépendant (voir README §Modules).
  modules: ["config", "guide-import", "aide-questions", "aide", "vierge", "sites", "pont", "journal", "uia-adapter", "comptes", "trompe", "conference", "ameliorations", "clavier", "delta", "import-cortex", "app"],
  // Interrupteurs de fonctions : false = la fonction est coupée sans retoucher le code.
  fonctions: { conference: false, clavier: true, importNatif: true, deltaCortex: true, ameliorations: true },
  // Import de Cortex (Android) : aide affichée et réglages du sélecteur
  import: { accept: "*/*", multiple: true, aide: "Dans le sélecteur Android : menu ≡ (en haut à gauche) → Drive, Téléchargements ou carte SD, puis coche cortex.sqlite.gz.enc (et manifeste.json si tu veux)." },
  // Clavier : marge laissée au-dessus du clavier quand on fait défiler le champ en vue (px)
  clavier: { margeHaut: 80, delaiMs: 120 },
  // Améliorations : tout reste LOCAL ; rien ne part sur le réseau ; jamais de phrase ni de contenu de conversation
  ameliorations: { maxObservations: 400, seuilLentMs: 4000, fichierPropositions: "propositions-validees.json" },
};
if (typeof module !== "undefined") module.exports = EAI_CONFIG;

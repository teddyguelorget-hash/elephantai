// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI 3.0.1 — module CLAVIER. Corrige : « je touche le champ de la phrase, le clavier / le champ disparaît » (Android).
// Principe : quand le clavier s'ouvre, la zone visible rétrécit (resize / visualViewport). On NE re-rend RIEN, on NE ferme RIEN, on ne retire PAS le focus :
// on fait seulement défiler le champ actif dans la zone visible, et on garde une marge en bas de page (variable CSS --clavier) pour qu'il y ait de quoi défiler.
"use strict";
const Clavier = (() => {
  const CFG = (typeof EAI_CONFIG !== "undefined" && EAI_CONFIG.clavier) || { margeHaut: 80, delaiMs: 120 };
  const SEL = 'input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]):not([type=submit]):not([type=range]),textarea,select,[contenteditable=""],[contenteditable="true"]';
  let t = null, hauteurBase = window.innerHeight, nbEnVue = 0;
  const vv = () => window.visualViewport || null;
  const zone = () => { const v = vv(); return v ? { haut: v.offsetTop, bas: v.offsetTop + v.height } : { haut: 0, bas: window.innerHeight }; };
  const estChamp = (el) => !!(el && el.matches && el.matches(SEL));

  /** Hauteur prise par le clavier quand la WebView ne se redimensionne PAS (clavier « par-dessus » la page). */
  function hauteurClavier() { const v = vv(); if (!v) return 0; return Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop)); }

  /** Fait défiler le champ actif dans la zone visible. Ne modifie pas le DOM de l'appli (une classe sur <html> + une variable CSS seulement). */
  function mettreEnVue(el) {
    el = el || document.activeElement;
    if (!estChamp(el) || !el.isConnected) return false;
    const z = zone(), r = el.getBoundingClientRect(), marge = 12;
    const dehors = r.bottom > z.bas - marge || r.top < z.haut + marge;
    if (dehors) { try { el.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" }); } catch (e) { el.scrollIntoView(); } nbEnVue++; }
    return dehors;
  }
  function majEtat() {
    const kb = hauteurClavier(), reduit = (hauteurBase - zone().bas + zone().haut) > 120;
    const h = document.documentElement;
    h.style.setProperty("--clavier", kb + "px");
    h.classList.toggle("clavier-ouvert", kb > 80 || reduit);
  }
  function planifier() { clearTimeout(t); t = setTimeout(() => { majEtat(); const el = document.activeElement; if (estChamp(el)) { mettreEnVue(el); const z = zone(), r = el.getBoundingClientRect(); if (r.bottom > z.bas + 2 && typeof Ameliorations !== "undefined") Ameliorations.noter("gene", "champ-sous-clavier"); } }, CFG.delaiMs); }

  function init() {
    if (typeof EAI_CONFIG !== "undefined" && EAI_CONFIG.fonctions && EAI_CONFIG.fonctions.clavier === false) return;
    document.addEventListener("focusin", (e) => { if (estChamp(e.target)) planifier(); }, true);
    window.addEventListener("resize", () => { if (!document.activeElement || !estChamp(document.activeElement)) hauteurBase = Math.max(hauteurBase, window.innerHeight); planifier(); });
    const v = vv(); if (v) { v.addEventListener("resize", planifier); v.addEventListener("scroll", planifier); }
    hauteurBase = window.innerHeight;
  }
  init();
  return { mettreEnVue, hauteurClavier, etat: () => ({ enVue: nbEnVue, kb: hauteurClavier() }) };
})();

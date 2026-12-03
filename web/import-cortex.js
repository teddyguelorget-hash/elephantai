// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI 3.0.1 — module IMPORT DE CORTEX (Android et PC).
// - bouton « Choisir depuis Drive / Fichiers » : sélecteur de documents NATIF (ACTION_OPEN_DOCUMENT, plugin SelecteurDocument) quand l'APK le fournit,
//   sinon l'input standard (accept="*/*", plusieurs fichiers) ;
// - on peut choisir en une fois cortex.sqlite.gz.enc + manifeste.json (+ des correctifs .eaid) ; le manifeste est vérifié contre le fichier (sha256) ;
// - les correctifs de Cortex (delta) sont rangés en attente et appliqués à la prochaine ouverture (module delta.js).
"use strict";
const ImportCortex = (() => {
  const CFG = (typeof EAI_CONFIG !== "undefined" && EAI_CONFIG.import) || { aide: "" };
  const E = (s) => document.querySelector(s);
  const natif = () => !!(EAI_CONFIG.fonctions.importNatif && window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.SelecteurDocument);
  const info = (t) => { const e = E("#majInfo"); if (e) e.textContent = t; };
  const estDelta = (buf) => buf && buf.byteLength > 40 && new TextDecoder().decode(new Uint8Array(buf, 0, 7)) === "ELEAID1";

  /** Classe des fichiers lus [{name, buf}] : cortex, correctifs (delta), manifestes, autres. Fonction pure (testée). */
  async function classer(fichiers) {
    const r = { cortex: [], deltas: [], manifestes: [], autres: [] };
    for (const f of fichiers) {
      if (estCortex(f.buf)) r.cortex.push(f);
      else if (estDelta(f.buf)) r.deltas.push(f);
      else {
        let m = null;
        if (f.buf.byteLength < 200000) { try { const o = JSON.parse(new TextDecoder().decode(f.buf)); if (o && typeof o === "object" && (o.sha256 || o.version)) m = o; } catch (e) { /* pas un manifeste */ } }
        if (m) r.manifestes.push({ name: f.name, man: m }); else r.autres.push(f);
      }
    }
    return r;
  }
  function liste(c) {
    const li = [];
    c.cortex.forEach((f) => li.push(`<li>✔ Cortex : ${esc(f.name)} (${(f.buf.byteLength / 1048576).toFixed(1)} Mo)</li>`));
    c.manifestes.forEach((m) => li.push(`<li>✔ Manifeste : ${esc(m.name)}${m.man.version ? " · version " + esc(String(m.man.version)) : ""}</li>`));
    c.deltas.forEach((f) => li.push(`<li>✔ Correctif de Cortex : ${esc(f.name)} (appliqué à la prochaine ouverture)</li>`));
    c.autres.forEach((f) => li.push(`<li>✘ Ignoré (ni Cortex, ni manifeste, ni correctif) : ${esc(f.name)}</li>`));
    E("#importListe").innerHTML = li.join("");
  }

  /** Traite les fichiers choisis. Renvoie un petit compte rendu {ok, cortex, delta, message}. */
  async function traiter(fichiers) {
    if (!fichiers.length) return { ok: false, message: "Aucun fichier choisi." };
    info("Lecture des fichiers…");
    const c = await classer(fichiers); liste(c);
    if (!c.cortex.length && !c.deltas.length) {
      const m = "Aucune Cortex reconnue parmi les " + fichiers.length + " fichier(s) : il faut cortex.sqlite.gz.enc (ou un correctif .eaid). " + (c.manifestes.length ? "Le manifeste seul ne suffit pas." : "");
      info(m); if (typeof Ameliorations !== "undefined") Ameliorations.noter("gene", "import-refuse"); return { ok: false, message: m };
    }
    let msg = [];
    if (c.cortex.length) {
      const f = c.cortex.sort((a, b) => b.buf.byteLength - a.buf.byteLength)[0];
      const sha = await sha256hex(f.buf);
      let man = null;
      if (c.manifestes.length) {
        man = c.manifestes.map((x) => x.man).find((x) => x.sha256 === sha) || null;
        if (!man && c.manifestes.some((x) => x.man.sha256)) {
          const m = "Le manifeste ne correspond pas à ce fichier Cortex (copie Drive pas finie, ou fichiers de deux versions différentes). Ancienne Cortex gardée.";
          info(m); if (typeof Ameliorations !== "undefined") Ameliorations.noter("gene", "import-manifeste-different"); return { ok: false, message: m };
        }
        if (!man) man = c.manifestes[0].man;
      }
      if (PC) {
        const h = { "Content-Type": "application/octet-stream" }; if (man) h["X-EAI-Manifeste"] = encodeURIComponent(JSON.stringify(man));
        const j = await (await fetch("/api/importer", { method: "POST", body: f.buf, headers: h })).json();
        if (!j.ok) { const m = "Import refusé : " + j.erreur; info(m); return { ok: false, message: m }; }
        msg.push("Cortex importée sur ce PC (l'ancienne est gardée)" + (man ? ", manifeste vérifié" : "") + ".");
      } else { await garderCortex(f.buf, man); msg.push("Cortex importée sur ce téléphone (l'ancienne est gardée)" + (man ? ", manifeste vérifié" : "") + "."); }
      base = "importee"; localStorage.setItem("eai4-base", base); journal("import_cortex", { octets: f.buf.byteLength, manifeste: !!man });
    }
    if (c.deltas.length) {
      const en = (await idbGet("deltas")) || [];
      for (const d of c.deltas) if (!en.some((x) => x.nom === d.name)) en.push({ nom: d.name, buf: d.buf });
      await idbPut("deltas", en); msg.push(c.deltas.length + " correctif(s) de Cortex en attente : tape ta phrase pour les appliquer.");
      journal("import_delta", { n: c.deltas.length });
    }
    info(msg.join(" ")); if (typeof Ameliorations !== "undefined") Ameliorations.noter("usage", "import-cortex");
    setTimeout(() => demarrer(), 50);
    return { ok: true, cortex: c.cortex.length, delta: c.deltas.length, message: msg.join(" ") };
  }

  const lireListe = async (fl) => { const o = []; for (const f of Array.from(fl)) o.push({ name: f.name, buf: await f.arrayBuffer() }); return o; };
  async function depuisNatif() {
    const r = await Capacitor.Plugins.SelecteurDocument.choisir({ multiple: !!CFG.multiple });
    const o = [];
    for (const f of (r && r.fichiers) || []) { const rep = await fetch(Capacitor.convertFileSrc("file://" + f.chemin)); if (!rep.ok) throw new Error("lecture du fichier choisi impossible (HTTP " + rep.status + ")"); o.push({ name: f.nom, buf: await rep.arrayBuffer() }); }
    return o;
  }
  async function choisirDrive() {
    try {
      if (natif()) { const f = await depuisNatif(); if (f.length) return traiter(f); return { ok: false, message: "annulé" }; }
    } catch (e) { info("Sélecteur Android indisponible (" + (e.message || e) + ") : utilisation du sélecteur standard."); if (typeof Ameliorations !== "undefined") Ameliorations.noter("erreur", "selecteur-natif"); }
    E("#fichierCortex").click(); return { ok: false, message: "sélecteur standard ouvert" };
  }
  function init() {
    const inp = E("#fichierCortex"); if (!inp) return;
    inp.setAttribute("accept", CFG.accept || "*/*"); if (CFG.multiple) inp.setAttribute("multiple", "");
    const aide = E("#importAide"); if (aide) aide.textContent = CFG.aide || "";
    E("#btnChoisirDrive").addEventListener("click", () => choisirDrive());
    E("#btnChoisirStd").addEventListener("click", () => inp.click());
    inp.addEventListener("change", async () => { const f = await lireListe(inp.files); inp.value = ""; await traiter(f); });
  }
  init();
  return { traiter, classer, natif, choisirDrive };
})();

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v3.0 — adaptateur UIA (IA locale d'un tiers). Case prête et vide : tant qu'aucune adresse n'est donnée, rien ne part.
// Deux modes : « local » (UIA tourne sur la même machine : http://127.0.0.1:PORT) ou « distant » (bot joignable par une adresse https://…).
// Contrat (à implémenter côté UIA, voir uia/CONTRAT-ADAPTATEUR-UIA.md) :
//   GET  {base}/v1/etat      → {"ok":true,"nom":"UIA","version":"…"}
//   POST {base}/v1/message   ← {"id","texte","ts_paris","conference":{"titre","tour"}}   → {"ok":true,"reponse":"…"}  ou {"ok":false,"code","message"}
// Jeton éventuel : gardé en mémoire de session seulement (jamais dans localStorage, jamais dans le journal).
"use strict";
const UiaAdaptateur = (() => {
  const DEFAUT = { mode: "local", base: "" };
  function jeton() { try { return sessionStorage.getItem("eai4-uia-jeton") || ""; } catch (e) { return ""; } }
  function poserJeton(t) { try { t ? sessionStorage.setItem("eai4-uia-jeton", t) : sessionStorage.removeItem("eai4-uia-jeton"); } catch (e) { /* ignoré */ } }
  function adresse(conf) {
    const b = String((conf && conf.base) || "").trim().replace(/\/+$/, "");
    if (!b) return { ok: false, code: "UIA_VIDE", message: "UIA n'est pas encore branchée (case vide) : donne son adresse dans « Mes comptes »." };
    let u; try { u = new URL(b); } catch (e) { return { ok: false, code: "UIA_ADRESSE", message: "Adresse UIA invalide." }; }
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname);
    if (conf.mode === "local" && !local) return { ok: false, code: "UIA_ADRESSE", message: "Mode local : l'adresse doit être sur cette machine (127.0.0.1)." };
    if (conf.mode === "distant" && !local && u.protocol !== "https:") return { ok: false, code: "UIA_ADRESSE", message: "Mode distant : https:// obligatoire." };
    return { ok: true, base: u.origin + u.pathname.replace(/\/+$/, "") };
  }
  async function appeler(conf, chemin, corps, delai) {
    const a = adresse(conf); if (!a.ok) return a;
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), delai);
    try {
      const h = { "Content-Type": "application/json" }; const j = jeton(); if (j) h.Authorization = "Bearer " + j;
      const r = await fetch(a.base + chemin, { method: corps ? "POST" : "GET", headers: h, body: corps ? JSON.stringify(corps) : undefined, signal: ctl.signal });
      const d = await r.json().catch(() => null);
      if (!r.ok || !d) return { ok: false, code: "UIA_HTTP_" + r.status, message: (d && d.message) || "UIA a répondu " + r.status + "." };
      return d;
    } catch (e) { return { ok: false, code: ctl.signal.aborted ? "UIA_DELAI" : "UIA_INJOIGNABLE", message: ctl.signal.aborted ? "UIA n'a pas répondu à temps." : "UIA est injoignable (est-elle lancée ? CORS autorisé ?)." }; }
    finally { clearTimeout(t); }
  }
  const etat = (conf) => appeler(conf, "/v1/etat", null, 5000);
  const envoyer = (conf, texte, ctx = {}) => appeler(conf, "/v1/message", { id: ctx.id || "", texte, ts_paris: ctx.ts_paris || "", conference: { titre: ctx.titre || "", tour: ctx.tour || 1 } }, 180000);
  return { DEFAUT, etat, envoyer, poserJeton, adresse };
})();

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v3.0 — pont appli ↔ extension. Trois façons d'être relié, détectées au démarrage :
//   "direct"      : l'appli tourne DANS une page de l'extension (Firefox Android : moz-extension://…/app/index.html) → runtime.sendMessage
//   "postmessage" : l'appli est servie sur http://127.0.0.1:PORT/ (PC) ; un content script de l'extension, présent sur cette page, relaie
//   "aucun"       : pas d'extension (APK, navigateur sans extension) → repli : copier-coller assisté ou relais Agent (fichiers)
"use strict";
const Pont = (() => {
  const ext = typeof browser !== "undefined" ? browser : typeof chrome !== "undefined" ? chrome : null;
  let mode = "aucun", info = null, seq = 0; const attentes = new Map();
  window.addEventListener("message", (ev) => {
    const d = ev.data; if (ev.source !== window || !d) return;
    if (d.eai3 === "res" && attentes.has(d.id)) { attentes.get(d.id)(d.rep); attentes.delete(d.id); }
  });
  function appel(op, data = {}, delai = 20000) {
    if (mode === "direct") return Promise.resolve(ext.runtime.sendMessage(Object.assign({ eai: "app" }, data, { op }))).catch((e) => ({ ok: false, code: "PONT_ERREUR", message: String(e.message || e) }));
    if (mode === "postmessage" || mode === "sonde") {
      return new Promise((res) => {
        const id = ++seq; const t = setTimeout(() => { attentes.delete(id); res({ ok: false, code: "PONT_SILENCE", message: "L'extension ne répond pas." }); }, delai);
        attentes.set(id, (r) => { clearTimeout(t); res(r); });
        window.postMessage({ eai3: "req", id, op, data }, location.origin);
      });
    }
    return Promise.resolve({ ok: false, code: "SANS_EXTENSION", message: "Pas d'extension elephantAI détectée." });
  }
  async function init() {
    const dansExt = ext && ext.runtime && ext.runtime.id && /^(moz|chrome)-extension:$/.test(location.protocol);
    if (dansExt) mode = "direct"; else if (/^https?:$/.test(location.protocol)) mode = "sonde";
    if (mode === "aucun") return (info = null, mode);
    for (let i = 0; i < 4; i++) { // le content script peut arriver un peu après la page
      const r = await appel("ping", {}, 700);
      if (r && r.ok) { info = r; if (mode === "sonde") mode = "postmessage"; return mode; }
      await new Promise((r2) => setTimeout(r2, 300));
    }
    mode = "aucun"; info = null; return mode;
  }
  return { init, appel, get mode() { return mode; }, get info() { return info; }, get actif() { return mode !== "aucun"; } };
})();

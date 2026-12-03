// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v3.0 — pont page de l'appli ↔ fond de l'extension (PC : l'appli est servie sur http://127.0.0.1:PORT/ par le petit serveur local).
// Ne s'active QUE si la page porte <meta name="elephantai-app">. Les pages d'IA ne reçoivent jamais ce script.
(function () {
  "use strict";
  const api = globalThis.browser || globalThis.chrome;
  if (!document.querySelector('meta[name="elephantai-app"]')) return;
  window.addEventListener("message", (ev) => {
    const d = ev.data;
    if (ev.source !== window || !d || d.eai3 !== "req") return;
    const rep = (r) => window.postMessage({ eai3: "res", id: d.id, rep: r }, location.origin);
    try {
      Promise.resolve(api.runtime.sendMessage(Object.assign({ eai: "app" }, d.data || {}, { op: d.op }))).then(rep, (e) => rep({ ok: false, code: "PONT_ERREUR", message: String(e && e.message || e) }));
    } catch (e) { rep({ ok: false, code: "PONT_ERREUR", message: String(e && e.message || e) }); }
  });
  window.postMessage({ eai3: "pret" }, location.origin);
})();

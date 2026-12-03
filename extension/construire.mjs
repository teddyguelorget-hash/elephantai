// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v4.0 — génère les deux paquets d'extension à partir de src/ et de web/ (rien d'autre n'est copié, rien n'est publié).
//   node construire.mjs   →  paquet-firefox-mv2/ (Firefox Android ET Firefox PC)  +  paquet-chromium-mv3/ (Chrome, Brave, Edge)
import fs from "node:fs"; import path from "node:path"; import vm from "node:vm";
const ici = path.dirname(new URL(import.meta.url).pathname);
// Variables facultatives (utilisées par outils/construire_livraison.py pour l'édition vierge) : EAI_WEB, EAI_SRC, EAI_SORTIE, EAI_VIERGE=1
const src = process.env.EAI_SRC || path.join(ici, "src"), web = process.env.EAI_WEB || path.join(ici, "..", "web"), sortie = process.env.EAI_SORTIE || ici, VIERGE = process.env.EAI_VIERGE === "1";
const ctx = { globalThis: {} }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(web, "sites.js"), "utf8"), ctx);
const SITES = ctx.EAI_SITES.SITES;
const VERSION = "4.0.2";
const hotes = SITES.flatMap((s) => s.matches);
const local = ["http://127.0.0.1/*", "http://localhost/*"];
const contentScripts = [
  ...SITES.map((s) => ({ matches: s.matches, js: ["sites.js", "engine.js"], run_at: "document_idle", all_frames: false })),
  { matches: local, js: ["app-bridge.js"], run_at: "document_idle", all_frames: false },
];
const base = {
  name: "elephantAI v4" + (VIERGE ? " vierge" : "") + " — pont conférence multi-IA", version: VERSION, short_name: "elephantAI v4",
  description: "Écrit ta question validée dans les pages d'IA où tu es déjà connecté, lit les réponses, les rend à l'appli elephantAI. Ne lit jamais de mot de passe.",
  content_scripts: contentScripts, options_ui: { page: "options.html", open_in_tab: true },
};
const CSP = "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'";
const manifestes = {
  "paquet-firefox-mv2": { manifest_version: 2, ...base,
    permissions: ["storage", "tabs", ...hotes, ...local], optional_permissions: ["https://*/*", "http://*/*"],
    background: { scripts: ["sites.js", "bg-core.js"], persistent: false },
    browser_action: { default_title: "elephantAI v4", default_popup: "popup.html" },
    content_security_policy: CSP,
    browser_specific_settings: { gecko: { id: VIERGE ? "elephantai-v4-vierge@elephantai.invalid" : "elephantai-v4@elephantai.invalid", strict_min_version: "113.0" }, gecko_android: { strict_min_version: "113.0" } } },
  "paquet-chromium-mv3": { manifest_version: 3, ...base,
    permissions: ["storage", "tabs", "scripting"], host_permissions: [...hotes, ...local], optional_host_permissions: ["https://*/*", "http://*/*"],
    background: { service_worker: "background-mv3.js" }, action: { default_title: "elephantAI v4", default_popup: "popup.html" },
    content_security_policy: { extension_pages: CSP } },
};
const communs = ["sites.js", "engine.js", "bg-core.js", "app-bridge.js", "popup.html", "popup.js", "options.html", "options.js"];
function copierDossier(a, b) { fs.mkdirSync(b, { recursive: true }); for (const f of fs.readdirSync(a)) { const p = path.join(a, f); fs.statSync(p).isDirectory() ? copierDossier(p, path.join(b, f)) : fs.copyFileSync(p, path.join(b, f)); } }
for (const [nom, man] of Object.entries(manifestes)) {
  const d = path.join(sortie, nom); fs.mkdirSync(d, { recursive: true });
  for (const f of communs) fs.copyFileSync(f === "sites.js" ? path.join(web, f) : path.join(src, f), path.join(d, f));
  if (man.manifest_version === 3) fs.copyFileSync(path.join(src, "background-mv3.js"), path.join(d, "background-mv3.js"));
  copierDossier(web, path.join(d, "app")); // l'appli complète, utilisable dans une page de l'extension (Firefox Android)
  fs.writeFileSync(path.join(d, "manifest.json"), JSON.stringify(man, null, 2));
  console.log("OK", nom, fs.readdirSync(d).length, "entrées");
}

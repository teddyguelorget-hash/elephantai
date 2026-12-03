// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// Tests sans navigateur d'IA : registre des sites, manifestes, garde-fous statiques, heuristiques de la trompe, adaptateur UIA (adresses).
import * as B from "./banc.mjs"; import { ok } from "./banc.mjs"; import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import puppeteer from "puppeteer-core";
const R = B.RACINE, lire = (p) => fs.readFileSync(path.join(R, p), "utf8");
// --- registre des sites
const ctx = {}; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(lire("web/sites.js"), ctx);
const S = ctx.EAI_SITES.SITES;
ok("registre : 8 IA intégrées (Gemini/Gemini, Grok, Mistral, Claude, ChatGPT, DeepSeek, Perplexity, Copilot)", S.map((s) => s.id).join() === "gemini,grok,mistral,claude,chatgpt,deepseek,perplexity,copilot");
ok("registre : chaque IA a adresse https, hôte, zone de saisie, réponse, et bouton OU envoi par Entrée", S.every((s) => s.url.startsWith("https://") && s.hosts.length && s.input.length && s.response.length && (s.send.length || s.submit === "enter")));
ok("registre : UIA est un adaptateur (pas de page web) : transport « uia », adresse vide", ctx.EAI_SITES.UIA.transport === "uia" && ctx.EAI_SITES.UIA.url === "");
const br = await puppeteer.launch({ executablePath: B.CHROME, headless: true, args: ["--no-sandbox"] }); const pg = await br.newPage(); await pg.setContent("<html><body></body></html>");
const sels = S.flatMap((s) => [...s.input, ...s.send, ...(s.stop || []), ...(s.busy || []), ...s.response, ...(s.loggedOut || [])]);
const invalides = await pg.evaluate((l) => l.filter((s) => { try { document.querySelector(s); return false; } catch (e) { return true; } }), sels);
ok(`registre : les ${sels.length} sélecteurs CSS sont syntaxiquement valides`, invalides.length === 0, invalides.join(" ; "));
await br.close();
// --- manifestes
const m2 = JSON.parse(lire("extension/paquet-firefox-mv2/manifest.json")), m3 = JSON.parse(lire("extension/paquet-chromium-mv3/manifest.json"));
ok("manifeste Firefox : MV2, event page non persistante (pas de service worker), id gecko + gecko_android", m2.manifest_version === 2 && m2.background.persistent === false && !m2.background.service_worker && m2.browser_specific_settings.gecko.id && m2.browser_specific_settings.gecko_android);
ok("manifeste Chrome/Brave/Edge : MV3 + service worker", m3.manifest_version === 3 && m3.background.service_worker === "background-mv3.js");
ok("manifestes : une entrée de content script par IA + le pont de l'appli (127.0.0.1 / localhost)", [m2, m3].every((m) => m.content_scripts.length === S.length + 1 && m.content_scripts.at(-1).js[0] === "app-bridge.js"));
const perms = (m) => [...(m.permissions || []), ...(m.host_permissions || [])];
ok("manifestes : aucune permission cookies / webRequest / history / nativeMessaging / <all_urls> (pas de lecture de mots de passe)", [m2, m3].every((m) => !perms(m).some((p) => /cookies|webRequest|history|nativeMessaging|<all_urls>|downloads|clipboardRead|identity/.test(p))), perms(m3).join());
ok("manifestes : CSP d'extension = script-src 'self' + wasm (aucun eval, aucun script distant)", [m2.content_security_policy, m3.content_security_policy.extension_pages].every((c) => c.includes("script-src 'self' 'wasm-unsafe-eval'") && !/unsafe-eval'(?!.*wasm)|https:\/\//.test(c.replace("'wasm-unsafe-eval'", ""))));
ok("manifestes : même version " + B.VERSION + " que build.gradle (versionCode " + B.VERSION_CODE + ")", m2.version === B.VERSION && m3.version === B.VERSION && lire("android/source/android/app/build.gradle").includes("versionCode " + B.VERSION_CODE) && lire("android/source/android/app/build.gradle").includes(`versionName "${B.VERSION}"`));
// --- garde-fous statiques (ce que le code de l'extension ne fait PAS)
const code = ["extension/src/engine.js", "extension/src/bg-core.js", "extension/src/app-bridge.js"].map(lire).join("\n");
ok("extension : le code ne touche ni aux cookies, ni aux champs mot de passe, ni à localStorage, ni à fetch/XMLHttpRequest (aucun envoi réseau)", !/document\.cookie|cookies\.|type=["']?password|input\[type=password|localStorage|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon/.test(code));
ok("extension : l'envoi n'est appelé qu'après consommation d'un jeton (bg-core : consommer avant versPage 'envoyer')", /case "envoyer": \{\s*const c = await consommer\(m\); if \(!c\.ok\) return c;/.test(lire("extension/src/bg-core.js")));
ok("appli : aucune clé de stockage ne contient de mot de passe (comptes/journal/UIA)", !/localStorage\.setItem\([^)]*pass/i.test(lire("web/comptes.js") + lire("web/conference.js") + lire("web/uia-adapter.js")) && /sessionStorage\.setItem\("eai4-uia-jeton"/.test(lire("web/uia-adapter.js")));
// --- trompe (sans Cortex : heuristiques pures)
const tc = { console, TextEncoder }; tc.globalThis = tc; vm.createContext(tc); vm.runInContext(lire("web/trompe.js") + "\nthis.Trompe = Trompe;", tc);
const rep = (compteId, label, texte) => ({ compteId, label, texte });
const a = tc.Trompe.analyser({ question: "Combien d'eau emporter pour une randonnée ?", comptes: [], reponses: [
  rep("a", "Alpha", "Il faut emporter 2 litres d'eau pour une randonnée en forêt, c'est la règle de base."),
  rep("b", "Bravo", "Il ne faut pas emporter plus d'un litre d'eau pour une randonnée en forêt, c'est inutile."),
  rep("c", "Charlie", "Les voitures électriques ont une autonomie variable selon la température extérieure."),
  rep("d", "Delta", "") ] });
ok("trompe : contradiction « nie / affirme » repérée entre Alpha et Bravo", a.contradictions.some((c) => c.entre.includes("Alpha") && c.entre.includes("Bravo") && /nie/.test(c.raison)));
ok("trompe : une IA hors sujet (Charlie) est signalée comme s'éloignant des autres", a.priorites.find((p) => p.label === "Charlie").raisons.some((r) => /s'éloigne/.test(r)));
ok("trompe : IA sans réponse (Delta) signalée « n'a pas répondu » et listée", a.sansReponse.includes("Delta") && a.priorites.find((p) => p.label === "Delta").raisons[0].includes("n'a pas répondu"));
ok("trompe : Cortex fermée → avertissement explicite, pas d'invention de « déjà dit »", a.avertissements.some((w) => /Cortex est fermée/.test(w)) && a.parIA.every((p) => p.cortex === null));
const b2 = tc.Trompe.analyser({ question: "Prix ?", comptes: [], reponses: [rep("a", "Alpha", "Le prix de ce modèle est de 120 euros pour la version standard."), rep("b", "Bravo", "Le prix de ce modèle est de 150 euros pour la version standard.")] });
ok("trompe : chiffres différents sur la même phrase → contradiction « chiffres différents »", b2.contradictions.some((c) => /chiffres différents/.test(c.raison)));
ok("trompe : le texte d'analyse contient l'avertissement « approximatif, à relire » et ne modifie pas les réponses", /approximatifs/.test(a.note) && /Signalements automatiques approximatifs/.test(tc.Trompe.texte(a)));
// --- adaptateur UIA (validation des adresses)
const uc = { console, URL, sessionStorage: { getItem: () => "", setItem() {}, removeItem() {} } }; uc.globalThis = uc; vm.createContext(uc); vm.runInContext(lire("web/uia-adapter.js") + "\nthis.U = UiaAdaptateur;", uc);
const ad = (mode, base) => uc.U.adresse({ mode, base });
ok("UIA : adresse vide → « pas encore branchée »", ad("local", "").code === "UIA_VIDE");
ok("UIA : local accepte 127.0.0.1 et localhost, refuse une adresse distante", ad("local", "http://127.0.0.1:8780").ok && ad("local", "http://localhost:9").ok && ad("local", "https://exemple.org").code === "UIA_ADRESSE");
ok("UIA : distant exige https (sauf machine locale)", ad("distant", "https://uia.exemple.org/api").ok && ad("distant", "http://uia.exemple.org").code === "UIA_ADRESSE");
process.exit(B.resume("test-unitaires") ? 1 : 0);

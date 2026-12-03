// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI 4.0.3 — dans un vrai navigateur (Chrome mobile émulé) : premier lancement épuré (pas de barre de recherche ni de vues
// sans objet tant qu'aucune base n'est ouverte), bouton « Essayer avec une base de démonstration » (en mémoire seulement, rien
// d'enregistré, rien à exporter), avertissement « phrase irrécupérable » et robustesse de phrase à la création. Aucune requête sortante.
import * as B from "./banc.mjs"; import { ok, wait } from "./banc.mjs";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import puppeteer from "puppeteer-core";
const WEB = B.RACINE + "/web";
const mime = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".wasm": "application/wasm", ".mp4": "video/mp4", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json" };
const sv = await new Promise((res) => { const s = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]); const f = path.join(WEB, u === "/" ? "index.html" : u);
  if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f)); });
  s.listen(0, "127.0.0.1", () => res({ s, url: `http://127.0.0.1:${s.address().port}/` })); });
const br = await puppeteer.launch({ executablePath: B.CHROME, headless: true, args: ["--no-sandbox"] });
const ctx = await br.createBrowserContext(); const pg = await ctx.newPage();
await pg.emulate({ viewport: { width: 412, height: 860, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/158 Mobile Safari/537.36" });
const erreurs = [], sortantes = [];
pg.on("pageerror", (e) => erreurs.push(e.message));
pg.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|404/.test(m.text())) erreurs.push("console: " + m.text()); });
pg.on("request", (q) => { const u = q.url(); if (!/^(http:\/\/127\.0\.0\.1:|data:|blob:)/.test(u)) sortantes.push(u); });
const vis = (sel) => pg.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }, sel);
try {
  await pg.goto(sv.url, { waitUntil: "networkidle0" });
  await pg.waitForFunction(() => /Pas encore/.test(document.querySelector("#etat").textContent), { timeout: 30000 }).catch(() => {});
  // 1) premier lancement épuré
  ok("premier lancement : pas de barre de recherche ni de filtres tant qu'aucune base n'est ouverte", !(await vis("#barre")) && !(await vis("#blocOptions")) && !(await vis("#blocRecents")));
  ok("premier lancement : vues sans objet cachées (Recherche, Par IA, Ce jour-là, Médias, Améliorations)", !(await vis('#onglets [data-v="recherche"]')) && !(await vis('#onglets [data-v="ia"]')) && !(await vis('#onglets [data-v="jour"]')) && !(await vis('#onglets [data-v="medias"]')) && !(await vis('#onglets [data-v="ameliorations"]')));
  ok("premier lancement : restent Réglages, Guide d'import, Aide, « Créer ou compléter ma base » et le lien vers la démo", await vis('#onglets [data-v="reglages"]') && await vis('#onglets [data-v="guide"]') && await vis('#onglets [data-v="aide"]') && await vis("#btnVierge") && await vis("#btnDemo"));
  // 2) démo fictive
  await pg.evaluate(() => document.querySelector("#btnDemo").click());
  await pg.waitForFunction(() => /Démo/.test(document.querySelector("#etat").textContent), { timeout: 60000 }).catch(() => {});
  ok("démo : s'ouvre (état « Démo fictive ouverte »), barre de recherche revenue", /Démo fictive/.test(await pg.$eval("#etat", (e) => e.textContent)) && await vis("#barre"));
  await pg.evaluate(() => { document.querySelector("#q").value = "pain perdu"; document.querySelector("#barre").requestSubmit(); }); await wait(800);
  ok("démo : « pain perdu » trouve la conversation d'exemple", await pg.evaluate(() => /pain perdu/i.test(document.querySelector("#res").textContent)));
  await pg.evaluate(() => document.querySelector('#onglets [data-v="reglages"]').click()); await wait(300);
  await pg.evaluate(() => document.querySelector("#rExporter").click()); await wait(300);
  ok("démo : « Exporter ma base chiffrée » refuse poliment (rien à exporter, base fictive)", /fictive/.test(await pg.$eval("#rExpMsg", (e) => e.textContent)));
  await pg.evaluate(() => document.querySelector("#btnVerrou").click()); await wait(1200);
  ok("démo refermée : retour à l'accueil épuré", !(await vis("#barre")) && await vis("#btnDemo"));
  ok("démo : rien n'a été enregistré sur l'appareil (IndexedDB sans base ni Cortex, eai4-base inchangé)", await pg.evaluate(async () => { const d = await new Promise((ok) => { const r = indexedDB.open("elephantai-v4", 1); r.onupgradeneeded = () => r.result.createObjectStore("f"); r.onsuccess = () => ok(r.result); });
    const cles = await new Promise((ok) => { const t = d.transaction("f").objectStore("f").getAllKeys(); t.onsuccess = () => ok(t.result); }); return !cles.includes("vierge") && !cles.includes("cortex") && localStorage.getItem("eai4-base") === null; }));
  // 3) création : avertissement et robustesse
  await pg.evaluate(() => document.querySelector("#btnVierge").click()); await wait(400);
  ok("création : avertissement « phrase irrécupérable » visible sous la phrase", await vis("#vAvert") && /définitivement illisible/.test(await pg.$eval("#vAvert", (e) => e.textContent)));
  await pg.type("#vP1", "abc"); await wait(100);
  ok("création : robustesse affichée en direct (« trop courte »)", /trop courte/.test(await pg.$eval("#vForce", (e) => e.textContent)));
  await pg.evaluate(() => (document.querySelector("#vP1").value = "")); await pg.type("#vP1", "tartine girafe nuage piano orage"); await wait(100);
  ok("création : phrase de 5 mots jugée au moins « moyenne »", /moyenne|bonne/.test(await pg.$eval("#vForce", (e) => e.textContent)));
  // 4) création réelle : le conseil de sauvegarde reste visible après l'ouverture (toast), pas seulement dans le journal caché
  await pg.type("#vP2", "tartine girafe nuage piano orage");
  const inp = await pg.$("#vFichiers"); await inp.uploadFile(B.RACINE + "/tests/data/exports-exemples/chatgpt-conversations.json"); await wait(500);
  await pg.evaluate(() => document.querySelector("#vCreer").click());
  await pg.waitForFunction(() => /sauvegarde/.test(document.querySelector("#toast").textContent) && !document.querySelector("#toast").hidden, { timeout: 60000 }).catch(() => {});
  ok("création : conseil « fais une sauvegarde » affiché à l'ouverture de la nouvelle base", await pg.evaluate(() => !document.querySelector("#toast").hidden && /Exporter ma base chiffrée/.test(document.querySelector("#toast").textContent)));
} catch (x) { ok("exécution sans exception", false, x.stack); }
// 5) démo touchée PENDANT le chargement : le démarrage ne doit pas écraser la démo (« Pas encore de Cortex ») ni réafficher l'accueil
try {
  const ctx2 = await br.createBrowserContext(); const p2 = await ctx2.newPage();
  await p2.emulate({ viewport: { width: 412, height: 860, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } });
  p2.on("pageerror", (e) => erreurs.push(e.message));
  await p2.goto(sv.url, { waitUntil: "domcontentloaded" });
  await p2.waitForSelector("#btnDemo"); await p2.evaluate(() => document.querySelector("#btnDemo").click());
  await p2.waitForFunction(() => /Démo/.test(document.querySelector("#etat").textContent), { timeout: 60000 }).catch(() => {}); await wait(2500);
  ok("démo ouverte pendant le chargement : l'état reste « Démo fictive ouverte » (pas écrasé par le démarrage)", /Démo fictive/.test(await p2.$eval("#etat", (e) => e.textContent)));
  await ctx2.close();
} catch (x) { ok("démo pendant le chargement : sans exception", false, x.stack); }
ok("aucune requête sortante (seulement 127.0.0.1, data:, blob:)", sortantes.length === 0, sortantes.join(" "));
ok("aucune erreur JavaScript", erreurs.length === 0, erreurs.join(" | "));
await br.close(); sv.s.close();
process.exit(B.resume("test-v403-ui"));

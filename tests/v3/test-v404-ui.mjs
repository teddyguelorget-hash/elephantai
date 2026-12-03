// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI 4.0.4 — dans un vrai navigateur (Chrome mobile émulé) : Mode Zen sans ligne « manifeste », état dans Réglages,
// base créée et relue en Argon2id, verrouillage automatique après inactivité, et édition SANS module conférence (binaires officiels).
// Aucune requête sortante.
import * as B from "./banc.mjs"; import { ok, wait } from "./banc.mjs";
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { execFileSync } from "node:child_process"; import puppeteer from "puppeteer-core";
const mime = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".wasm": "application/wasm", ".mp4": "video/mp4", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json" };
const servir = (WEB) => new Promise((res) => { const s = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]); const f = path.join(WEB, u === "/" ? "index.html" : u);
  if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f)); });
  s.listen(0, "127.0.0.1", () => res({ s, url: `http://127.0.0.1:${s.address().port}/` })); });
const CAP = process.env.EAI_CAPTURES_V404 || ""; // facultatif : dossier où enregistrer des captures « après »
const capture = async (pg, nom) => { if (CAP) { fs.mkdirSync(CAP, { recursive: true }); await pg.screenshot({ path: `${CAP}/${nom}.png`, fullPage: true }); } };
const br = await puppeteer.launch({ executablePath: B.CHROME, headless: true, args: ["--no-sandbox"] });
const erreurs = [], sortantes = [];
async function page(url) {
  const ctx = await br.createBrowserContext(), pg = await ctx.newPage();
  await pg.emulate({ viewport: { width: 412, height: 860, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/158 Mobile Safari/537.36" });
  pg.on("pageerror", (e) => erreurs.push(e.message));
  pg.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|404/.test(m.text())) erreurs.push("console: " + m.text()); });
  pg.on("request", (q) => { const u = q.url(); if (!/^(http:\/\/127\.0\.0\.1:|data:|blob:)/.test(u)) sortantes.push(u); });
  await pg.goto(url, { waitUntil: "networkidle0" });
  await pg.waitForFunction(() => /Pas encore|verrouillée/.test(document.querySelector("#etat").textContent), { timeout: 30000 }).catch(() => {});
  return { ctx, pg };
}
const sv = await servir(B.RACINE + "/web");
const vis = (pg, sel) => pg.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }, sel);
try {
  const { ctx, pg } = await page(sv.url);
  // 1) Mode Zen
  await pg.evaluate(() => { const t = document.querySelector('#tuto [data-tuto="passer"]'); if (t) t.click(); }); await wait(200);
  ok("Mode Zen : actif au premier lancement", await pg.evaluate(() => document.body.classList.contains("zen")));
  ok("Mode Zen : plus de « Mise à jour automatique : aucun lien de manifeste réglé » sur l'accueil", await pg.evaluate(() => !/manifeste/i.test(document.querySelector("#v-ouvrir").innerText)), await pg.evaluate(() => document.querySelector("#repliInfo").textContent));
  ok("Mode Zen : message d'accueil utile à la place (« Aucune base sur cet appareil… Créer ma base »)", await pg.evaluate(() => /Aucune base sur cet appareil/.test(document.querySelector("#repliInfo").textContent)));
  ok("Mode Zen : état « Pas encore de base sur cet appareil » (vocabulaire : base, pas Cortex)", await pg.evaluate(() => /Pas encore de base sur cet appareil/.test(document.querySelector("#etat").textContent)));
  ok("Mode Zen : explication de la sauvegarde Cortex raccourcie (< 330 caractères) et qui cite « Créer ma base » et « Exporter ma base chiffrée »", await pg.evaluate(() => { const t = document.querySelector("#cortexExplication").textContent; return t.length < 330 && t.includes("« Créer ma base »") && t.includes("« Exporter ma base chiffrée »"); }));
  await capture(pg, "01-mode-zen-sans-ligne-manifeste-mobile");
  // 2) Réglages : l'état du manifeste y reste ; verrouillage automatique ; conférence présente (dépôt complet)
  await pg.evaluate(() => onglet("reglages")); await wait(300);
  ok("Réglages : l'état « aucun lien de manifeste réglé (import manuel) » est affiché ici", await pg.evaluate(() => /aucun lien de manifeste réglé \(import manuel\)/.test(document.querySelector("#rDrive").textContent)));
  ok("Réglages : verrouillage automatique proposé, 15 min par défaut (5, 15, 30, 60, jamais)", await pg.evaluate(() => document.querySelector("#rVerrou").value === "15" && [...document.querySelectorAll("#rVerrou option")].map((o) => o.value).join(",") === "5,15,30,60,0"));
  ok("Réglages (dépôt complet) : case Conférence présente, mention « absente » cachée", await vis(pg, "#rConference") && !(await vis(pg, "#rConfAbsente")));
  await capture(pg, "02-reglages-verrouillage-mobile");
  // 3) création d'une base : écrite en Argon2id, relue avec la phrase
  await pg.evaluate(() => onglet("ouvrir")); await pg.evaluate(() => document.querySelector("#btnVierge").click()); await wait(400);
  await pg.type("#vP1", "tartine girafe nuage piano orage"); await pg.type("#vP2", "tartine girafe nuage piano orage");
  await (await pg.$("#vFichiers")).uploadFile(B.RACINE + "/tests/data/exports-exemples/chatgpt-conversations.json"); await wait(400);
  await pg.evaluate(() => document.querySelector("#vCreer").click());
  await pg.waitForFunction(() => typeof db !== "undefined" && db, { timeout: 90000 }).catch(() => {});
  const ent = await pg.evaluate(async () => { const b = await idbGet("vierge"); const e = enteteDe(b); return b ? { kdf: e.kdf, a: e.argon2 } : null; });
  ok("création : la base enregistrée est chiffrée en Argon2id (kdf 2 ; 3 passes, 1 voie, 64 Mio)", ent && ent.kdf === 2 && ent.a.t === 3 && ent.a.p === 1 && ent.a.mMio === 64, JSON.stringify(ent));
  // 4) verrouillage automatique (durée raccourcie pour le test : 0,02 min ≈ 1,2 s)
  await pg.evaluate(() => localStorage.setItem("eai4-verrou-min", "0.02"));
  await pg.waitForFunction(() => !db, { timeout: 15000 }).catch(() => {});
  ok("verrouillage automatique : sans activité, la base se referme toute seule (db effacée de la mémoire)", await pg.evaluate(() => !db && document.querySelector("#btnVerrou").hidden));
  ok("verrouillage automatique : l'utilisateur est prévenu (message « refermée après … sans activité »)", await pg.evaluate(() => /refermée après .* sans activité/.test(document.querySelector("#toast").textContent)));
  ok("verrouillage automatique : l'écran ne dit plus « ta base est vide » mais « fermée : entre ta phrase » ; durée lisible (« 1 s », pas « 0.02 min »)", await pg.evaluate(() => /fermée/.test(document.querySelector("#premierPasTexte").textContent) && !/vide au départ/.test(document.querySelector("#premierPasTexte").textContent) && !/0\.02/.test(document.querySelector("#toast").textContent)));
  await capture(pg, "03-verrouillage-automatique-mobile");
  await pg.evaluate(() => localStorage.setItem("eai4-verrou-min", "0"));
  await pg.evaluate(() => { const b = document.querySelector("#btnDejaCortex"); if (b && b.getAttribute("aria-expanded") === "false" && !document.querySelector("#blocCortex").offsetParent) b.click(); });
  await pg.waitForSelector("#phrase", { visible: true, timeout: 10000 }).catch(() => {});
  await pg.type("#phrase", "tartine girafe nuage piano orage"); await pg.evaluate(() => document.querySelector("#formPhrase button[type=submit]").click());
  await pg.waitForFunction(() => typeof db !== "undefined" && db, { timeout: 60000 }).catch(() => {});
  ok("réouverture : la base Argon2id se rouvre avec la phrase (dans le navigateur)", await pg.evaluate(() => !!db && q1("SELECT count(*) n FROM messages").n > 0));
  await pg.evaluate(() => localStorage.setItem("eai4-verrou-min", "0.02")); await wait(800);
  await pg.mouse.click(10, 10); await pg.keyboard.press("Shift"); await wait(800); await pg.mouse.click(10, 10); await wait(500);
  ok("verrouillage automatique : l'activité (toucher, clavier) repousse le délai", await pg.evaluate(() => !!db));
  await pg.evaluate(() => localStorage.setItem("eai4-verrou-min", "0")); await wait(2000);
  ok("verrouillage automatique : « jamais » le coupe", await pg.evaluate(() => !!db));
  await ctx.close();
  // 5) édition SANS conférence (ce que contiennent les binaires officiels)
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "eai404ui-")), copie = tmp + "/web"; fs.cpSync(B.RACINE + "/web", copie, { recursive: true });
  execFileSync("python3", [B.RACINE + "/outils/edition_sans_conference.py", copie]);
  const sv2 = await servir(copie); const n0 = erreurs.length;
  const { ctx: c2, pg: p2 } = await page(sv2.url);
  ok("sans conférence : l'appli démarre sans erreur JavaScript (Mode Zen)", erreurs.length === n0 && await p2.evaluate(() => document.body.classList.contains("zen") && Conference.absente === true), erreurs.slice(n0).join(" | "));
  await p2.evaluate(() => { const t = document.querySelector('#tuto [data-tuto="passer"]'); if (t) t.click(); }); await wait(200);
  await p2.evaluate(() => document.querySelector("#btnDemo").click());
  await p2.waitForFunction(() => typeof db !== "undefined" && db, { timeout: 60000 }).catch(() => {});
  await p2.evaluate(() => { document.querySelector("#q").value = "pain"; document.querySelector("#barre").requestSubmit(); }); await wait(800);
  ok("sans conférence : démo ouverte et recherche « pain » → résultats", await p2.evaluate(() => document.querySelectorAll("#res .carte, #res .res, #res article").length > 0 || /pain/i.test(document.querySelector("#res").textContent)));
  ok("sans conférence : bascule Conférence et onglets Comptes/Journal cachés", await p2.evaluate(() => document.querySelector("#modeBascule").hidden && document.querySelector('#onglets [data-v="comptes"]').hidden));
  await p2.evaluate(() => onglet("reglages")); await wait(300);
  ok("sans conférence : Réglages dit « module expérimental absent de cette édition », case cachée", await vis(p2, "#rConfAbsente") && !(await vis(p2, "#rConference")));
  await capture(p2, "04-reglages-edition-sans-conference-mobile");
  ok("sans conférence : même si l'ancien réglage « conférence = 1 » traîne, elle reste coupée", await p2.evaluate(() => { localStorage.setItem("eai4-conference", "1"); return conferenceActive() === false; }));
  await c2.close(); sv2.s.close();
} catch (x) { ok("exécution sans exception", false, x.stack); }
ok("aucune requête sortante (seulement 127.0.0.1, data:, blob:)", sortantes.length === 0, sortantes.join(" "));
ok("aucune erreur JavaScript", erreurs.length === 0, erreurs.join(" | "));
await br.close(); sv.s.close();
process.exit(B.resume("test-v404-ui"));

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// Tests v4 dans un vrai navigateur (Chrome mobile émulé) : aide AVANT toute base et sans réseau, guide d'import, création d'une base
// à partir des exports d'exemple FICTIFS + collage, ajout sans doublon, recherche, conférence coupée par défaut, export de la base,
// et AUCUNE requête sortante (tout reste sur 127.0.0.1). Phrase de test jetable.
import * as B from "./banc.mjs"; import { ok, wait } from "./banc.mjs";
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import puppeteer from "puppeteer-core";
const R0 = B.RACINE, WEB = R0 + "/web", EX = R0 + "/tests/data/exports-exemples", PH = "phrase de test jetable v4";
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
await pg.goto(sv.url, { waitUntil: "networkidle0" }); await wait(800);
// 1) aide disponible tout de suite, sans base
ok("aide : bouton « ? » visible dès le premier lancement (aucune base)", await pg.evaluate(() => { const b = document.querySelector("#btnAide"); const r = b.getBoundingClientRect(); return !b.hidden && r.width > 0 && r.height > 0; }));
ok("premier lancement : accueil « Bienvenue » avec Créer ma base + Guide + Aide", await pg.evaluate(() => !document.querySelector("#v-ouvrir").hidden && !!document.querySelector("#btnVierge") && !!document.querySelector("#btnGuide")));
// 1 bis) v4.0.2 : sans base, le bloc « Ouvrir Cortex » est replié derrière « J'ai déjà une sauvegarde Cortex », avec l'explication
await pg.waitForFunction(() => document.querySelector("#ouvrirInfo").textContent.length > 0, { timeout: 30000 }).catch(() => {});
const vis = (sel) => pg.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }, sel);
ok("accueil sans base : bloc « Ouvrir Cortex » replié (boutons d'import cachés)", !(await vis("#blocCortex")) && !(await vis("#btnChoisirDrive")) && !(await vis("#btnChoisirStd")) && !(await vis("#phrase")));
ok("accueil sans base : bouton « J'ai déjà une sauvegarde Cortex » visible, aria-expanded=false, aria-controls=blocCortex", await vis("#btnDejaCortex") && await pg.evaluate(() => { const b = document.querySelector("#btnDejaCortex"); return b.textContent.trim() === "J'ai déjà une sauvegarde Cortex" && b.getAttribute("aria-expanded") === "false" && b.getAttribute("aria-controls") === "blocCortex" && b.tagName === "BUTTON"; }));
ok("accueil sans base : explication d'une Cortex qui cite les vrais boutons (« Créer ou compléter ma base », « Exporter ma base chiffrée »)", await vis("#cortexExplication") && await pg.evaluate(() => { const t = document.querySelector("#cortexExplication").textContent; return /cortex\.sqlite\.gz\.enc/.test(t) && t.includes("« " + document.querySelector("#btnVierge").textContent.trim() + " »") && t.includes("« " + document.querySelector("#rExporter").textContent.trim() + " »") && /autre appareil/.test(t); }));
await pg.evaluate(() => document.querySelector("#btnDejaCortex").click()); await wait(200);
ok("repli : un clic déplie le bloc (aria-expanded=true, « Choisir depuis Drive / Fichiers » visible)", await vis("#blocCortex") && await vis("#btnChoisirDrive") && await vis("#btnChoisirStd") && await pg.evaluate(() => document.querySelector("#btnDejaCortex").getAttribute("aria-expanded") === "true"));
await pg.evaluate(() => document.querySelector("#btnDejaCortex").click()); await wait(200);
ok("repli : un second clic le replie (aria-expanded=false)", !(await vis("#blocCortex")) && await pg.evaluate(() => document.querySelector("#btnDejaCortex").getAttribute("aria-expanded") === "false"));
await pg.tap("#btnAide"); await wait(300);
ok("aide : la vue s'ouvre avec sa barre de recherche", await pg.evaluate(() => !document.querySelector("#v-aide").hidden && !!document.querySelector("#aideQ")));
await pg.type("#aideQ", "comment faire mon take out"); await wait(500);
const rep = await pg.evaluate(() => { const f = document.querySelector("#aideRes .aide-fiche"); return f ? { id: f.dataset.aideId, open: f.open } : null; });
ok("aide : « comment faire mon take out » → fiche Takeout ouverte en premier", rep && /takeout|gemini/.test(rep.id) && rep.open, JSON.stringify(rep));
await pg.evaluate(() => document.querySelector('[data-aide-cat="securite"]').click()); await wait(200);
ok("aide : thème « Confidentialité » liste ses fiches", await pg.evaluate(() => document.querySelectorAll("#aideRes .aide-fiche").length >= 4));
// 2) guide
await pg.evaluate(() => document.querySelector("#aideGuide").click()); await wait(300);
ok("guide d'import : une carte par IA (≥ 9) avec étapes", await pg.evaluate(() => !document.querySelector("#v-guide").hidden && document.querySelectorAll("#guideContenu details.guide").length >= 9 && document.querySelectorAll("#guideContenu ol li").length > 25));
// 3) création de la base
await pg.evaluate(() => document.querySelector("#gAllerImport").click()); await wait(400);
ok("import : vue ouverte en mode « créer » (pas encore de base)", await pg.evaluate(() => !document.querySelector("#v-vierge").hidden && !document.querySelector("#vModeCreer").hidden && document.querySelector("#vCreer").textContent === "Créer ma base"));
const fichiers = fs.readdirSync(EX).filter((f) => !f.endsWith(".md")).map((f) => EX + "/" + f);
await (await pg.$("#vFichiers")).uploadFile(...fichiers); await wait(300);
await pg.type("#vColle", "Vous : Parle-moi des hérissons cosmiques\nClaude : Ce sont des créatures inventées."); await pg.select("#vIa", "claude");
await pg.evaluate(() => document.querySelector("#vAjouterCollage").click()); await wait(200);
ok("import : fichiers + collage listés comme prêts", await pg.evaluate(() => /12 fichier\(s\).*1 collage/.test(document.querySelector("#vPrets").textContent)), await pg.evaluate(() => document.querySelector("#vPrets").textContent));
await pg.type("#vP1", PH); await pg.type("#vP2", PH);
await pg.evaluate(() => document.querySelector("#vCreer").click());
await pg.waitForFunction(() => document.body.classList.contains("cortex-ouvert"), { timeout: 60000 }).catch(() => {});
const j1 = await pg.evaluate(() => document.querySelector("#vJournal").textContent);
ok("import : base créée, chiffrée et ouverte", await pg.evaluate(() => document.body.classList.contains("cortex-ouvert")), j1);
const det = await pg.evaluate(() => document.querySelector("#etatDetail").textContent);
ok("base : nombre de messages et de sources affiché", /messages · (9|1\d) sources/.test(det), det);
// recherche
await pg.evaluate(() => { document.querySelector("#q").value = "hérissons"; document.querySelector("#barre").requestSubmit(); }); await wait(800);
ok("recherche : le collage est trouvé", await pg.evaluate(() => /cosmiques/.test(document.querySelector("#res").textContent)));
await pg.evaluate(() => { document.querySelector("#q").value = "zirconie"; document.querySelector("#barre").requestSubmit(); }); await wait(800);
ok("recherche : le Takeout HTML est trouvé (sans accent ni majuscule)", await pg.evaluate(() => /Zirconie/i.test(document.querySelector("#res").textContent)));
const nb1 = await pg.evaluate(() => db.exec("SELECT count(*) FROM messages")[0].values[0][0]);
// 4) ajout : même lot → aucun doublon ; mauvaise phrase → base intacte
await pg.evaluate(() => document.querySelector("#btnVierge") ? ouvrirImport() : null); await wait(400);
ok("import : base existante → mode « Ajouter à ma base »", await pg.evaluate(() => !document.querySelector("#vModeAjouter").hidden && document.querySelector("#vCreer").textContent === "Ajouter à ma base"));
await (await pg.$("#vFichiers")).uploadFile(...fichiers); await pg.type("#vPA", "mauvaise phrase");
await pg.evaluate(() => document.querySelector("#vCreer").click()); await wait(4000);
ok("ajout avec mauvaise phrase : refusé, base non modifiée", await pg.evaluate(() => /phrase incorrecte/.test(document.querySelector("#vJournal").textContent)));
await pg.evaluate(() => (document.querySelector("#vPA").value = "")); await pg.type("#vPA", PH);
await pg.evaluate(() => document.querySelector("#vCreer").click());
await pg.waitForFunction(() => /Ouverture/.test(document.querySelector("#vJournal").textContent) && document.body.classList.contains("cortex-ouvert"), { timeout: 60000 }).catch(() => {}); await wait(1500);
const nb2 = await pg.evaluate(() => db.exec("SELECT count(*) FROM messages")[0].values[0][0]);
ok(`ajout du même lot : aucun doublon (${nb1} → ${nb2} messages)`, nb1 > 20 && nb2 === nb1, await pg.evaluate(() => document.querySelector("#vJournal").textContent));
// 5) réglages : conférence coupée par défaut, export
await pg.evaluate(() => onglet("reglages")); await wait(300);
ok("conférence multi-IA coupée par défaut (bascule et onglets cachés)", await pg.evaluate(() => document.querySelector("#modeBascule").hidden && document.querySelector('#onglets [data-v="comptes"]').hidden && !document.querySelector("#rConference").checked));
ok("réglages : connexion « sans » cochée par défaut", await pg.evaluate(() => document.querySelector('input[name=rCnx][value=sans]').checked));
await pg.evaluate(() => { document.querySelector("#rConference").checked = true; document.querySelector("#rSauver").click(); }); await wait(300);
ok("conférence : activable par l'utilisateur dans Réglages", await pg.evaluate(() => !document.querySelector("#modeBascule").hidden));
await pg.evaluate(() => { document.querySelector("#rConference").checked = false; document.querySelector("#rSauver").click(); }); await wait(200);
const dl = fs.mkdtempSync(os.tmpdir() + "/eai4dl-"); const bcdp = await br.target().createCDPSession(); await bcdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dl, browserContextId: ctx.id });
await pg.evaluate(() => document.querySelector("#rExporter").click()); await wait(2500);
const exp = fs.readdirSync(dl).filter((f) => f.endsWith(".enc"));
ok("export de la base chiffrée : fichier .enc téléchargé, en-tête ELEAIM2, sans texte lisible", exp.length === 1 && fs.readFileSync(dl + "/" + exp[0]).subarray(0, 7).toString() === "ELEAIM2" && !fs.readFileSync(dl + "/" + exp[0]).includes("cosmiques"), exp.join(",") + " / " + await pg.evaluate(() => document.querySelector("#rExpMsg").textContent));
// 6) verrou puis aide toujours là
await pg.evaluate(() => document.querySelector("#btnVerrou").click()); await wait(800);
ok("accueil avec une base : bloc « Ouvrir Cortex » affiché comme avant (phrase + import), sans le repli", await pg.evaluate(() => { const v = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.width > 0 && r.height > 0; }; return v("#blocCortex") && v("#phrase") && v("#btnChoisirDrive") && !v("#btnDejaCortex") && document.querySelector("#cortexRepli").hidden; }), await pg.evaluate(() => JSON.stringify({ zen: document.body.className, bc: document.querySelector("#blocCortex").getBoundingClientRect().height, ph: document.querySelector("#phrase").getBoundingClientRect().height, fp: document.querySelector("#formPhrase").hidden, dc: document.querySelector("#btnDejaCortex").getBoundingClientRect().height, rep: document.querySelector("#cortexRepli").hidden, base, ab: aUneBaseAppareil })));
await pg.tap("#btnAide"); await wait(300); await pg.evaluate(() => (document.querySelector("#aideQ").value = "")); await pg.type("#aideQ", "j'ai oublié ma phrase"); await wait(500);
ok("aide après verrouillage : répond toujours", await pg.evaluate(() => (document.querySelector("#aideRes .aide-fiche") || {}).dataset?.aideId === "dem-phrase-oubli"));
ok("aucune requête sortante pendant tout le parcours (seulement 127.0.0.1, data:, blob:)", sortantes.length === 0, sortantes.join(" "));
ok("aucune erreur JavaScript", erreurs.length === 0, erreurs.join(" | "));
await br.close(); sv.s.close(); fs.rmSync(dl, { recursive: true, force: true });
process.exit(B.resume("test-v4-ui"));

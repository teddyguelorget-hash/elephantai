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
  ok("premier lancement (Mode Zen) : onglets cachés ; restent « ? », un gros « Créer ma base », la démo et « J'ai déjà une sauvegarde » discret", await pg.evaluate(() => document.body.classList.contains("zen")) && !(await vis("#blocVues")) && await vis("#btnAide") && await vis("#btnVierge") && await vis("#btnDemo") && await vis("#btnDejaCortex") && await pg.evaluate(() => document.querySelector("#btnVierge").textContent.trim() === "Créer ma base"));
  ok("Mode Zen : identité gardée (fond #05070c, bouton principal cyan #22d3ee)", await pg.evaluate(() => getComputedStyle(document.body).backgroundColor === "rgb(5, 7, 12)" && getComputedStyle(document.querySelector("#btnVierge")).backgroundColor === "rgb(34, 211, 238)"));
  // visite guidée : l'éléphant parle, un message par écran, liens officiels, on peut la passer et la revoir
  ok("visite guidée : affichée au 1er lancement, l'éléphant se présente (1/6 hors Android, sans l'écran Play Protect)", await vis("#tuto") && await pg.evaluate(() => /moi c'est l'éléphant/.test(document.querySelector("#tuto").textContent) && /1\/6/.test(document.querySelector("#tuto").textContent) && !/Play Protect/.test(TUTO.map((t) => t.dit.join(" ")).join(" "))));
  ok("visite guidée : ton honnête (« rassemble et fouille… ce que tu me confies », pas de « va chercher »)", await pg.evaluate(() => { const t = TUTO.map((x) => x.dit.join(" ")).join(" "); return /rassemble et fouille/.test(t) && !/va chercher/.test(t) && /sauf modèle local/.test(t); }));
  for (let k = 0; k < 2; k++) await pg.evaluate(() => document.querySelector('#tuto [data-tuto="suiv"]').click());
  ok("visite guidée : écran des exports avec les pages OFFICIELLES (Google Takeout, aide OpenAI, aide Anthropic), pas de connexion intégrée", await pg.evaluate(() => { const b = [...document.querySelectorAll("#tuto [data-tuto^='url:']")].map((x) => x.dataset.tuto); return b.includes("url:https://takeout.google.com/") && b.some((u) => u.startsWith("url:https://help.openai.com/")) && b.some((u) => u.startsWith("url:https://support.claude.com/")) && /je ne me connecte nulle part/.test(document.querySelector("#tuto").textContent); }));
  await pg.evaluate(() => document.querySelector('#tuto [data-tuto="passer"]').click());
  ok("visite guidée : « Passer » la ferme et s'en souvient", !(await vis("#tuto")) && await pg.evaluate(() => localStorage.getItem("eai4-tuto") === "vu"));
  await pg.evaluate(() => document.querySelector("#btnAide").click()); await wait(300);
  await pg.evaluate(() => document.querySelector("#btnTuto").click()); await wait(200);
  ok("visite guidée : « Revoir la visite guidée » depuis l'Aide la relance au début", await vis("#tuto") && await pg.evaluate(() => /1\//.test(document.querySelector("#tuto .qui").textContent)));
  await pg.evaluate(() => { for (let k = 0; k < 4; k++) document.querySelector('#tuto [data-tuto="suiv"]').click(); document.querySelector('#tuto [data-tuto="aide:assistant-ia"]').click(); }); await wait(600);
  ok("visite guidée : le lien « Ce qu'un assistant peut faire » ouvre la bonne fiche d'aide", await pg.evaluate(() => { const f = document.querySelector('[data-aide-id="assistant-ia"]'); return !!f && f.open && /lecture seule/.test(f.textContent); }));
  await pg.evaluate(() => { document.querySelector('#tuto [data-tuto="passer"]').click(); montrer("ouvrir"); }); await wait(200);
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
// 6) revue externe (Claude) : surlignage, liens importés, recherches en clair, restauration puis complément, retour arrière
try {
  const ctx3 = await br.createBrowserContext(); const p3 = await ctx3.newPage();
  await p3.emulate({ viewport: { width: 1200, height: 900, isMobile: false, hasTouch: false, deviceScaleFactor: 1 } });
  p3.on("pageerror", (e) => erreurs.push(e.message)); const dialogues = []; p3.on("dialog", (dl) => { dialogues.push(dl.message()); dl[p3._refuser ? "dismiss" : "accept"](); });
  await p3.goto(sv.url, { waitUntil: "networkidle0" }); await p3.waitForFunction(() => /Pas encore/.test(document.querySelector("#etat").textContent), { timeout: 30000 });
  const ex = await p3.evaluate(() => [extrait("AT&T example", "amp"), extrait("<b>test</b>", "test mark")]);
  ok("surlignage : posé sur le texte brut, jamais dans une entité (« AT&amp;T ex<mark>amp</mark>le »)", ex[0] === "AT&amp;T ex<mark>amp</mark>le", ex[0]);
  ok("surlignage : « test mark » ne crée pas de fausse balise (« &lt;b&gt;<mark>test</mark>&lt;/b&gt; »)", ex[1] === "&lt;b&gt;<mark>test</mark>&lt;/b&gt;", ex[1]);
  ok("liens importés : javascript: et data: refusés, https accepté", await p3.evaluate(() => lienSur("javascript:alert(1)") === null && lienSur("data:text/html,x") === null && lienSur("https://chatgpt.com/c/1") === "https://chatgpt.com/c/1"));
  // restauration d'une sauvegarde (la Cortex de démo, phrase publique) dans le slot « Cortex importée », puis « Créer ou compléter ma base »
  await p3.evaluate(async () => { const r = await fetch("DEMO/cortex.sqlite.gz.enc"); await idbPut("cortex", await r.arrayBuffer()); localStorage.setItem("eai4-base", "importee"); });
  await p3.reload({ waitUntil: "networkidle0" }); await wait(1500);
  await p3.evaluate(() => document.querySelector("#btnVierge").click()); await wait(600);
  ok("restauration → « Créer ou compléter ma base » propose de COMPLÉTER la Cortex restaurée (4.0.2 : base neuve)", await p3.evaluate(() => !document.querySelector("#vModeAjouter").hidden && document.querySelector("#vModeCreer").hidden && /Cortex restaurée/.test(document.querySelector("#vSource").textContent)));
  await p3.type("#vPA", "phrase-de-demo-elephantai-publique");
  await (await p3.$("#vFichiers")).uploadFile(B.RACINE + "/tests/data/exports-exemples/claude-conversations.json"); await wait(400);
  await p3.evaluate(() => document.querySelector("#vCreer").click());
  await p3.waitForFunction(() => typeof db !== "undefined" && db && /Base vierge ouverte/.test(document.querySelector("#etat").textContent), { timeout: 90000 }).catch(() => {});
  const apres = await p3.evaluate(() => ({ n: q1("SELECT count(*) n FROM messages").n, demo: q1("SELECT count(*) n FROM msg_fts WHERE msg_fts MATCH 'pain'").n, claude: q1("SELECT count(*) n FROM conversations WHERE ia='claude'").n, base }));
  ok("complément de la Cortex restaurée : la démo (« pain perdu ») ET les conversations Claude ajoutées sont dans la même base", apres.demo > 0 && apres.claude > 0 && apres.base === "vierge", JSON.stringify(apres));
  ok("complément : la Cortex importée d'origine est restée intacte", await p3.evaluate(async () => { const a = new Uint8Array(await idbGet("cortex")), b = new Uint8Array(await (await fetch("DEMO/cortex.sqlite.gz.enc")).arrayBuffer()); return a.length === b.length && a.every((x, i) => x === b[i]); }));
  ok("progression : barre role=progressbar présente et repliée une fois le travail fini (halo arrêté)", await p3.evaluate(() => document.querySelector("#progression").getAttribute("role") === "progressbar" && document.querySelector("#progression").hidden && !document.body.classList.contains("travail")));
  ok("base d'exports : filtre « Statut » (sans objet en v4) caché", await p3.evaluate(() => document.querySelector("#fsStatut").hidden));
  await p3.evaluate(() => { document.querySelector("#q").value = "pain perdu"; document.querySelector("#barre").requestSubmit(); }); await wait(800);
  ok("pastilles de couleur par IA : chaque badge porte data-ia et une pastille colorée, le nom reste écrit (pas seulement la couleur)", await p3.evaluate(() => { const b = [...document.querySelectorAll("#res .badge[data-ia]")]; return b.length > 0 && b.every((x) => x.textContent.trim().length > 0 && getComputedStyle(x, "::before").backgroundColor !== "rgba(0, 0, 0, 0)"); }));
  ok("écran d'import : rappel « exports d'origine en clair, à ranger hors ligne »", await p3.evaluate(() => /en clair/.test(document.querySelector("#vClair").textContent) && /hors ligne/.test(document.querySelector("#vClair").textContent)));
  // recherches : pas de texte en clair dans le stockage par défaut
  await p3.evaluate(() => { document.querySelector("#q").value = "pain perdu"; document.querySelector("#barre").requestSubmit(); }); await wait(800);
  const st = await p3.evaluate(() => ({ hist: localStorage.getItem("eai4-hist"), j: localStorage.getItem("eai4-journal") || "", recents: document.querySelector("#recents").textContent }));
  ok("recherches : rien en clair dans localStorage par défaut (ni historique, ni journal)", st.hist === null && !/pain perdu/.test(st.j), JSON.stringify(st).slice(0, 200));
  ok("recherches : « Recherches récentes » marche quand même pendant la session (en mémoire)", /pain perdu/.test(st.recents));
  await p3.evaluate(() => { document.querySelector('#onglets [data-v="reglages"]').click(); }); await wait(300);
  await p3.evaluate(() => document.querySelector("#rHistorique").click()); await wait(200);
  ok("recherches : historique persistant seulement si coché dans Réglages", await p3.evaluate(() => /pain perdu/.test(localStorage.getItem("eai4-hist") || "")));
  await p3.evaluate(() => document.querySelector("#rEffacerHist").click()); await wait(200);
  ok("recherches : « Effacer mes recherches récentes » vide l'historique", await p3.evaluate(() => JSON.parse(localStorage.getItem("eai4-hist") || "[]").length === 0 || localStorage.getItem("eai4-hist") === null));
  // « Créer plutôt une nouvelle base » demande confirmation ; refuser ne change rien
  await p3.evaluate(() => document.querySelector("#btnVierge").click()); await wait(400);
  p3._refuser = true; await p3.evaluate(() => document.querySelector("#vNouvelle").click()); await wait(300); p3._refuser = false;
  ok("« Créer plutôt une nouvelle base » : confirmation demandée ; refusée → on reste en mode « compléter »", dialogues.some((m) => /NOUVELLE base/.test(m)) && await p3.evaluate(() => !document.querySelector("#vModeAjouter").hidden));
  // 2e ajout puis « Revenir à la base précédente » (la copie vierge-precedent est enfin relisible)
  const avant2 = apres.n;
  await p3.type("#vPA", "phrase-de-demo-elephantai-publique");
  await (await p3.$("#vFichiers")).uploadFile(B.RACINE + "/tests/data/exports-exemples/mistral-export.json"); await wait(400);
  await p3.evaluate(() => document.querySelector("#vCreer").click());
  await p3.waitForFunction((n) => typeof db !== "undefined" && db && q1("SELECT count(*) n FROM messages").n > n, { timeout: 90000 }, avant2).catch(() => {});
  await p3.evaluate(() => { document.querySelector('#onglets [data-v="reglages"]').click(); }); await wait(300);
  await p3.evaluate(() => document.querySelector("#rRevenir").click()); await wait(1500);
  await p3.type("#phrase", "phrase-de-demo-elephantai-publique"); await p3.evaluate(() => document.querySelector("#formPhrase").requestSubmit());
  await p3.waitForFunction(() => typeof db !== "undefined" && db, { timeout: 90000 }).catch(() => {});
  ok("« Revenir à la base précédente » remet la base d'avant le dernier ajout", await p3.evaluate((n) => q1("SELECT count(*) n FROM messages").n === n, avant2));
  await ctx3.close();
} catch (x) { ok("revue externe : sans exception", false, x.stack); }
ok("aucune requête sortante (seulement 127.0.0.1, data:, blob:)", sortantes.length === 0, sortantes.join(" "));
ok("aucune erreur JavaScript", erreurs.length === 0, erreurs.join(" | "));
await br.close(); sv.s.close();
process.exit(B.resume("test-v403-ui"));

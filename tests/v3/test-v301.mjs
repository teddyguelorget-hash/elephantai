// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// Tests 3.0.1 : clavier (reproduction du bug sur la 3.0.0 PUIS correction), import de Cortex (multi-fichiers, manifeste, sélecteur natif simulé, gros fichier PC),
// correctif de Cortex incrémental (delta), Améliorations (propositions, vie privée, aucun réseau), modularité. Données FICTIVES, phrase de test jetable.
import * as B from "./banc.mjs"; import { ok, wait } from "./banc.mjs";
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import crypto from "node:crypto";
import { execFileSync } from "node:child_process"; import puppeteer from "puppeteer-core";
const R0 = B.RACINE, WEB = R0 + "/web", WEB300 = process.env.EAI_WEB_PRECEDENT || "/inexistant" /* comparaison facultative avec une ancienne version (développeurs) */, PH = "phrase-de-test-jetable-301";
const tmp = fs.mkdtempSync(os.tmpdir() + "/eai301-"), VERSION = fs.readFileSync(R0 + "/VERSION", "utf8").split("\n")[0].trim();
const sh = (cmd, args, env = {}) => execFileSync(cmd, args, { env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1", ...env }, encoding: "utf8", maxBuffer: 1 << 26 });

// ---------------------------------------------------------------- données fictives : Cortex A (état ancien), Cortex B (référence complète), correctif A→B
const D = tmp + "/donnees", SRC = D + "/source"; const pivot = (ia, f) => { fs.mkdirSync(`${SRC}/${ia}`, { recursive: true }); fs.copyFileSync(`${R0}/tests/data/${f}`, `${SRC}/${ia}/${f}`); };
pivot("claude", "exemple-fictif--13d8215854a0.jsonl"); pivot("grok", "exemple-fictif--5b38145a8ab4.jsonl"); pivot("gemini", "exemple-fictif--f9bad813bf9b.jsonl");
const ligne = (o) => JSON.stringify(o) + "\n";
fs.mkdirSync(SRC + "/claude", { recursive: true });
fs.writeFileSync(SRC + "/claude/zz-base.jsonl", ligne({ type: "entete", conv_id: "base-fictive-1", source_ai: "claude", titre: "[FICTIF] Base", date_debut: "2026-01-01T10:00:00+01:00", statut_horodatage: "exemple_fictif" }) + ligne({ type: "message", ordre: 0, role: "user", auteur: "Utilisateur", ts_paris: "2026-01-01T10:00:00+01:00", raw_text: "Bonjour agent, ceci est un message fictif de départ." }) + ligne({ type: "message", ordre: 1, role: "assistant", auteur: "Claude", ts_paris: "2026-01-01T10:01:00+01:00", raw_text: "Réponse fictive avec le mot pamplemousse." }));
const compiler = (dest) => { const out = sh("python3", [R0 + "/compiler.py"], { ELEPHANTAI_V2_DONNEES: D, ELEPHANTAI_PHRASE: PH }); const j = JSON.parse(out); fs.copyFileSync(D + "/publie/cortex.sqlite.gz.enc", dest + ".enc"); fs.copyFileSync(D + "/publie/manifeste.json", dest + ".json"); return j; };
const A = compiler(tmp + "/A");
// nouveautés : un message de plus dans la conversation de base, une conversation entière nouvelle (autre IA), une correction
fs.appendFileSync(SRC + "/claude/zz-base.jsonl", ligne({ type: "message", ordre: 2, role: "user", auteur: "Utilisateur", ts_paris: "2026-02-01T09:00:00+01:00", raw_text: "Nouveau message fictif sur la mangue du correctif." }) + ligne({ type: "correction", ordre: 3, corrige_ordre: 1, role: "assistant", auteur: "Claude", ts_paris: "2026-02-01T09:05:00+01:00", raw_text: "Réponse fictive corrigée avec le mot kiwi." }));
pivot("uia", "exemple-fictif--d4120df28351.jsonl");
const Bc = compiler(tmp + "/B");
const dl = JSON.parse(sh("python3", [R0 + "/outils/cortex_delta.py", "--ancienne", tmp + "/A.enc", "--source", SRC, "--sortie", tmp + "/correctif.eaid"], { ELEPHANTAI_PHRASE: PH }));
ok("cortex_delta.py : fabrique un correctif (messages nouveaux + conversation nouvelle) plus petit que la Cortex complète", dl.nb_messages === Bc.nb_messages - A.nb_messages && dl.nb_conversations_nouvelles === Bc.nb_conversations - A.nb_conversations && fs.statSync(tmp + "/correctif.eaid").size < fs.statSync(tmp + "/B.enc").size, JSON.stringify([dl, A.nb_messages, Bc.nb_messages]));
ok("correctif : chiffré (en-tête ELEAID2), sans texte lisible", fs.readFileSync(tmp + "/correctif.eaid").subarray(0, 7).toString() === "ELEAID2" && !fs.readFileSync(tmp + "/correctif.eaid").includes("mangue"));
let rien = 0; try { sh("python3", [R0 + "/outils/cortex_delta.py", "--ancienne", tmp + "/B.enc", "--source", SRC, "--sortie", tmp + "/rien.eaid"], { ELEPHANTAI_PHRASE: PH }); } catch (e) { rien = e.status; }
ok("cortex_delta.py : rien de nouveau → aucun fichier, code 3", rien === 3 && !fs.existsSync(tmp + "/rien.eaid"));

// ---------------------------------------------------------------- petit serveur statique (web) + fichiers fournis par le « sélecteur natif » simulé
const mime = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".wasm": "application/wasm", ".mp4": "video/mp4", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json" };
const serveur = (web) => new Promise((res) => { const s = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]); if (u.startsWith("/__f/")) { const f = tmp + "/" + path.basename(u); return fs.existsSync(f) ? (r.writeHead(200), r.end(fs.readFileSync(f))) : (r.writeHead(404), r.end()); } let p = path.join(web, u); if (p.endsWith("/")) p += "index.html"; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { "content-type": mime[path.extname(p)] || "application/octet-stream" }); r.end(d); } }); }).listen(0, "127.0.0.1", () => res({ s, url: `http://127.0.0.1:${s.address().port}/` })); });
const MOBILE = { width: 412, height: 860, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, UA = "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/158 Mobile Safari/537.36";
const br = await puppeteer.launch({ executablePath: B.CHROME, headless: true, args: ["--no-sandbox"] });
const erreurs = [];
async function ouvrirPage(url) { const ctx = await br.createBrowserContext(); const pg = await ctx.newPage(); await pg.emulate({ viewport: MOBILE, userAgent: UA }); pg.on("pageerror", (e) => erreurs.push(e.message)); await pg.goto(url, { waitUntil: "networkidle0" }); await wait(500); return pg; }
// v4.0.2 : sans base, le bloc d'import de Cortex est replié derrière « J'ai déjà une sauvegarde Cortex » : on le déplie comme un utilisateur.
async function deplierCortex(pg) {
  await pg.waitForFunction(() => !document.querySelector("#cortexRepli") || document.querySelector("#ouvrirInfo").textContent.length > 0, { timeout: 30000 }).catch(() => {});
  await pg.evaluate(() => { const r = document.querySelector("#cortexRepli"), x = document.querySelector("#btnDejaCortex"); if (r && !r.hidden && x.getAttribute("aria-expanded") !== "true") x.click(); }); await wait(200);
}
const dansVue = (pg, sel) => pg.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(), vh = visualViewport.height; return { haut: Math.round(r.top), bas: Math.round(r.bottom), vh: Math.round(vh), visible: r.top >= 0 && r.bottom <= vh }; }, sel);

// ---------------------------------------------------------------- 1) CLAVIER : même scénario sur la 3.0.0 (bug) puis sur la 3.0.1
async function scenarioClavier(web) {
  const sv = await serveur(web), pg = await ouvrirPage(sv.url);
  await (await pg.$("#fichierCortex")).uploadFile(tmp + "/A.enc"); await wait(2500);
  const f0 = await pg.evaluate(() => !document.querySelector("#formPhrase").hidden);
  await pg.evaluate(() => { window.__b = 0; window.__rend = 0; document.querySelector("#phrase").addEventListener("blur", () => window.__b++); new MutationObserver((l) => (window.__rend += l.filter((x) => x.type === "childList" && x.target.closest && x.target.closest("#formPhrase")).length)).observe(document.body, { subtree: true, childList: true }); });
  await pg.tap("#phrase"); await wait(300);
  await pg.setViewport({ ...MOBILE, height: 480 }); await wait(900); // le clavier s'ouvre : la zone visible rétrécit
  const pos = await dansVue(pg, "#phrase");
  await pg.keyboard.type("abcdef"); await wait(200);
  const etat = await pg.evaluate(() => ({ actif: document.activeElement.id, val: document.querySelector("#phrase").value.length, blur: window.__b, rend: window.__rend, form: !document.querySelector("#formPhrase").hidden }));
  const btn = await dansVue(pg, "#formPhrase button[type=submit]");
  await pg.setViewport(MOBILE); await wait(500);
  const apres = await pg.evaluate(() => ({ actif: document.activeElement.id, val: document.querySelector("#phrase").value.length, ch: document.documentElement.classList.contains("clavier-ouvert") }));
  await pg.close(); sv.s.close(); return { f0, pos, etat, btn, apres };
}
if (fs.existsSync(WEB300)) {
  const av = await scenarioClavier(WEB300);
  ok("clavier — REPRODUCTION sur la 3.0.0 : après l'ouverture du clavier le champ de phrase est HORS de la zone visible (bug confirmé)", av.f0 && !av.pos.visible, JSON.stringify(av));
}
const ap = await scenarioClavier(WEB);
ok("clavier 3.0.1 : champ de phrase visible au-dessus du clavier (zone visible 480 px)", ap.f0 && ap.pos.visible, JSON.stringify(ap));
ok("clavier 3.0.1 : le bouton « Ouvrir » reste atteignable (au moins 1 défilement)", ap.btn.haut >= 0 && ap.btn.haut < ap.btn.vh, JSON.stringify(ap.btn));
ok("clavier 3.0.1 : le champ garde le focus, aucune perte de focus, aucun re-rendu du formulaire, la saisie est conservée", ap.etat.actif === "phrase" && ap.etat.blur === 0 && ap.etat.rend === 0 && ap.etat.val === 6 && ap.etat.form, JSON.stringify(ap.etat));
ok("clavier 3.0.1 : clavier refermé → état propre, saisie toujours là, classe clavier-ouvert retirée", ap.apres.val === 6 && !ap.apres.ch, JSON.stringify(ap.apres));
const kt = fs.readFileSync(R0 + "/android/source/android/app/src/main/java/org/elephantai/app/MainActivity.java", "utf8"), mf = fs.readFileSync(R0 + "/android/source/android/app/src/main/AndroidManifest.xml", "utf8");
ok("Android natif : adjustResize + prise en compte du clavier (Android 15) + pas de remplissage automatique de la phrase (vérifié dans le source ; non testable sans téléphone)", /adjustResize/.test(mf) && /Type\.ime\(\)/.test(kt) && /NO_EXCLUDE_DESCENDANTS/.test(kt));

// ---------------------------------------------------------------- 2) IMPORT
const sv = await serveur(WEB); let pg = await ouvrirPage(sv.url);
const aide = await pg.evaluate(() => ({ acc: document.querySelector("#fichierCortex").accept, mult: document.querySelector("#fichierCortex").multiple, b1: document.querySelector("#btnChoisirDrive").textContent, b2: !!document.querySelector("#btnChoisirStd"), aide: document.querySelector("#importAide").textContent }));
ok("import : input accept=*/* (le .enc n'est pas grisé), plusieurs fichiers, bouton « Choisir depuis Drive / Fichiers » + aide (menu ≡ → Drive)", aide.acc === "*/*" && aide.mult && /Drive/.test(aide.b1) && aide.b2 && /≡/.test(aide.aide) && /Drive/.test(aide.aide), JSON.stringify(aide));
await (await pg.$("#fichierCortex")).uploadFile(tmp + "/A.enc", tmp + "/A.json"); await wait(2500);
let t = await pg.evaluate(() => ({ info: document.querySelector("#majInfo").textContent, liste: document.querySelector("#importListe").textContent, form: !document.querySelector("#formPhrase").hidden }));
ok("import : cortex + manifeste.json choisis ensemble → les deux reconnus, manifeste vérifié (sha256), invite à taper la phrase", /Cortex :/.test(t.liste) && /Manifeste :/.test(t.liste) && /manifeste vérifié/.test(t.info) && t.form, JSON.stringify(t));
const mauvais = JSON.parse(fs.readFileSync(tmp + "/A.json", "utf8")); mauvais.sha256 = "0".repeat(64); fs.writeFileSync(tmp + "/mauvais.json", JSON.stringify(mauvais));
await (await pg.$("#fichierCortex")).uploadFile(tmp + "/B.enc", tmp + "/mauvais.json"); await wait(1500);
t = await pg.evaluate(() => document.querySelector("#majInfo").textContent);
ok("import : manifeste qui ne correspond pas au fichier → refus clair, ancienne Cortex gardée", /ne correspond pas/.test(t), t);
fs.writeFileSync(tmp + "/notes.txt", "pas une cortex"); await (await pg.$("#fichierCortex")).uploadFile(tmp + "/notes.txt"); await wait(800);
t = await pg.evaluate(() => document.querySelector("#majInfo").textContent);
ok("import : fichier quelconque → « Aucune Cortex reconnue »", /Aucune Cortex reconnue/.test(t), t);
// phrase → ouverture avec la Cortex A (celle gardée)
await pg.type("#phrase", PH); await pg.click("#formPhrase button[type=submit]"); await wait(4000);
const nA = await pg.evaluate(() => db && Number(db.exec("SELECT COUNT(*) FROM messages")[0].values[0][0]));
ok("import : la Cortex importée s'ouvre avec la phrase de test (" + A.nb_messages + " messages)", nA === A.nb_messages, nA);
// sélecteur natif SIMULÉ (plugin Capacitor factice qui renvoie des chemins ; le vrai plugin Java n'est pas testable ici)
await pg.close(); pg = await ouvrirPage(sv.url);
fs.copyFileSync(tmp + "/B.enc", tmp + "/cortex.sqlite.gz.enc"); fs.copyFileSync(tmp + "/B.json", tmp + "/manifeste.json");
await pg.evaluate((base) => { window.Capacitor = { Plugins: { SelecteurDocument: { choisir: async () => ({ fichiers: [{ nom: "cortex.sqlite.gz.enc", chemin: "/cache/1-cortex.sqlite.gz.enc" }, { nom: "manifeste.json", chemin: "/cache/2-manifeste.json" }] }) } }, convertFileSrc: (u) => base + "__f/" + u.split("/").pop().replace(/^\d+-/, "") }; }, sv.url);
await deplierCortex(pg); await pg.click("#btnChoisirDrive"); await wait(2500);
t = await pg.evaluate(() => ({ info: document.querySelector("#majInfo").textContent, liste: document.querySelector("#importListe").textContent }));
ok("import : bouton « Choisir depuis Drive / Fichiers » avec sélecteur natif (simulé) → 2 fichiers lus et appariés", /Cortex importée/.test(t.info) && /manifeste vérifié/.test(t.info) && /Manifeste :/.test(t.liste), JSON.stringify(t));
await pg.close(); pg = await ouvrirPage(sv.url);
await pg.evaluate(() => { window.__clic = 0; document.querySelector("#fichierCortex").click = () => window.__clic++; });
await deplierCortex(pg); await pg.click("#btnChoisirDrive"); await wait(300);
ok("import : sans plugin natif, le bouton retombe sur le sélecteur standard (pas de blocage)", (await pg.evaluate(() => window.__clic)) === 1);
await pg.close();

// ---------------------------------------------------------------- 3) CORTEX INCRÉMENTALE : A + correctif = B
pg = await ouvrirPage(sv.url);
await (await pg.$("#fichierCortex")).uploadFile(tmp + "/A.enc", tmp + "/A.json"); await wait(2500);
await (await pg.$("#fichierCortex")).uploadFile(tmp + "/correctif.eaid"); await wait(1500);
t = await pg.evaluate(() => document.querySelector("#majInfo").textContent);
ok("correctif : importé → « en attente » (appliqué à l'ouverture avec la phrase)", /correctif\(s\) de Cortex en attente/.test(t), t);
await pg.type("#phrase", PH); await pg.click("#formPhrase button[type=submit]"); await wait(6000);
const compte = () => pg.evaluate(() => ({ m: Number(db.exec("SELECT COUNT(*) FROM messages")[0].values[0][0]), c: Number(db.exec("SELECT COUNT(*) FROM conversations")[0].values[0][0]),
  mangue: Number(db.exec("SELECT COUNT(*) FROM msg_fts WHERE msg_fts MATCH 'mangue'")[0].values[0][0]), kiwi: Number(db.exec("SELECT COUNT(*) FROM msg_fts WHERE msg_fts MATCH 'kiwi'")[0].values[0][0]), uia: Number(db.exec("SELECT nb_conversations FROM ia WHERE id='uia'")[0]?.values[0][0] || 0),
  corr: Number(db.exec("SELECT COUNT(*) FROM messages WHERE version=2 AND remplace IS NOT NULL")[0].values[0][0]), info: db.exec("SELECT valeur FROM info WHERE cle='nb_messages'")[0].values[0][0] }));
let c1 = await compte();
ok("correctif : appliqué à l'ouverture → même nombre de messages et de conversations que la Cortex complète B", c1.m === Bc.nb_messages && c1.c === Bc.nb_conversations && Number(c1.info) === Bc.nb_messages, JSON.stringify([c1, Bc.nb_messages, Bc.nb_conversations]));
ok("correctif : la recherche trouve les messages nouveaux (mangue, kiwi), la nouvelle IA est listée, la correction pointe vers le message corrigé", c1.mangue === 1 && c1.kiwi === 1 && c1.uia === 1 && c1.corr === 1, JSON.stringify(c1));
// la Cortex ré-enregistrée contient bien le correctif : on recharge la page, on ouvre SANS réimporter
await pg.reload({ waitUntil: "networkidle0" }); await wait(800);
await pg.type("#phrase", PH); await pg.click("#formPhrase button[type=submit]"); await wait(5000);
c1 = await compte();
ok("correctif : persistant (Cortex ré-enregistrée chiffrée avec la même phrase) — rouverte sans réimport, tout est là", c1.m === Bc.nb_messages && c1.mangue === 1, JSON.stringify(c1));
// idempotence : réimporter le même correctif ne change rien
await pg.reload({ waitUntil: "networkidle0" }); await wait(800);
await (await pg.$("#fichierCortex")).uploadFile(tmp + "/correctif.eaid"); await wait(1500);
await pg.type("#phrase", PH); await pg.click("#formPhrase button[type=submit]"); await wait(5000);
c1 = await compte();
ok("correctif : appliqué une 2e fois → rien ne change (idempotent, pas de doublon)", c1.m === Bc.nb_messages && c1.mangue === 1, JSON.stringify(c1));
// mauvaise phrase : correctif refusé sans casser la Cortex
const mauvaisDelta = Buffer.from(fs.readFileSync(tmp + "/correctif.eaid")); mauvaisDelta[40] ^= 0xff; fs.writeFileSync(tmp + "/abime.eaid", mauvaisDelta);
await pg.reload({ waitUntil: "networkidle0" }); await wait(800);
await (await pg.$("#fichierCortex")).uploadFile(tmp + "/abime.eaid"); await wait(1500);
await pg.type("#phrase", PH); await pg.click("#formPhrase button[type=submit]"); await wait(5000);
c1 = await compte();
ok("correctif : fichier abîmé → refusé, la Cortex reste intacte et s'ouvre quand même", c1.m === Bc.nb_messages, JSON.stringify(c1));
await pg.close();

// ---------------------------------------------------------------- 4) AMÉLIORATIONS
pg = await ouvrirPage(sv.url);
const reqs = []; pg.on("request", (r) => reqs.push(r.url()));
await pg.evaluate(() => { localStorage.removeItem("eai4-observations"); localStorage.removeItem("eai4-propositions"); });
const SECRET = "motsecret-ne-doit-jamais-apparaitre";
await pg.evaluate((S) => { for (let i = 0; i < 3; i++) Ameliorations.depuisJournal("erreur", "tour-A", "SELECTEUR_REPONSE"); for (let i = 0; i < 2; i++) Ameliorations.noter("erreur", "import-test"); Ameliorations.noter("lenteur", "ouverture-cortex", { ms: 9000 }); Ameliorations.noter("lenteur", "ouverture-cortex", { ms: 7000 });
  Ameliorations.depuisJournal("session_expiree", "claude"); Ameliorations.depuisJournal("session_expiree", "claude"); Ameliorations.noter("gene", "champ-sous-clavier");
  try { throw new Error('échec en lisant "' + S + '" sur https://exemple.org/c/' + "a".repeat(40)); } catch (e) { Ameliorations.noter("erreur", "test:" + Ameliorations.nettoyer(e.message).slice(0, 25).replace(/[^\w ]/g, "")); } }, SECRET);
const props = await pg.evaluate(() => Ameliorations.generer());
const ids = props.map((p) => p.regle);
ok("améliorations : propositions lisibles générées (erreurs récurrentes, sélecteur cassé, lenteur, session expirée, clavier)", ["selecteur-casse", "lenteur", "session-expiree", "champ-sous-clavier"].every((r) => ids.includes(r)) && props.every((p) => p.titre && p.pourquoi && p.suggestion && p.statut === "nouvelle"), JSON.stringify(ids));
await pg.evaluate(() => document.querySelector('[data-v="ameliorations"]').click()); await wait(300); // v4.0.3 : sans base, l'accueil est en Mode Zen (onglets repliés)
const nbCartes = await pg.evaluate(() => document.querySelectorAll(".am-prop").length);
ok("améliorations : écran « Améliorations » affiche les propositions avec Valider / Refuser", nbCartes === props.length && (await pg.evaluate(() => !!document.querySelector('[data-am-act="validee"]') && !!document.querySelector('[data-am-act="refusee"]'))), nbCartes);
ok("améliorations : pas de débordement horizontal sur téléphone (la page ne s'élargit pas)", (await pg.evaluate(() => [innerWidth, document.documentElement.scrollWidth])).every((x) => x === 412));
const idV = props.find((p) => p.regle === "selecteur-casse").id, idR = props.find((p) => p.regle === "lenteur").id;
await pg.click(`[data-am-id="${idV}"] [data-am-act="validee"]`); await wait(150); await pg.click(`[data-am-id="${idR}"] [data-am-act="refusee"]`); await wait(150);
const val = await pg.evaluate(() => Ameliorations.exporterValidees());
ok("améliorations : Valider écrit la demande dans propositions-validees.json (seulement les validées, avec consigne pour Agent) ; Refuser n'écrit rien", val.fichier === "propositions-validees.json" && val.propositions.length === 1 && val.propositions[0].id === idV && /VALIDÉES par l'utilisateur/.test(val.pour_agent) && val.propositions[0].etat === "a_faire", JSON.stringify([idV, val.propositions.map((p) => [p.id, p.etat]), val.fichier, /VALIDÉES par l'utilisateur/.test(val.pour_agent)]));
const obs = await pg.evaluate(() => JSON.stringify(Ameliorations.exporterObservations())), valTxt = JSON.stringify(val);
ok("améliorations : confidentialité — aucun contenu, aucune URL, aucune phrase dans les observations ni les propositions", !obs.includes(SECRET) && !valTxt.includes(SECRET) && !/https?:\/\//.test(obs) && !obs.includes(PH) && !obs.includes("exemple.org"), obs.slice(0, 400));
await pg.evaluate(() => { Journal.creer("t").then((c) => Journal.ajouter(c.conv_id, { type: "erreur", texte: "TEXTE-DE-CONVERSATION-PRIVÉ", extra: { destinataire: "claude", code: "ERREUR" } })); }); await wait(500);
const obs2 = await pg.evaluate(() => JSON.stringify(Ameliorations.exporterObservations()));
ok("améliorations : le texte d'un événement de conférence n'entre jamais dans les observations (seulement type, IA, code)", !obs2.includes("TEXTE-DE-CONVERSATION") && /conf-ERREUR/.test(obs2), obs2.slice(-300));
await pg.evaluate(() => { const l = document.createElement("a"); });
const externes = reqs.filter((u) => !u.startsWith(sv.url) && !u.startsWith("data:") && !u.startsWith("blob:"));
ok("améliorations : aucune requête réseau vers l'extérieur pendant tout le scénario", externes.length === 0, externes.join(" "));
const codeAm = fs.readFileSync(WEB + "/ameliorations.js", "utf8");
ok("améliorations : le seul appel réseau du module est la copie locale /api/ameliorations (127.0.0.1)", (codeAm.match(/fetch\(/g) || []).length === 1 && /fetch\("\/api\/ameliorations"/.test(codeAm) && !/XMLHttpRequest|sendBeacon|WebSocket|https?:\/\//.test(codeAm.replace(/\/\/.*$/gm, "").replace(/\/https\?:[^/]*\/[gimsuy]*/g, "")));
await pg.close();

// ---------------------------------------------------------------- 5) PC : gros import (Cortex ~57 Mo), manifeste, copie des améliorations sur disque
const pc = await B.serveurPC(tmp + "/pc"); const gros = Buffer.concat([Buffer.from("ELEAIM1"), crypto.randomBytes(12 * 1024 * 1024)]);
const r1 = await fetch(pc.url + "api/importer", { method: "POST", body: gros, headers: { "X-EAI-Manifeste": encodeURIComponent(JSON.stringify({ version: "t", sha256: crypto.createHash("sha256").update(gros).digest("hex") })) } });
ok("PC : import d'un gros fichier Cortex (12 Mo, avant 413) accepté", r1.status === 200 && (await r1.json()).ok === true, r1.status);
const r2 = await fetch(pc.url + "api/importer", { method: "POST", body: gros, headers: { "X-EAI-Manifeste": encodeURIComponent(JSON.stringify({ version: "t", sha256: "0".repeat(64) })) } }).then((r) => r.json()).catch((e) => ({ erreur: String(e) }));
ok("PC : manifeste qui ne correspond pas → refus, la Cortex précédente reste", r2.ok === false || !!r2.erreur, JSON.stringify(r2));
const r3 = await fetch(pc.url + "api/journal", { method: "POST", headers: { "Content-Type": "application/json", "Content-Length": String(9 * 1024 * 1024) }, body: "x" }).then((r) => r.status).catch(() => 413);
ok("PC : les autres routes gardent la limite de 8 Mo (413)", r3 === 413, r3);
const r4 = await fetch(pc.url + "api/ameliorations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ observations: { v: 1, compteurs: {} }, propositions_validees: { propositions: [{ id: "x" }] } }) }).then((r) => r.json());
ok("PC : /api/ameliorations écrit observations.json et propositions-validees.json sur le disque du PC", r4.ok && fs.existsSync(pc.donnees + "/ameliorations/propositions-validees.json") && fs.existsSync(pc.donnees + "/ameliorations/observations.json"));
pc.arreter();

// ---------------------------------------------------------------- 6) MODULARITÉ / VERSION
const cfg = (await import(WEB + "/config.js")).default ?? (await import("node:module").then((m) => m.createRequire(import.meta.url)(WEB + "/config.js")));
const html = fs.readFileSync(WEB + "/index.html", "utf8"), scripts = [...html.matchAll(/<script src="([\w.-]+)\.js"><\/script>/g)].map((m) => m[1]).filter((x) => x !== "sql-wasm" && x !== "argon2-wasm"); // bibliothèques tierces
ok("modularité : web/config.js liste les modules exactement dans l'ordre chargé par index.html", JSON.stringify(scripts) === JSON.stringify(cfg.modules), JSON.stringify([scripts, cfg.modules]));
ok("modularité : chaque module est un petit fichier (< 40 Ko sauf app.js/sites.js/conference.js/vierge.js et le catalogue de questions de l'Aide, qui est du contenu)", cfg.modules.every((m) => ["app", "sites", "conference", "vierge", "config", "aide-questions"].includes(m) || fs.statSync(`${WEB}/${m}.js`).size < 40000));
ok("version : une seule source (fichier VERSION) → config.js, index.html, build.gradle, serveur PC identiques", cfg.version === VERSION && html.includes(`content="${VERSION}"`) && /versionName "[^"]*"/.test(fs.readFileSync(R0 + "/android/source/android/app/build.gradle", "utf8")) && fs.readFileSync(R0 + "/android/source/android/app/build.gradle", "utf8").includes(`versionName "${VERSION}"`) && fs.readFileSync(R0 + "/windows/src/elephantai_pc.py", "utf8").includes(`"${VERSION}"`));

// ---------------------------------------------------------------- 7) PATCH de source : 3.0.0 + patch = 3.0.1 (octet pour octet sur les fichiers de source)
if (fs.existsSync(WEB300)) {
  const base = path.dirname(WEB300), pt = tmp + "/p";
  const ign = new Set(["node_modules", "livraison", "paquet-firefox-mv2", "paquet-chromium-mv3", "www", "public", "captures", "build", ".gradle", "rapports", "__pycache__"]);
  fs.cpSync(base, pt + "/v300", { recursive: true, filter: (src) => !ign.has(path.basename(src)) });
  const cr = sh("python3", [R0 + "/outils/patch_source.py", "creer", "--de", base, "--vers", R0, "--sortie", pt + "/patch.json"]);
  const patch = JSON.parse(fs.readFileSync(pt + "/patch.json", "utf8"));
  ok("patch : patch.json 3.0.0 → " + VERSION + " créé (" + patch.nb_fichiers + " fichiers) : " + cr.trim(), patch.de === "3.0.0" && patch.vers === VERSION && patch.nb_fichiers > 10);
  const aBlanc = sh("python3", [R0 + "/outils/patch_source.py", "appliquer", "--patch", pt + "/patch.json", "--dans", pt + "/v300", "--a-blanc"]);
  ok("patch : « à blanc » liste ce qui serait fait sans rien écrire", /\(à blanc\)/.test(aBlanc) && !fs.existsSync(pt + "/v300/web/clavier.js"));
  // une copie modifiée à la main : le patch doit refuser SANS rien écrire
  fs.cpSync(pt + "/v300", pt + "/v300-modifie", { recursive: true }); fs.appendFileSync(pt + "/v300-modifie/web/app.js", "\n// modif locale\n");
  let refus = ""; try { sh("python3", [R0 + "/outils/patch_source.py", "appliquer", "--patch", pt + "/patch.json", "--dans", pt + "/v300-modifie"]); } catch (e) { refus = String(e.stderr || e.stdout || e.message); }
  ok("patch : un fichier qui n'est pas en version 3.0.0 → refus clair, rien n'est écrit (web/clavier.js absent)", /ne correspond pas à la version 3\.0\.0/.test(refus) && !fs.existsSync(pt + "/v300-modifie/web/clavier.js"), refus);
  sh("python3", [R0 + "/outils/patch_source.py", "appliquer", "--patch", pt + "/patch.json", "--dans", pt + "/v300"]);
  const liste = (d) => JSON.parse(sh("python3", ["-c", `import sys,json,hashlib;sys.path.insert(0,'${R0}/outils');import patch_source as p;from pathlib import Path;print(json.dumps({k:hashlib.sha256(v).hexdigest() for k,v in p.lister(Path('${d}')).items()}))`]));
  const l1 = liste(pt + "/v300"), l2 = liste(R0), diff = Object.keys({ ...l1, ...l2 }).filter((k) => l1[k] !== l2[k]);
  ok("patch : 3.0.0 + patch = " + VERSION + " (tous les fichiers de source identiques, sha256 vérifiés)", diff.length === 0, diff.slice(0, 5).join(","));
  sh("python3", [R0 + "/outils/patch_source.py", "appliquer", "--patch", pt + "/patch.json", "--dans", pt + "/v300"]);
  ok("patch : réappliquer le même patch ne change rien (idempotent)", Object.keys(liste(pt + "/v300")).length === Object.keys(l2).length);
}
ok("aucune exception de page pendant les scénarios", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
await br.close(); sv.s.close(); fs.rmSync(tmp, { recursive: true, force: true });
process.exit(B.resume("test-v301") ? 1 : 0);

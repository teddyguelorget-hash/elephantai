// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v4 — tests SANS navigateur (Node 20+) : importateur (chaque format d'exemple fictif), base SQLite/FTS5, ajout sans doublon,
// zip, chiffrement JS ↔ Python, aide hors ligne, absence de code réseau dans le cœur, réglages par défaut. Aucun réseau.
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { createRequire } from "node:module"; import { execFileSync } from "node:child_process";
const require = createRequire(import.meta.url);
const R = path.resolve(new URL("../..", import.meta.url).pathname), W = R + "/web", EX = R + "/tests/data/exports-exemples";
const res = []; const ok = (n, c, d = "") => { res.push({ n, c: !!c }); console.log((c ? "OK  " : "KO  ") + n + (c ? "" : "  — " + String(d).slice(0, 300))); };
globalThis.hashwasm = require(W + "/argon2-wasm.js"); // 4.0.4 : Argon2id (web/argon2-wasm.js, chargé par index.html avant app.js)
const initSqlJs = require(W + "/sql-wasm.js"); const V = require(W + "/vierge.js"); const A = require(W + "/aide.js");
const SQL = await initSqlJs({ wasmBinary: fs.readFileSync(W + "/sql-wasm.wasm") });
const fichier = (nom) => ({ name: nom, arrayBuffer: async () => { const b = fs.readFileSync(EX + "/" + nom); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } });
const log = () => {};
// ---------------------------------------------------------------- 1. chaque format
const ATTENDU = [
  ["chatgpt-conversations.json", "chatgpt", "zorglubines"], ["claude-conversations.json", "claude", "bleuettes"], ["grok-prod-grok-backend.json", "grok", "kryptoniax"],
  ["grok-format-messages.json", "grok", "pimpants"], ["deepseek-conversations.json", "deepseek", "quadrimol"], ["gemini-takeout-MonActivite.json", "gemini", "fougerolles"],
  ["gemini-takeout-MonActivite.html", "gemini", "zirconie"], ["copilot-activite.csv", "copilot", "trimoteur"], ["copilot-activite-variante.csv", "copilot", "saperlipopette"],
  ["perplexity-conversations.json", "perplexity", "castors"], ["mistral-export.json", "mistral", "carres"], ["collage-conversation.txt", "autre", "pingouins"],
];
for (const [nom, ia, mot] of ATTENDU) {
  const convs = V.analyser(nom, fs.readFileSync(EX + "/" + nom, "utf8"));
  const msgs = convs.flatMap((c) => c.msgs);
  ok(`format ${nom} : reconnu (${convs.length} conv., ${msgs.length} msg)`, convs.length >= 1 && msgs.length >= 2, JSON.stringify(convs).slice(0, 200));
  ok(`format ${nom} : IA = ${ia}`, convs.every((c) => c.ia === ia), convs.map((c) => c.ia).join(","));
  ok(`format ${nom} : rôles moi / IA séparés`, msgs.some((m) => m.role === "user") && msgs.some((m) => m.role === "assistant"), msgs.map((m) => m.role).join(","));
  const d = V.baseNeuve(SQL); V.ajouter(d, convs, log);
  const hit = d.exec(`SELECT count(*) FROM msg_fts WHERE msg_fts MATCH '${mot}'`)[0].values[0][0];
  ok(`format ${nom} : recherche plein texte « ${mot} »`, hit >= 1); d.close();
}
const takeHtml = V.analyser("x.html", fs.readFileSync(EX + "/gemini-takeout-MonActivite.html", "utf8"));
ok("Takeout HTML : seulement les blocs Gemini (YouTube ignoré)", takeHtml.flatMap((c) => c.msgs).every((m) => !/Vidéo regardée/.test(m.texte)));
ok("Takeout HTML : date FR « 26 nov. 2026, 21:15:00 UTC+01:00 » → 2026-11-26T21:15:00", takeHtml.flatMap((c) => c.msgs).some((m) => m.ts === "2026-11-26T21:15:00"), JSON.stringify(takeHtml.flatMap((c) => c.msgs.map((m) => m.ts))));
ok("Takeout HTML : date EN « Nov 26, 2026, 10:20:00 PM CET » → 2026-11-26T22:20:00", takeHtml.flatMap((c) => c.msgs).some((m) => m.ts === "2026-11-26T22:20:00"));
ok("Takeout HTML : entités décodées (n'existe)", takeHtml.flatMap((c) => c.msgs).some((m) => m.texte.includes("n'existe")));
const takeJ = V.analyser("MonActivite.json", fs.readFileSync(EX + "/gemini-takeout-MonActivite.json", "utf8"));
ok("Takeout JSON : activité non Gemini ignorée", takeJ.flatMap((c) => c.msgs).every((m) => !/non Gemini/.test(m.texte)));
ok("Takeout JSON : préfixe « Prompted » retiré", takeJ[0].msgs[0].texte.startsWith("Explique"));
const ds = V.analyser("deepseek.json", fs.readFileSync(EX + "/deepseek-conversations.json", "utf8"));
ok("DeepSeek : raisonnement interne (THINK) ignoré", ds[0].msgs.every((m) => !/raisonnement interne/.test(m.texte)));
const cp = V.analyser("copilot.csv", fs.readFileSync(EX + "/copilot-activite.csv", "utf8"));
ok("CSV : guillemets doublés et virgules dans un champ", cp[0].msgs.some((m) => m.texte === 'Vérifie la chaîne, "exemple" fictif, avec virgule, ici.'));
ok("JSON invalide : aucune conversation, pas d'exception", V.analyser("casse.json", "{pas du json").length === 0);
ok("JSON sans conversation : aucune conversation", V.analyser("vide.json", '{"a":1,"b":[1,2]}').length === 0);
// ---------------------------------------------------------------- 2. copier-coller
const col = V.coller("Vous avez dit : Bonjour\nChatGPT a dit : Salut\nsur deux lignes\nVous : Merci", "", "");
ok("collage : 3 messages, IA devinée = chatgpt", col[0].msgs.length === 3 && col[0].ia === "chatgpt" && col[0].msgs[1].texte === "Salut\nsur deux lignes", JSON.stringify(col));
const brut = V.coller("Un texte sans repère.\nDeuxième ligne.", "claude", "Mon titre");
ok("collage sans repère : un seul bloc gardé tel quel, titre respecté", brut[0].msgs.length === 1 && brut[0].titre === "Mon titre" && brut[0].ia === "claude");
ok("collage vide : rien", V.coller("   ", "x", "").length === 0);
// ---------------------------------------------------------------- 3. tout ensemble, zip, ajout sans doublon
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "eai4-")); const zipP = tmp + "/takeout-exemple.zip";
execFileSync("python3", ["-c", `import zipfile,sys,os
z=zipfile.ZipFile(sys.argv[1],"w",zipfile.ZIP_DEFLATED)
z.write(sys.argv[2]+"/chatgpt-conversations.json","export/conversations.json")
z.write(sys.argv[2]+"/gemini-takeout-MonActivite.html","Takeout/Mon activité/Applications Gemini/MonActivité.html")
z.writestr("export/image.png", b"\\x89PNG")
z.close()`, zipP, EX]);
const fz = { name: "takeout-exemple.zip", arrayBuffer: async () => { const b = fs.readFileSync(zipP); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } };
const convZip = await V.lireFichiers([fz], log);
ok("zip (deflate) : ChatGPT + Takeout HTML lus, image ignorée", convZip.some((c) => c.ia === "chatgpt") && convZip.some((c) => c.ia === "gemini"), convZip.map((c) => c.ia).join(","));
const tous = ATTENDU.map(([n]) => fichier(n));
const d = await V.construire(SQL, tous, log, col);
const nb = () => d.exec("SELECT (SELECT count(*) FROM conversations),(SELECT count(*) FROM messages),(SELECT count(*) FROM ia)")[0].values[0];
const [c1, m1, i1] = nb();
ok(`base complète : ${c1} conversations, ${m1} messages, ${i1} IA`, c1 >= 13 && m1 >= 26 && i1 >= 9);
const r2 = V.ajouter(d, await V.lireFichiers(tous, log), log);
ok("ré-import du même lot : 0 conversation et 0 message ajoutés", r2.conversations === 0 && r2.messages === 0 && nb()[1] === m1, JSON.stringify(r2));
const plus = JSON.parse(fs.readFileSync(EX + "/chatgpt-conversations.json", "utf8"));
plus[0].mapping.c = { id: "c", message: { author: { role: "user" }, create_time: 1764623000, content: { parts: ["Et une suite ornithorynque ?"] } }, parent: "b", children: [] };
const r3 = V.ajouter(d, V.analyser("conversations.json", JSON.stringify(plus)), log);
ok("export plus récent : seul le nouveau message est ajouté à la conversation existante", r3.messages === 1 && r3.conversations === 0 && nb()[0] === c1, JSON.stringify(r3));
ok("le nouveau message est cherchable", d.exec("SELECT count(*) FROM msg_fts WHERE msg_fts MATCH 'ornithorynque'")[0].values[0][0] === 1);
ok("table ia : libellés lisibles (Le Chat (Mistral))", d.exec("SELECT label FROM ia WHERE id='mistral'")[0].values[0][0] === "Le Chat (Mistral)");
ok("info : version_schema 2.0 (lisible par l'appli)", d.exec("SELECT valeur FROM info WHERE cle='version_schema'")[0].values[0][0] === "2.0");
ok("termes (suggestions) remplis", d.exec("SELECT count(*) FROM termes")[0].values[0][0] > 20);
// ---------------------------------------------------------------- 4. chiffrement : JS (appli) ↔ Python (compilateur)
const app = fs.readFileSync(W + "/app.js", "utf8");
const bloc = app.slice(app.indexOf('const MAGIC = "ELEAIM2"'), app.indexOf("async function sha256hex"));
const crypt = new Function("normPhrase", bloc + "; return { chiffrer, dechiffrer, estCortex };")((p) => String(p || "").trim().normalize("NFC").replace(/[\u2019\u2018\u02bc]/g, "'"));
const PH = "phrase de test jetable 123";
const enc = await crypt.chiffrer(d.export(), PH);
ok("chiffrement : en-tête ELEAIM2 (format versionné)", crypt.estCortex(enc) && new TextDecoder().decode(new Uint8Array(enc, 0, 7)) === "ELEAIM2");
const back = new SQL.Database(new Uint8Array(await crypt.dechiffrer(enc, PH)));
ok("déchiffrement JS : même nombre de messages", back.exec("SELECT count(*) FROM messages")[0].values[0][0] === nb()[1]); back.close();
let refus = false; try { await crypt.dechiffrer(enc, "mauvaise phrase"); } catch (e) { refus = /Phrase incorrecte/.test(e.message); }
ok("mauvaise phrase refusée proprement", refus);
fs.writeFileSync(tmp + "/c.enc", Buffer.from(enc));
const py = execFileSync("python3", ["-c", `import sys; sys.path.insert(0, sys.argv[1]); import eai2, gzip, sqlite3, os
b = eai2.dechiffrer(open(sys.argv[2],"rb").read(), os.environ["P"]); b = gzip.decompress(b) if b[:2]==b"\\x1f\\x8b" else b
open(sys.argv[3],"wb").write(b); print(sqlite3.connect(sys.argv[3]).execute("select count(*) from messages").fetchone()[0])
open(sys.argv[4],"wb").write(eai2.chiffrer(gzip.compress(b), os.environ["P"]))`, R + "/core", tmp + "/c.enc", tmp + "/c.sqlite", tmp + "/py.enc"], { env: { ...process.env, P: PH } }).toString().trim();
ok("compatibilité : base chiffrée par l'appli, ouverte par Python", +py === nb()[1], py);
const pyEnc = fs.readFileSync(tmp + "/py.enc"); const db2 = new SQL.Database(new Uint8Array(await crypt.dechiffrer(pyEnc.buffer.slice(pyEnc.byteOffset, pyEnc.byteOffset + pyEnc.byteLength), PH)));
ok("compatibilité : base chiffrée par Python, ouverte par l'appli", db2.exec("SELECT count(*) FROM messages")[0].values[0][0] === nb()[1]); db2.close();
d.close(); fs.rmSync(tmp, { recursive: true, force: true });
// ---------------------------------------------------------------- 5. aide hors ligne
ok(`aide : banque de ${A.nbFiches()} fiches (≥ 90)`, A.nbFiches() >= 90);
const Q = [
  ["comment faire mon take out", /takeout|gemini/], ["comment je fais mon tekaout google", /takeout|gemini/], ["djemini export", /takeout|gemini/],
  ["exporter chat gpt", /chatgpt/], ["exporter mes conversations chat gépété", /chatgpt/], ["export claude", /claude/], ["grock export", /grok/],
  ["deep sick", /deepseek/], ["perplexité", /perplexity/], ["copilote historique", /copilot/], ["le chat mistral", /mistral/],
  ["j'ai oublié ma phrase", /^dem-phrase-oubli$/], ["mot de passe oublié", /^dem-phrase-oubli$/], ["installer sur android", /^inst-android$/],
  ["play protect bloque l'installation", /^inst-inconnue$/], ["l'appli est vide", /^dem-(vide|premier)$/], ["par où commencer", /^dem-premier$/],
  ["remplir la base vierge", /^rem-comment$/], ["mettre ma base sur une clé usb", /^sto-usb$/], ["utiliser google drive", /^sto-drive$/],
  ["faut-il créer un compte", /^cpt-inscription$/], ["se connecter avec google", /^cpt-externe$/], ["ça marche sans internet", /hors-ligne/],
  ["combien ça coûte", /^cpt-prix$/], ["est-ce que ça aspire les sites captcha", /^cond-scraping$/], ["mes données sont privées ?", /^sec-prive$/],
  ["fichier pas reconnu", /^rem-nonreconnu$/], ["importer deux fois doublon", /^rem-doublons$/], ["copier coller une conversation", /^rem-coller$/],
  ["brancher une ia externe", /^iae-utiliser$/], ["clé api payante", /^iae-api$/], ["licence apache", /^cond-licence$/], ["écran blanc plante", /^dep-ecran-blanc$/],
  ["phrase refusée", /^dep-phrase-refusee$/], ["changer de téléphone", /^sto-autre-appareil$/], ["c'est quoi éléphant taille", /^pro-quoi$/],
  ["instaler lapli sur mon portabel", /^inst-android$/],
  ["c'est quoi une cortex", /^dem-cortex$/], ["j'ai déjà une sauvegarde cortex", /^dem-cortex$/], ["je n'ai pas de fichier cortex", /^dem-cortex$/],
];
for (const [q, rx] of Q) { const r = A.chercher(q, 3); ok(`aide : « ${q} » → ${r[0] ? r[0].id : "rien"}`, r.length && r.slice(0, 2).some((x) => rx.test(x.id)) && r[0].score >= A.SEUIL, r.map((x) => x.id + ":" + x.score).join(" ")); }
const rien = A.chercher("xqzw blorp", 3);
ok("aide : question hors sujet → aucune réponse sûre", !rien.length || rien[0].score < A.SEUIL, JSON.stringify(rien));
ok("aide : rendu « pas de réponse sûre » sans erreur", /pas de réponse sûre/.test(A.rendreResultats("xqzw blorp")));
const t0 = Date.now(); for (let i = 0; i < 200; i++) A.chercher("comment exporter mon historique gemini takeout"); const dt = Date.now() - t0;
ok(`aide : rapide (200 recherches en ${dt} ms)`, dt < 3000);
// ---------------------------------------------------------------- 6. cœur sans réseau + réglages par défaut
for (const f of ["vierge.js", "aide.js", "aide-questions.js", "guide-import.js"]) {
  const t = fs.readFileSync(W + "/" + f, "utf8").replace(/\/\/.*$/gm, "");
  ok(`${f} : aucun appel réseau (fetch, XMLHttpRequest, WebSocket, sendBeacon, EventSource)`, !/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|importScripts/.test(t));
}
const cfg = require(W + "/config.js");
ok("config : conférence multi-IA coupée par défaut", cfg.fonctions.conference === false);
ok("réglages par défaut : aucune connexion, Google décoché", /const REG_DEF = \{ connexion: "sans", lien_manifeste: "", cortex: true, google: false, historique: false \}/.test(app)); // 4.0.3 : historique des recherches non persistant par défaut
ok("index.html : bouton Aide présent dans la barre du haut (avant toute base)", /id="btnAide"/.test(fs.readFileSync(W + "/index.html", "utf8")));
const html = fs.readFileSync(W + "/index.html", "utf8"); const scripts = [...html.matchAll(/<script src="([\w-]+)\.js"><\/script>/g)].map((m) => m[1]).filter((m) => m !== "sql-wasm" && m !== "argon2-wasm"); // bibliothèques tierces (sql.js, hash-wasm), hors liste des modules
ok("index.html et config.modules : même ordre de modules", JSON.stringify(scripts) === JSON.stringify(cfg.modules), scripts.join(","));
// ---------------------------------------------------------------- isolation v4 (aucun lien avec une ancienne version)
const CODE_APPLI = [...fs.readdirSync(W).filter((f) => f.endsWith(".js") && f !== "sql-wasm.js" && f !== "argon2-wasm.js").map((f) => "web/" + f), "web/index.html", "windows/src/elephantai_pc.py", "windows/src/lanceur.go", "mcp_pont.py", "lancer.sh",
  "android/source/android/app/build.gradle", "android/source/capacitor.config.json", "android/source/android/app/src/main/assets/capacitor.config.json", "android/source/android/app/src/main/res/values/strings.xml", "android/construire-apk.sh"];
const toutCode = CODE_APPLI.filter((f) => fs.existsSync(R + "/" + f) || !f.includes("/assets/")).map((f) => [f, fs.readFileSync(R + "/" + f, "utf8")]);
const ANCIENS = [/elephantai[-_.]?v[23]\b/i, /["'`]eai[23]-/, /ancien_v2/, /drive_v2/, /\/home\/box/, /elephantai-v2\/source/, /ELEPHANTAI_V[23]_PC/, /org\.elephantai\.v[23]\b/, /tedx/i, /"Index"/];
const trouves = toutCode.flatMap(([f, t]) => ANCIENS.filter((r) => r.test(t)).map((r) => f + " ~ " + r));
ok("isolation : aucun nom de stockage, dossier, identifiant ou code de migration d'une ancienne version (v2/v3) dans le code de l'appli", trouves.length === 0, trouves.join(" | "));
const stock = toutCode.flatMap(([, t]) => [...t.matchAll(/(?:localStorage|sessionStorage)\.(?:getItem|setItem|removeItem)\("([^"]+)"/g), ...t.matchAll(/indexedDB\.open\("([^"]+)"/g), ...t.matchAll(/const (?:CLE|NOM|K_OBS|K_PROP)\s*=\s*"([^"]+)"/g)].map((m) => m[1]));
ok("isolation : toutes les clés de stockage du navigateur/WebView sont propres à la v4 (eai4-…, elephantai-v4…)", stock.length > 5 && stock.every((k) => /^(eai4-|elephantai-v4)/.test(k)), stock.join(","));
ok("isolation : identifiant Android distinct org.elephantai.v4", /applicationId "org\.elephantai\.v4"/.test(fs.readFileSync(R + "/android/source/android/app/build.gradle", "utf8")));
const n = res.filter((x) => x.c).length; console.log(`\ntest-import-aide : ${n}/${res.length} réussis, ${res.length - n} échoué(s)`);
if (process.env.EAI_RAPPORT) fs.writeFileSync(process.env.EAI_RAPPORT, JSON.stringify({ fichier: "test-import-aide", passes: n, total: res.length }, null, 1));
process.exit(n === res.length ? 0 : 1);

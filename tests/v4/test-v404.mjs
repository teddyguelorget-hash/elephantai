// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI 4.0.4 — corrections SANS navigateur (Node 20+, python3 + cryptography ≥ 44) :
//   1) Argon2id (kdf 2) : vecteur de référence d'Argon2, écriture par défaut, bornes, en-tête authentifié, JS ↔ Python, PBKDF2 toujours lu ;
//   2) DeepSeek : branches alternatives gardées à part (comme ChatGPT) ;
//   3) Mode Zen : plus de ligne « aucun lien de manifeste » sur l'accueil (gardée dans Réglages) ;
//   4) édition SANS le module conférence (binaires officiels) : fichiers retirés, modules cohérents, serveur PC qui ferme les routes du module ;
//   5) cortex_delta.py : la base déchiffrée ne passe plus par le disque ; 6) cohérence des versions et des docs.
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { createRequire } from "node:module";
import { execFileSync, spawn } from "node:child_process"; import net from "node:net";
const require = createRequire(import.meta.url);
const R = path.resolve(new URL("../..", import.meta.url).pathname), W = R + "/web";
const res = []; const ok = (n, c, d = "") => { res.push({ n, c: !!c }); console.log((c ? "OK  " : "KO  ") + n + (c ? "" : "  — " + String(d).slice(0, 400))); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "eai404-"));
globalThis.hashwasm = require(W + "/argon2-wasm.js");
const app = fs.readFileSync(W + "/app.js", "utf8"), normPhrase = (p) => String(p || "").trim().normalize("NFC").replace(/[\u2019\u2018\u02bc]/g, "'");
const C = new Function("normPhrase", app.slice(app.indexOf('const MAGIC = "ELEAIM2"'), app.indexOf("async function sha256hex")) + "; return { chiffrer, dechiffrer, enteteDe, estCortex, ARGON2, A2_BORNES, effacer, effacerSensibles, argon2idEffacant, _sensibles };")(normPhrase);
const u8 = (b) => new Uint8Array(b), hex = (a) => Buffer.from(a).toString("hex"), ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const PH = "phrase de test jetable 404 — l’éléphant", DATA = new TextEncoder().encode("conversation fictive ".repeat(80));
try {
  // ---------------------------------------------------------------- 1. Argon2id
  const VEC = JSON.parse(fs.readFileSync(R + "/tests/data/vecteurs-format/vecteurs.json", "utf8")), ref = VEC.reference_argon2id;
  const h = await hashwasm.argon2id({ password: ref.mot_de_passe, salt: new TextEncoder().encode(ref.sel), iterations: ref.t, parallelism: ref.p, memorySize: ref.m_kio, hashLength: 32, outputType: "hex" });
  ok("Argon2id : la bibliothèque de l'appli (hash-wasm) retrouve le vecteur de référence d'Argon2 (phc-winner-argon2, test.c)", h === ref.hash_hex, h);
  for (const k of ["cortex_v2_argon2id", "correctif_v2_argon2id"]) ok(`vecteur ${k} : déchiffré par l'appli (JS)`, Buffer.from(await C.dechiffrer(ab(Buffer.from(VEC.valides[k].fichier_hex, "hex")), VEC.phrase)).toString("hex") === VEC.clair_hex);
  let msg = ""; try { await C.dechiffrer(ab(Buffer.from(VEC.a_refuser.argon2id_memoire_trop_basse.fichier_hex, "hex")), VEC.phrase); } catch (e) { msg = e.message; }
  ok("vecteur à refuser (Argon2id 8 Mio < 19) : refusé AVANT tout calcul (JS)", /hors limites/.test(msg), msg);
  const e1 = await C.chiffrer(DATA, PH), h1 = C.enteteDe(e1);
  ok("JS : l'appli ÉCRIT désormais en Argon2id (kdf 2 ; t=3, p=1, 64 Mio : RFC 9106 §4)", h1.kdf === 2 && h1.argon2.t === 3 && h1.argon2.p === 1 && h1.argon2.mMio === 64, JSON.stringify(h1.argon2));
  ok("JS : aller-retour Argon2id (phrase avec apostrophe courbe normalisée)", hex(u8(await C.dechiffrer(e1, PH.replace("’", "'")))) === hex(DATA));
  const e2 = await C.chiffrer(DATA, PH); ok("JS : sel et nonce neufs à chaque chiffrement Argon2id", hex(C.enteteDe(e2).sel) !== hex(h1.sel) && hex(C.enteteDe(e2).iv) !== hex(h1.iv));
  const refus = async (buf, rx) => { try { await C.dechiffrer(buf, PH); return "accepté"; } catch (e) { return rx.test(e.message) || e.message; } };
  const t1 = u8(e1).slice(); t1[8] = 4; ok("JS : paramètre Argon2id modifié (t=4) → refusé (en-tête authentifié par AAD)", (await refus(t1.buffer, /Phrase incorrecte/)) === true);
  const t2 = u8(e1).slice(); new DataView(t2.buffer).setUint16(10, 8, false); ok("JS : mémoire affaiblie (8 Mio) → refusée avant tout calcul", (await refus(t2.buffer, /hors limites/)) === true);
  const t3 = u8(e1).slice(); new DataView(t3.buffer).setUint16(10, 4096, false); ok("JS : mémoire démesurée (4 Gio) → refusée (pas de blocage de l'appareil)", (await refus(t3.buffer, /hors limites/)) === true);
  const t4 = u8(e1).slice(); t4[9] = 0; ok("JS : 0 voie (p=0) → refusé", (await refus(t4.buffer, /hors limites/)) === true);
  ok("JS : mauvaise phrase sur un fichier Argon2id → « Phrase incorrecte », rien de modifié", (await (async () => { try { await C.dechiffrer(e1, "autre"); return false; } catch (e) { return /Phrase incorrecte/.test(e.message); } })()));
  const p1 = await C.chiffrer(DATA, PH, 1); ok("JS : PBKDF2 (kdf 1) toujours écrivable sur demande et lisible (compatibilité 4.0.0 → 4.0.3)", C.enteteDe(p1).kdf === 1 && hex(u8(await C.dechiffrer(p1, PH))) === hex(DATA));
  ok("JS : bornes Argon2id identiques à core/eai2.py", JSON.stringify(C.A2_BORNES) === JSON.stringify({ t: [2, 10], p: [1, 4], mMio: [19, 256] }) && /A2_BORNES = \{"t": \(2, 10\), "p": \(1, 4\), "m_mio": \(19, 256\)\}/.test(fs.readFileSync(R + "/core/eai2.py", "utf8")));
  fs.writeFileSync(tmp + "/js-a2.enc", u8(e1)); fs.writeFileSync(tmp + "/clair.bin", DATA);
  const py = JSON.parse(execFileSync("python3", ["-c", `import sys, json, os; sys.path.insert(0, sys.argv[1]); import eai2
P, T = os.environ["P"], sys.argv[2]; clair = open(T + "/clair.bin", "rb").read(); r = {}
r["lit_js"] = eai2.dechiffrer(open(T + "/js-a2.enc", "rb").read(), P) == clair
a = eai2.chiffrer(clair, P, "M", eai2.KDF_ARGON2ID); e = eai2.lire_entete(a)
r["entete"] = e["kdf"] == 2 and e["argon2"] == {"t": 3, "p": 1, "m_mio": 64}
r["defaut_pbkdf2"] = eai2.lire_entete(eai2.chiffrer(clair, P))["kdf"] == 1
t = bytearray(a); t[10:12] = (8).to_bytes(2, "big")
try: eai2.dechiffrer(bytes(t), P); r["faible"] = False
except ValueError as x: r["faible"] = "hors limites" in str(x)
open(T + "/py-a2.enc", "wb").write(a); print(json.dumps(r))`, R + "/core", tmp], { env: { ...process.env, P: PH } }).toString());
  ok("Python : lit un fichier Argon2id écrit par l'appli (JS → Python)", py.lit_js);
  ok("Python : écrit Argon2id sur demande (kdf 2, mêmes paramètres) ; par défaut PBKDF2 (fichiers du compilateur lisibles par toute 4.0.x)", py.entete && py.defaut_pbkdf2);
  ok("Python : en-tête Argon2id affaibli → refusé", py.faible);
  const pb = fs.readFileSync(tmp + "/py-a2.enc"); ok("JS : lit un fichier Argon2id écrit par Python (Python → JS)", hex(u8(await C.dechiffrer(ab(pb), PH))) === hex(DATA));
  ok("index.html : argon2-wasm.js chargé avant app.js (et après sql-wasm.js)", (() => { const t = fs.readFileSync(W + "/index.html", "utf8"); const a = t.indexOf('src="argon2-wasm.js"'); return a > t.indexOf('src="sql-wasm.js"') && a < t.indexOf('src="app.js"'); })());
  ok("argon2-wasm.js : licence MIT conservée dans le fichier et citée dans THIRD-PARTY-NOTICES.md", /@license MIT/.test(fs.readFileSync(W + "/argon2-wasm.js", "utf8")) && /hash-wasm/.test(fs.readFileSync(R + "/THIRD-PARTY-NOTICES.md", "utf8")));
  ok("argon2-wasm.js : aucun appel réseau (WebAssembly embarqué, pas de fetch)", !/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts/.test(fs.readFileSync(W + "/argon2-wasm.js", "utf8")));
  // ---------------------------------------------------------------- 2. DeepSeek : branches alternatives
  const V = require(W + "/vierge.js");
  const n = (id, parent, children, type, content, t) => ({ id, parent, children, message: type ? { inserted_at: t, fragments: [{ type, content }] } : null });
  const ds = [{ id: "ds-1", title: "Recette", current_node: "a2", mapping: {
    root: n("root", null, ["q1"]), q1: n("q1", "root", ["a1", "a2"], "REQUEST", "Une recette de crêpes ?", "2026-01-02T10:00:00"),
    a1: n("a1", "q1", [], "RESPONSE", "Version abandonnée : 250 g de farine", "2026-01-02T10:00:05"),
    a2: n("a2", "q1", [], "RESPONSE", "Version gardée : 300 g de farine", "2026-01-02T10:01:00") } }];
  const r = V.analyser("deepseek-conversations.json", JSON.stringify(ds));
  const p = r.find((c) => c.conv_id === "ds-1"), b = r.find((c) => c.conv_id === "ds-1#branches");
  ok("DeepSeek : le fil principal = fil affiché (question + réponse gardée), sans la réponse abandonnée", p && p.msgs.length === 2 && /gardée/.test(p.msgs[1].texte) && !p.msgs.some((m) => /abandonnée/.test(m.texte)), JSON.stringify(p && p.msgs));
  ok("DeepSeek : la réponse régénérée n'est PAS perdue : « ↳ branches alternatives » liée, comptée", b && b.estBranches && b.msgs.length === 1 && /abandonnée/.test(b.msgs[0].texte) && p.branchesAlternatives === 1 && /branches alternatives/.test(b.titre), JSON.stringify(b));
  const sansCur = V.analyser("deepseek.json", JSON.stringify([{ ...ds[0], current_node: undefined }]));
  ok("DeepSeek sans current_node : tous les nœuds, comme avant (aucune branche inventée)", sansCur.length === 1 && sansCur[0].msgs.length === 3);
  ok("DeepSeek : l'exemple fictif du dépôt s'importe toujours", V.analyser("deepseek.json", fs.readFileSync(R + "/tests/data/exports-exemples/deepseek-conversations.json", "utf8")).length >= 1);
  // ---------------------------------------------------------------- 3. Mode Zen : ligne du manifeste
  const fMaj = app.slice(app.indexOf("async function verifierMajAndroid"), app.indexOf("async function garderCortex"));
  ok("Mode Zen : sans lien de manifeste, l'accueil n'affiche plus « aucun lien de manifeste réglé » (chaîne vide)", /if \(r\.connexion !== "avec" \|\| !r\.lien_manifeste\) return "";/.test(fMaj) && !/aucun lien de manifeste/.test(fMaj));
  ok("Réglages (Android) : l'état « aucun lien de manifeste réglé (import manuel) » reste affiché là", /etatMajAndroid\(r\)/.test(app) && /aucun lien de manifeste réglé \(import manuel\)/.test(app));
  // ---------------------------------------------------------------- 4. édition sans conférence
  const copie = tmp + "/paquet/web"; fs.mkdirSync(tmp + "/paquet/lib", { recursive: true }); fs.cpSync(W, copie, { recursive: true });
  fs.copyFileSync(R + "/windows/src/elephantai_pc.py", tmp + "/paquet/lib/elephantai_pc.py");
  const sortie = execFileSync("python3", [R + "/outils/edition_sans_conference.py", copie], { encoding: "utf8" });
  const MOD = ["sites", "pont", "journal", "uia-adapter", "comptes", "trompe", "conference"];
  ok("sans conférence : les 8 fichiers du module retirés de la copie (dont conference.js/.css, sites.js)", MOD.every((m) => !fs.existsSync(`${copie}/${m}.js`)) && !fs.existsSync(copie + "/conference.css") && /8 fichier/.test(sortie), sortie);
  const html2 = fs.readFileSync(copie + "/index.html", "utf8"), cfg2 = require(copie + "/config.js");
  const sc2 = [...html2.matchAll(/<script src="([\w-]+)\.js"><\/script>/g)].map((m) => m[1]).filter((m) => m !== "sql-wasm" && m !== "argon2-wasm");
  ok("sans conférence : index.html et config.modules restent identiques et cohérents (sans-conference à la place de conference)", JSON.stringify(sc2) === JSON.stringify(cfg2.modules) && cfg2.modules.includes("sans-conference") && !cfg2.modules.some((m) => MOD.includes(m)), sc2.join(","));
  ok("sans conférence : config.conferenceIncluse = false ; plus de conference.css ; chaque script référencé existe", cfg2.conferenceIncluse === false && !/conference\.css/.test(html2) && sc2.every((m) => fs.existsSync(`${copie}/${m}.js`)));
  ok("sans conférence : sans-conference.js est du JavaScript valide (Pont, Comptes, Conference de remplacement)", (() => { try { execFileSync("node", ["--check", copie + "/sans-conference.js"]); return /const Conference = \{ absente: true/.test(fs.readFileSync(copie + "/sans-conference.js", "utf8")); } catch (e) { return false; } })());
  ok("sans conférence : web/ du dépôt n'est jamais modifié (l'outil refuse)", (() => { try { execFileSync("python3", [R + "/outils/edition_sans_conference.py", W], { stdio: "pipe" }); return false; } catch (e) { return /refus/.test(String(e.stderr)) && fs.existsSync(W + "/conference.js"); } })());
  ok("builds : windows/build.sh et android/construire-apk.sh appliquent l'édition sans conférence par défaut (EAI_AVEC_CONFERENCE=1 pour la garder)", ["windows/build.sh", "android/construire-apk.sh"].every((f) => /EAI_AVEC_CONFERENCE:-0\}" = 1 \] \|\| python3 .*edition_sans_conference\.py/.test(fs.readFileSync(R + "/" + f, "utf8"))));
  ok("appli : conferenceActive() vaut toujours false quand le module est absent ; Réglages le dit", /if \(EAI_CONFIG\.conferenceIncluse === false\) return false;/.test(app) && /id="rConfAbsente"/.test(fs.readFileSync(W + "/index.html", "utf8")));
  // serveur PC servi depuis la copie : routes du module fermées (404), le reste marche
  const port = await new Promise((ok_) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p_ = s.address().port; s.close(() => ok_(p_)); }); });
  const srv = spawn("python3", [tmp + "/paquet/lib/elephantai_pc.py", "--sans-navigateur", "--port", String(port)], { env: { ...process.env, ELEPHANTAI_V4_PC: tmp + "/donnees", HOME: tmp, PYTHONDONTWRITEBYTECODE: "1" }, stdio: "ignore" });
  const U = `http://127.0.0.1:${port}`; for (let i = 0; i < 60; i++) { try { if ((await fetch(U + "/api/etat")).ok) break; } catch (e) {} await wait(150); }
  try {
    const j = await fetch(U + "/api/journal", { method: "POST", headers: { "Content-Type": "application/json", Origin: U }, body: JSON.stringify({ conv_id: "c1", ligne: { type: "message" } }) });
    const rl = await fetch(U + "/api/relais/reponse?id=d1");
    ok("serveur PC sans conférence : /api/journal et /api/relais/* répondent 404 (rien n'est écrit)", j.status === 404 && rl.status === 404 && !fs.existsSync(tmp + "/donnees/journal-conference"), `${j.status} ${rl.status}`);
    const idx = await (await fetch(U + "/")).text(); ok("serveur PC sans conférence : l'appli est servie, avec sans-conference.js et sans conference.js", /sans-conference\.js/.test(idx) && !/src="conference\.js"/.test(idx) && (await fetch(U + "/conference.js")).status === 404);
    const e = await (await fetch(U + "/api/etat")).json(); ok("serveur PC sans conférence : /api/etat répond (version 4.0.4)", e.plateforme === "pc" && e.version_appli === fs.readFileSync(R + "/VERSION", "utf8").split("\n")[0], JSON.stringify(e).slice(0, 200));
    const evil = await fetch(U + "/api/importer", { method: "POST", headers: { Origin: "https://evil.example" }, body: "x" });
    ok("serveur PC sans conférence : anti-CSRF inchangé (Origin d'un autre site → 403)", evil.status === 403);
  } finally { srv.kill(); }
  // ---------------------------------------------------------------- 5. cortex_delta.py : rien sur le disque
  const cd = execFileSync("python3", ["-c", `import sys, os, gzip, sqlite3, tempfile, json; sys.path.insert(0, sys.argv[1] + "/core"); sys.path.insert(0, sys.argv[1] + "/outils")
import eai2, cortex_delta
c = sqlite3.connect(":memory:"); c.executescript("CREATE TABLE info(cle TEXT, valeur TEXT); CREATE TABLE conversations(id INTEGER PRIMARY KEY, ia TEXT, conv_id TEXT); CREATE TABLE messages(id INTEGER PRIMARY KEY, conv INTEGER, ordre INTEGER); INSERT INTO info VALUES('fabrique_le','2026-12-03T10:00:00'); INSERT INTO conversations VALUES(1,'claude','c1'); INSERT INTO messages VALUES(1,1,0),(2,1,1);")
brut = c.serialize(); p = sys.argv[2] + "/A.enc"; open(p, "wb").write(eai2.chiffrer(gzip.compress(brut), "x"))
def interdit(*a, **k): raise RuntimeError("fichier temporaire interdit")
tempfile.NamedTemporaryFile = interdit
from pathlib import Path
d, fab = cortex_delta.lire_cortex(Path(p), "x"); print(json.dumps({"d": {f"{k[0]}/{k[1]}": v for k, v in d.items()}, "fab": fab}))`, R, tmp], { encoding: "utf8" });
  const cdj = JSON.parse(cd);
  ok("cortex_delta.py : la Cortex déchiffrée est lue EN MÉMOIRE (sqlite3 deserialize), sans aucun fichier temporaire", cdj.d["claude/c1"] === 1 && cdj.fab === "2026-12-03T10:00:00", cd);
  ok("textes : le bouton de Réglages porte le nom cité par la confirmation (« Revenir à la base précédente »)", /id="rRevenir"[^>]*>Revenir à la base précédente</.test(fs.readFileSync(W + "/index.html", "utf8")) && /« Revenir à la base précédente »/.test(app));
  ok("liens externes : ouverts avec noopener ET noreferrer (revue Claude)", /window\.open\(u, "_blank", "noopener,noreferrer"\)/.test(app));
  // ---------------------------------------------------------------- 5b. outils/comparer_apk.py (vérifier qu'un APK publié = le source)
  const ca = JSON.parse(execFileSync("python3", ["-c", `import sys, zipfile, subprocess, json
d = sys.argv[2]
def z(nom, entrees):
    with zipfile.ZipFile(d + "/" + nom, "w", zipfile.ZIP_DEFLATED) as f:
        for n, v in entrees.items(): f.writestr(n, v)
base = {"classes.dex": b"dex", "assets/public/app.js": b"js", "META-INF/androidx.core.version": b"1"}
z("publie.apk", {**base, "META-INF/CLE.SF": b"sig", "META-INF/CLE.RSA": b"rsa", "META-INF/MANIFEST.MF": b"mf"})
z("refait.apk", base); z("trafique.apk", {**base, "assets/public/app.js": b"js!"})
r = lambda b: subprocess.run([sys.executable, sys.argv[1] + "/outils/comparer_apk.py", d + "/publie.apk", d + "/" + b], capture_output=True, text=True).returncode
print(json.dumps({"meme": r("refait.apk"), "trafique": r("trafique.apk")}))`, R, tmp], { encoding: "utf8" }));
  ok("comparer_apk.py : APK publié (avec signature v1) = APK reconstruit non signé → même contenu (code 0)", ca.meme === 0, JSON.stringify(ca));
  ok("comparer_apk.py : un seul fichier modifié dans l'APK → différence détectée (code 1)", ca.trafique === 1, JSON.stringify(ca));
  ok("construire-apk.sh : EAI_APK_NON_SIGNE=1 produit le release non signé à comparer (documenté)", /EAI_APK_NON_SIGNE:-0\}" = 1 \]/.test(fs.readFileSync(R + "/android/construire-apk.sh", "utf8")) && /EAI_APK_NON_SIGNE=1/.test(fs.readFileSync(R + "/docs/CONSTRUIRE-ET-VERIFIER.md", "utf8")));
  ok("Aide : plus de « clé de test » pour l'APK (il est signé release par l'auteur) ; README : Python requis seulement depuis le code source (revue Perplexity)", !/clé de test/.test(fs.readFileSync(W + "/aide-questions.js", "utf8")) && /Python 3\.10\+ requis pour lancer depuis le code source/.test(fs.readFileSync(R + "/README.md", "utf8")));
  // ---------------------------------------------------------------- 7. plafond Argon2id 256 Mio et effacement des données sensibles (revue ChatGPT)
  const t5 = u8(e1).slice(); new DataView(t5.buffer).setUint16(10, 512, false); ok("JS : mémoire 512 Mio (> plafond 256 Mio) → refusée AVANT tout calcul", (await refus(t5.buffer, /hors limites/)) === true);
  ok("JS : plafond Argon2id = 256 Mio, et l'écriture (64 Mio) reste sous le plafond", C.A2_BORNES.mMio[1] === 256 && C.ARGON2.mMio <= C.A2_BORNES.mMio[1]);
  ok("JS : une base écrite avec les paramètres de 4.0.4 (64 Mio) et les vecteurs existants restent lisibles après le plafond", hex(u8(await C.dechiffrer(e1, PH))) === hex(DATA));
  const z = new Uint8Array([1, 2, 3, 4]); C.effacer(z); ok("effacer() met un Uint8Array à zéro (fill(0))", z.every((x) => x === 0));
  const zb = new Uint8Array([9, 9, 9]).buffer; C.effacer(zb); ok("effacer() met un ArrayBuffer à zéro", new Uint8Array(zb).every((x) => x === 0));
  const instOrig = WebAssembly.instantiate, vus = [];
  WebAssembly.instantiate = function (...a) { return Promise.resolve(instOrig.apply(this, a)).then((x) => { const i = x && x.exports ? x : x && x.instance; if (i && i.exports.memory) vus.push(i); return x; }); };
  const PR = { password: "x", salt: new Uint8Array(16).fill(7), iterations: 2, parallelism: 1, memorySize: 1024, hashLength: 32, outputType: "binary" };
  let kk; try { kk = await C.argon2idEffacant(hashwasm, { ...PR }); } finally { WebAssembly.instantiate = instOrig; }
  ok("argon2idEffacant : même résultat que l'appel direct (copie), WebAssembly.instantiate restauré", kk.length === 32 && hex(kk) === hex(await hashwasm.argon2id({ ...PR })) && WebAssembly.instantiate === instOrig);
  ok("argon2idEffacant : la mémoire WebAssembly d'Argon2id (≥ 1 Mio) est entièrement à zéro après le calcul", vus.length >= 1 && vus.some((i) => i.exports.memory.buffer.byteLength >= 1048576) && vus.every((i) => new Uint8Array(i.exports.memory.buffer).every((x) => x === 0)), String(vus.length));
  C._sensibles.push(new Uint8Array([5, 5])); const gard = C._sensibles[C._sensibles.length - 1]; C.effacerSensibles(); ok("effacerSensibles() (appelé au verrouillage) vide la liste et met tout à zéro", C._sensibles.length === 0 && gard.every((x) => x === 0));
  const appSrc = fs.readFileSync(W + "/app.js", "utf8"), deltaSrc = fs.readFileSync(W + "/delta.js", "utf8");
  ok("verrouiller() appelle effacerSensibles() ; les copies en clair (base déchiffrée, export) sont effacées après usage (app.js, delta.js)", /function verrouiller\(\) \{[^}]*effacerSensibles\(\)/.test(appSrc) && (appSrc.match(/effacer\(clair\)/g) || []).length >= 2 && /effacer\(exporte\)/.test(appSrc) && /effacer\(exporte\)/.test(deltaSrc) && /effacer\(clair\)/.test(deltaSrc));
  ok("la bibliothèque hash-wasm n'est pas modifiée (4.13.0, intégrité conservée)", fs.readFileSync(W + "/argon2-wasm.js", "utf8").includes("@license MIT") && !/effacer/.test(fs.readFileSync(W + "/argon2-wasm.js", "utf8")));
  // ---------------------------------------------------------------- 6. version et docs
  const [VN, VC] = fs.readFileSync(R + "/VERSION", "utf8").split("\n");
  ok("version : VERSION = 4.0.4 / versionCode 43, propagée (config.js, build.gradle)", VN === "4.0.4" && VC === "43" && require(W + "/config.js").version === VN && /versionCode 43\b/.test(fs.readFileSync(R + "/android/source/android/app/build.gradle", "utf8")));
  ok("docs : FORMAT-CORTEX décrit kdf 2 = Argon2id et ses bornes", /kdf.*2.*Argon2id/s.test(fs.readFileSync(R + "/docs/FORMAT-CORTEX.md", "utf8")) && /19.*256/.test(fs.readFileSync(R + "/docs/FORMAT-CORTEX.md", "utf8")));
  ok("docs : CHANGELOG a une entrée 4.0.4", /##.*4\.0\.4/.test(fs.readFileSync(R + "/CHANGELOG.md", "utf8")));
  ok("requirements.txt : cryptography ≥ 44 (Argon2id côté Python)", /^cryptography==(4[4-9]|[5-9]\d)\./m.test(fs.readFileSync(R + "/requirements.txt", "utf8")));
} catch (x) { ok("exécution sans exception", false, x.stack); }
const nOk = res.filter((x) => x.c).length; console.log(`\ntest-v404 : ${nOk}/${res.length} réussis, ${res.length - nOk} échoué(s)`);
if (process.env.EAI_RAPPORT) fs.writeFileSync(process.env.EAI_RAPPORT, JSON.stringify({ fichier: "test-v404", passes: nOk, total: res.length }, null, 1));
process.exit(nOk === res.length ? 0 : 1);

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v4 — tests de sécurité SANS navigateur (Node 20+, python3 + cryptography) :
//   1) chiffrement : sel et nonce neufs à chaque chiffrement, en-tête versionné (ELEAIM2 : kdf + itérations, authentifié),
//      lecture des anciens fichiers ELEAIM1/ELEAID1, refus d'un en-tête modifié ou affaibli, JS ↔ Python ;
//   2) aucune phrase ni clé dans les journaux (console.*, print, logging) ;
//   3) « zéro réseau » vérifiable : inventaire EXACT des appels réseau du code (fetch, XMLHttpRequest, WebSocket, EventSource,
//      sendBeacon, urllib, http.client, requests, socket), chacun justifié ; CSP connect-src bornée ; permissions Android.
// Toute nouvelle connexion réseau fait échouer ce test tant qu'elle n'est pas ajoutée (et justifiée) dans AUTORISES ci-dessous.
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { execFileSync } from "node:child_process"; import { createRequire } from "node:module";
const R = path.resolve(new URL("../..", import.meta.url).pathname), W = R + "/web";
const res = []; const ok = (n, c, d = "") => { res.push({ n, c: !!c }); console.log((c ? "OK  " : "KO  ") + n + (c ? "" : "  — " + String(d).slice(0, 400))); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "eai4-secu-"));
globalThis.hashwasm = createRequire(import.meta.url)(W + "/argon2-wasm.js"); // 4.0.4 : Argon2id
// ---------------------------------------------------------------- 1. chiffrement (JS de l'appli)
const app = fs.readFileSync(W + "/app.js", "utf8");
const bloc = app.slice(app.indexOf('const MAGIC = "ELEAIM2"'), app.indexOf("async function sha256hex"));
const C = new Function("normPhrase", bloc + "; return { chiffrer, dechiffrer, estCortex, enteteDe };")((p) => String(p || "").trim().normalize("NFC").replace(/[\u2019\u2018\u02bc]/g, "'"));
const PH = "phrase de test jetable 456", DATA = new TextEncoder().encode("contenu fictif ".repeat(50));
const u8 = (b) => new Uint8Array(b), hex = (a) => Buffer.from(a).toString("hex");
// 4.0.4 : l'appli écrit en Argon2id (kdf 2, testé dans tests/v4/test-v404.mjs) ; ici, le format PBKDF2 (kdf 1), toujours lu et encore écrivable
const e1 = await C.chiffrer(DATA, PH, 1), e2 = await C.chiffrer(DATA, PH, 1), h1 = C.enteteDe(e1), h2 = C.enteteDe(e2);
ok("JS : en-tête versionné ELEAIM2, kdf 1 (PBKDF2-SHA256), 600 000 itérations (chiffrer(…, 1))", h1 && h1.version === 2 && h1.type === "M" && h1.kdf === 1 && h1.iterations === 600000, JSON.stringify(h1 && { v: h1.version, k: h1.kdf, i: h1.iterations }));
ok("JS : sel aléatoire différent à chaque chiffrement (même phrase, mêmes données)", hex(h1.sel) !== hex(h2.sel));
ok("JS : nonce (IV) aléatoire différent à chaque chiffrement", hex(h1.iv) !== hex(h2.iv));
ok("JS : chiffrés différents pour des données identiques", hex(u8(e1).slice(40)) !== hex(u8(e2).slice(40)));
const ivs = new Set(); for (let i = 0; i < 20; i++) ivs.add(hex(C.enteteDe(await C.chiffrer(DATA, PH, 1)).iv));
ok("JS : 20 chiffrements → 20 nonces distincts", ivs.size === 20);
ok("JS : aller-retour", hex(u8(await C.dechiffrer(e1, PH))) === hex(DATA));
const refuse = async (buf, rx) => { try { await C.dechiffrer(buf, PH); return false; } catch (e) { return rx.test(e.message) || e.message; } };
const t1 = u8(e1).slice(); new DataView(t1.buffer).setUint32(8, 600001, false);
ok("JS : en-tête modifié (itérations) → refusé (en-tête authentifié par AAD)", (await refuse(t1.buffer, /Phrase incorrecte/)) === true);
const t2 = u8(e1).slice(); new DataView(t2.buffer).setUint32(8, 1000, false);
ok("JS : en-tête affaibli (1 000 itérations) → refusé avant tout calcul", (await refuse(t2.buffer, /hors limites/)) === true);
const t3 = u8(e1).slice(); t3[7] = 9;
ok("JS : algorithme de clé inconnu → message « mets à jour »", (await refuse(t3.buffer, /mets elephantAI à jour/)) === true);
const t4 = u8(e1).slice(); t4[6] = "9".charCodeAt(0);
ok("JS : version de format inconnue → refusée proprement", (await refuse(t4.buffer, /version plus récente/)) === true);
const t5 = u8(e1).slice(); t5[t5.length - 1] ^= 1;
ok("JS : chiffré abîmé → refusé (tag GCM)", (await refuse(t5.buffer, /Phrase incorrecte/)) === true);
// ancien format v1 (fichiers déjà existants) : fabriqué ici exactement comme le faisait la 4.0.0 initiale
async function chiffrerV1(octets, phrase, magic = "ELEAIM1") {
  const sel = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const b = await crypto.subtle.importKey("raw", new TextEncoder().encode(phrase), "PBKDF2", false, ["deriveKey"]);
  const k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: sel, iterations: 600000, hash: "SHA-256" }, b, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const ct = u8(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, octets)); const out = new Uint8Array(35 + ct.length);
  out.set(new TextEncoder().encode(magic), 0); out.set(sel, 7); out.set(iv, 23); out.set(ct, 35); return out.buffer;
}
const v1 = await chiffrerV1(DATA, PH);
ok("JS : ancien fichier ELEAIM1 toujours lisible (compatibilité des bases existantes)", C.estCortex(v1) && hex(u8(await C.dechiffrer(v1, PH))) === hex(DATA));
const d1 = await chiffrerV1(DATA, PH, "ELEAID1");
ok("JS : ancien correctif ELEAID1 reconnu comme correctif (pas comme Cortex) et lisible", !C.estCortex(d1) && C.enteteDe(d1).type === "D" && hex(u8(await C.dechiffrer(d1, PH))) === hex(DATA));
fs.writeFileSync(tmp + "/js-v2.enc", u8(e1)); fs.writeFileSync(tmp + "/js-v1.enc", u8(v1)); fs.writeFileSync(tmp + "/clair.bin", DATA);
// ---------------------------------------------------------------- 1 bis. chiffrement (Python : core/eai2.py)
const py = JSON.parse(execFileSync("python3", ["-c", `import sys, json, os; sys.path.insert(0, sys.argv[1]); import eai2
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
P, T = os.environ["P"], sys.argv[2]; clair = open(T + "/clair.bin", "rb").read(); r = {}
a, b = eai2.chiffrer(clair, P), eai2.chiffrer(clair, P); ea, eb = eai2.lire_entete(a), eai2.lire_entete(b)
r["entete"] = a[:7] == b"ELEAIM2" and ea["kdf"] == 1 and ea["iterations"] == 600000
r["sel"] = ea["sel"] != eb["sel"]; r["nonce"] = ea["nonce"] != eb["nonce"]
r["js_v2"] = eai2.dechiffrer(open(T + "/js-v2.enc", "rb").read(), P) == clair
r["js_v1"] = eai2.dechiffrer(open(T + "/js-v1.enc", "rb").read(), P) == clair
def refus(blob, mot):
    try: eai2.dechiffrer(blob, P); return False
    except ValueError as e: return mot in str(e)
t = bytearray(a); t[8:12] = (600001).to_bytes(4, "big"); r["aad"] = refus(bytes(t), "phrase incorrecte")
t = bytearray(a); t[8:12] = (1000).to_bytes(4, "big"); r["faible"] = refus(bytes(t), "hors limites")
t = bytearray(a); t[6:7] = b"9"; r["inconnu"] = refus(bytes(t), "plus récent")
d = eai2.chiffrer(clair, P, "D"); r["delta"] = d[:7] == b"ELEAID2" and eai2.dechiffrer(d, P, "D") == clair
try: eai2.dechiffrer(d, P, "M"); r["type"] = False
except ValueError: r["type"] = True
open(T + "/py-v2.enc", "wb").write(a)
print(json.dumps(r))`, R + "/core", tmp], { env: { ...process.env, P: PH } }).toString());
ok("Python : en-tête ELEAIM2, kdf 1, 600 000 itérations", py.entete);
ok("Python : sel neuf à chaque chiffrement", py.sel); ok("Python : nonce neuf à chaque chiffrement", py.nonce);
ok("Python : lit le format v2 écrit par l'appli", py.js_v2); ok("Python : lit l'ancien format v1", py.js_v1);
ok("Python : en-tête modifié → refusé (AAD)", py.aad); ok("Python : en-tête affaibli → refusé", py.faible); ok("Python : version inconnue → refusée", py.inconnu);
ok("Python : correctif ELEAID2, et un correctif n'est pas accepté comme Cortex", py.delta && py.type);
const pyb = fs.readFileSync(tmp + "/py-v2.enc");
ok("JS : lit le format v2 écrit par Python", hex(u8(await C.dechiffrer(pyb.buffer.slice(pyb.byteOffset, pyb.byteOffset + pyb.byteLength), PH))) === hex(DATA));
// ---------------------------------------------------------------- 2. aucune phrase / clé dans les journaux
const lister = (dir, ext) => fs.readdirSync(R + "/" + dir, { recursive: true }).filter((f) => ext.some((e) => f.endsWith(e))).map((f) => dir + "/" + f);
const JS = [...lister("web", [".js"]).filter((f) => !f.endsWith("sql-wasm.js") && !f.endsWith("argon2-wasm.js")), ...lister("extension/src", [".js"])];
const PY = [...fs.readdirSync(R).filter((f) => f.endsWith(".py")), ...lister("core", [".py"]), ...lister("outils", [".py"]), ...lister("windows/src", [".py"]), ...lister("uia", [".py"])];
const lire = (f) => fs.readFileSync(R + "/" + f, "utf8");
const fuitesLog = [];
for (const f of JS) for (const m of lire(f).matchAll(/console\.\w+\(([^;\n]*)/g)) if (/phrase|cle\b|cl[ée]|jeton|token|motdepasse|password/i.test(m[1])) fuitesLog.push(f + ": " + m[0].slice(0, 80));
for (const f of PY) for (const m of lire(f).matchAll(/(?:print|logging\.\w+|log\.\w+|sys\.stderr\.write)\(([^\n]*)/g)) if (/\{[^}]*(phrase|_cle|cle\b|jeton|token|password)[^}]*\}|,\s*(phrase|cle|jeton)\s*[,)]/.test(m[1])) fuitesLog.push(f + ": " + m[0].slice(0, 80));
ok("journaux : aucune phrase, clé ou jeton passé à console.* / print / logging", fuitesLog.length === 0, fuitesLog.join(" | "));
ok("serveur PC : journal HTTP désactivé (pas d'URL ni de corps de requête dans la console)", /def log_message\(self, fmt, \*args\):\s*\n\s*pass/.test(lire("windows/src/elephantai_pc.py")));
ok("phrase jamais rangée dans localStorage / sessionStorage / IndexedDB", !JS.some((f) => /(localStorage|sessionStorage)\.setItem\([^)]*phrase|idbPut\([^)]*phrase/i.test(lire(f))));
// ---------------------------------------------------------------- 3. « zéro réseau » vérifiable : inventaire exact
const MOTIFS = { fetch: /\bfetch\s*\(/g, XMLHttpRequest: /\bXMLHttpRequest\b/g, WebSocket: /\bWebSocket\b/g, EventSource: /\bEventSource\b/g, sendBeacon: /\bsendBeacon\b/g,
  urllib: /\burllib\.request\b|\burlopen\s*\(/g, "http.client": /\bhttp\.client\b/g, requests: /^\s*import requests|^\s*from requests\b/gm, socket: /\bsocket\.(?:socket|create_connection)\s*\(/g };
// fichier|motif → [nombre exact, justification]. Toutes les adresses sont soit l'appli elle-même ('self' / 127.0.0.1), soit bornées par la CSP.
const AUTORISES = {
  "web/app.js|fetch": [10, "API du serveur local PC (/api/etat, /api/cortex, /api/maj, /api/arret, /api/revenir), edition.json, fichier choisi (Capacitor.convertFileSrc), téléchargement d'une Cortex depuis un lien Drive collé par l'utilisateur (CSP : drive.usercontent.google.com), et (4.0.3) lecture de la démo fictive DEMO/cortex.sqlite.gz.enc livrée avec l'appli ('self')"],
  "web/delta.js|fetch": [1, "POST /api/importer sur le serveur local PC (127.0.0.1)"],
  "web/import-cortex.js|fetch": [2, "POST /api/importer (PC, 127.0.0.1) ; lecture du fichier choisi via Capacitor.convertFileSrc (Android, local)"],
  "web/journal.js|fetch": [1, "copie du journal de conférence sur le disque du PC (127.0.0.1)"],
  "web/ameliorations.js|fetch": [1, "copie des observations locales sur le disque du PC (127.0.0.1)"],
  "web/conference.js|fetch": [2, "module conférence (EXPÉRIMENTAL, coupé par défaut) : relais fichiers via /api/relais sur 127.0.0.1"],
  "web/uia-adapter.js|fetch": [1, "module conférence (EXPÉRIMENTAL) : IA locale UIA sur 127.0.0.1, seulement si l'utilisateur donne son adresse ; une adresse distante est bloquée par la CSP"],
  "windows/src/elephantai_pc.py|urllib": [3, "(import + appel urlopen) au lancement : vérifie si l'appli tourne déjà sur http://127.0.0.1:PORT/ (adresse contrôlée par regex)"],
  "windows/src/elephantai_pc.py|socket": [1, "recherche d'un port libre (bind 127.0.0.1, aucune connexion sortante)"],
};
const trouve = {};
for (const f of [...JS, ...PY]) { const t = lire(f).replace(/^\s*(\/\/|#).*$/gm, ""); for (const [k, rx] of Object.entries(MOTIFS)) { const n = [...t.matchAll(rx)].length; if (n) trouve[f + "|" + k] = n; } }
const ecarts = [...new Set([...Object.keys(trouve), ...Object.keys(AUTORISES)])].filter((k) => (trouve[k] || 0) !== (AUTORISES[k] ? AUTORISES[k][0] : 0)).map((k) => `${k}: trouvé ${trouve[k] || 0}, attendu ${AUTORISES[k] ? AUTORISES[k][0] : 0}`);
ok("réseau : inventaire exact des appels réseau (aucun appel non justifié)", ecarts.length === 0, ecarts.join(" | "));
ok("réseau : chaque appel autorisé a sa justification", Object.values(AUTORISES).every(([, j]) => j.length > 20));
for (const f of ["web/vierge.js", "web/aide.js", "web/aide-questions.js", "web/guide-import.js", "web/sites.js", "web/clavier.js", "web/config.js", "core/eai2.py", "compiler.py", "mcp_pont.py", "outils/cortex_delta.py"])
  ok(`réseau : ${f} (cœur) ne contient aucun appel réseau`, !Object.keys(trouve).some((k) => k.startsWith(f + "|")));
const PYRES = PY.filter((f) => /^\s*(import|from)\s+(requests|httpx|aiohttp|urllib3)\b/m.test(lire(f)));
ok("réseau : aucune bibliothèque HTTP tierce importée en Python", PYRES.length === 0, PYRES.join(","));
// CSP
const html = fs.readFileSync(W + "/index.html", "utf8"), csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || "";
const dir = Object.fromEntries(csp.split(";").map((x) => x.trim().split(/\s+/)).filter((x) => x[0]).map(([k, ...v]) => [k, v]));
const CONNECT = ["'self'", "data:", "blob:", "http://127.0.0.1:*", "http://localhost:*", "https://drive.usercontent.google.com", "https://*.googleusercontent.com"];
ok("CSP : connect-src limité à l'appli, 127.0.0.1 et au téléchargement Drive", JSON.stringify([...(dir["connect-src"] || [])].sort()) === JSON.stringify([...CONNECT].sort()), (dir["connect-src"] || []).join(" "));
ok("CSP : aucun joker réseau (https:, http:, *) dans connect-src / img-src / default-src", !["connect-src", "img-src", "default-src"].some((k) => (dir[k] || []).some((v) => ["https:", "http:", "*", "wss:", "ws:"].includes(v))), csp);
ok("CSP : object-src 'none'", (dir["object-src"] || []).join(" ") === "'none'");
// v4.0.3 : 'unsafe-eval' retiré (sql.js n'en a pas besoin : seulement 'wasm-unsafe-eval') ; script-src explicite.
// 'unsafe-inline' reste pour les scripts : le pont Capacitor (Android) est injecté en ligne dans la page.
ok("CSP : aucun 'unsafe-eval' (4.0.3)", !csp.includes("'unsafe-eval'"), csp);
ok("CSP : script-src explicite, limité à l'appli (+ wasm)", JSON.stringify(dir["script-src"] || []) === JSON.stringify(["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'"]), (dir["script-src"] || []).join(" "));
// Android
const man = fs.readFileSync(R + "/android/source/android/app/src/main/AndroidManifest.xml", "utf8").replace(/<!--[\s\S]*?-->/g, "");
const perms = [...man.matchAll(/uses-permission[^>]*android:name="([^"]+)"/g)].map((m) => m[1]);
ok("Android : seule permission demandée = INTERNET (justifiée dans le manifeste : import par lien Drive à la demande)", JSON.stringify(perms) === '["android.permission.INTERNET"]' && /INTERNET : nécessaire UNIQUEMENT/.test(fs.readFileSync(R + "/android/source/android/app/src/main/AndroidManifest.xml", "utf8")), perms.join(","));
ok("Android : jamais android:debuggable=\"true\" dans le manifeste", !/android:debuggable="true"/.test(man));
ok("Android : build release non débogable (aucun debuggable true dans build.gradle)", !/debuggable\s+true/.test(fs.readFileSync(R + "/android/source/android/app/build.gradle", "utf8")));
ok("Android : CapacitorHttp désactivé (les requêtes restent soumises à la CSP)", JSON.parse(fs.readFileSync(R + "/android/source/capacitor.config.json", "utf8")).plugins.CapacitorHttp.enabled === false);
fs.rmSync(tmp, { recursive: true, force: true });
const n = res.filter((x) => x.c).length; console.log(`\ntest-securite : ${n}/${res.length} réussis, ${res.length - n} échoué(s)`);
if (process.env.EAI_RAPPORT) fs.writeFileSync(process.env.EAI_RAPPORT, JSON.stringify({ fichier: "test-securite", passes: n, total: res.length }, null, 1));
process.exit(n === res.length ? 0 : 1);

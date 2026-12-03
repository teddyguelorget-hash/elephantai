// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI 4.0.3 — tests SANS navigateur des corrections issues des revues externes : fusion d'une conversation vue deux fois
// dans un lot, empreinte SHA-256 (fin de FNV 32 bits), diagnostic d'échec d'import (Cortex, PDF, image, JSON tronqué), bornes zip,
// rôles inconnus signalés, vecteurs publics du format chiffré (Python ET JS), démo intégrée, robustesse de phrase, base64 par morceaux.
import fs from "node:fs"; import path from "node:path"; import zlib from "node:zlib"; import crypto from "node:crypto";
import { createRequire } from "node:module"; import { execFileSync } from "node:child_process";
const require = createRequire(import.meta.url);
const R = path.resolve(new URL("../..", import.meta.url).pathname), W = R + "/web";
const res = []; const ok = (n, c, d = "") => { res.push({ n, c: !!c }); console.log((c ? "OK  " : "KO  ") + n + (c ? "" : "  — " + String(d).slice(0, 300))); };
globalThis.hashwasm = require(W + "/argon2-wasm.js"); // 4.0.4 : Argon2id (web/argon2-wasm.js, chargé par index.html avant app.js)
const initSqlJs = require(W + "/sql-wasm.js"); const V = require(W + "/vierge.js");
const SQL = await initSqlJs({ wasmBinary: fs.readFileSync(W + "/sql-wasm.wasm") });
const enc = (s) => new TextEncoder().encode(s);
const fic = (nom, octets) => ({ name: nom, arrayBuffer: async () => { const u = octets instanceof Uint8Array ? octets : enc(octets); return u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength); } });
const lire = async (fichiers) => { const l = []; const c = await V.lireFichiers(fichiers, (t) => l.push(t)); return { c, l: l.join("\n") }; };
try {
// ---------------------------------------------------------------- 1. SHA-256 synchrone = SHA-256 standard
const echant = ["", "abc", "é ✓ 🐘 ".repeat(40), "x".repeat(55), "x".repeat(56), "x".repeat(64), "z".repeat(100001)];
ok("SHA-256 de vierge.js identique à node:crypto (UTF-8, bords de bloc, long texte)", echant.every((t) => V.sha256(t) === crypto.createHash("sha256").update(t, "utf8").digest("hex")));
// ---------------------------------------------------------------- 2. une même conversation deux fois dans un lot → fusion, rien de perdu
const conv = (msgs) => ({ mapping: Object.fromEntries(msgs.map((t, i) => ["n" + i, { message: { author: { role: i % 2 ? "assistant" : "user" }, create_time: 1767000000 + i * 60, content: { parts: [t] } } }])), id: "c-lot", title: "Lot" });
const exportA = JSON.stringify([conv(["q1 ornithorynque", "r1", "q2", "r2"])]), exportB = JSON.stringify([conv(["q1 ornithorynque", "r1", "q2", "r2", "q3 nouveau tamanoir", "r3"])]);
let d = V.baseNeuve(SQL);
V.ajouter(d, (await lire([fic("chatgpt-a.json", exportA), fic("chatgpt-b.json", exportB)])).c, () => {});
const nb = (sql) => d.exec(sql)[0].values[0][0];
ok("lot : conversation présente dans 2 exports qui se chevauchent → 1 conversation, 6 messages (avant 4.0.3 : 2 perdus)", nb("SELECT count(*) FROM conversations") === 1 && nb("SELECT count(*) FROM messages") === 6, nb("SELECT count(*) FROM messages"));
ok("lot : le message apporté par le 2e export est cherchable (« tamanoir »)", nb("SELECT count(*) FROM msg_fts WHERE msg_fts MATCH 'tamanoir'") === 1);
ok("lot : ordre des messages continu (0..5)", JSON.stringify(d.exec("SELECT ordre FROM messages ORDER BY ordre")[0].values.flat()) === "[0,1,2,3,4,5]");
ok("empreinte : colonne sha256 = SHA-256 hexadécimal (64 car.), plus de « fnv: »", d.exec("SELECT sha256 FROM messages")[0].values.flat().every((h) => /^[0-9a-f]{64}$/.test(h)));
V.ajouter(d, (await lire([fic("chatgpt-b.json", exportB)])).c, () => {});
ok("ré-import du même export : aucun doublon", nb("SELECT count(*) FROM messages") === 6);
d.close();
// base créée AVANT 4.0.3 (empreintes « fnv: ») : le ré-import reconnaît quand même les messages déjà présents
d = V.baseNeuve(SQL);
d.run("INSERT INTO conversations (id, conv_id, ia, titre, nb_messages) VALUES (1,'c-lot','chatgpt','Lot',2)");
const c0 = V.analyser("x.json", exportA)[0].msgs;
c0.slice(0, 2).forEach((m, i) => d.run("INSERT INTO messages (id, conv, ordre, role, auteur, ts_paris, jour, raw_text, sha256) VALUES (?,?,?,?,?,?,?,?,?)", [i + 1, 1, i, m.role, m.auteur, m.ts, m.ts.slice(0, 10), m.texte, "fnv:" + V.fnv(m.role + "|" + m.ts + "|" + m.texte)]));
V.ajouter(d, V.analyser("x.json", exportA), () => {});
ok("compatibilité : base à empreintes « fnv: » (≤ 4.0.2) complétée sans doublon (2 anciens + 2 nouveaux)", nb("SELECT count(*) FROM messages") === 4, nb("SELECT count(*) FROM messages"));
d.close();
// ---------------------------------------------------------------- 3. diagnostic quand un fichier ne donne rien
const cortexDemo = new Uint8Array(fs.readFileSync(R + "/DEMO/cortex-demo/cortex.sqlite.gz.enc"));
let r = await lire([fic("cortex.sqlite.gz.enc", cortexDemo)]);
ok("diagnostic : une Cortex déposée dans « Créer ma base » → 0 conversation + renvoi vers « J'ai déjà une sauvegarde Cortex »", r.c.length === 0 && r.l.includes("J'ai déjà une sauvegarde Cortex"), r.l);
r = await lire([fic("correctif.eaid", enc("ELEAID2" + "x".repeat(80)))]);
ok("diagnostic : un correctif .eaid est reconnu comme tel", r.c.length === 0 && /correctif/.test(r.l), r.l);
r = await lire([fic("conversation.pdf", enc("%PDF-1.7\n..."))]);
ok("diagnostic : PDF → explique que la v4 ne lit pas les PDF et propose le copier-coller", r.c.length === 0 && /PDF/.test(r.l) && /colle/.test(r.l), r.l);
r = await lire([fic("capture.png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]))]);
ok("diagnostic : image → explique l'absence d'OCR", r.c.length === 0 && /OCR/.test(r.l), r.l);
r = await lire([fic("conversations.json", '[{"mapping": {"a": ')]);
ok("diagnostic : JSON tronqué → « refais l'export »", r.c.length === 0 && /JSON invalide/.test(r.l), r.l);
r = await lire([fic("autre.json", '{"rien": [1,2,3]}')]);
ok("diagnostic : JSON valide sans messages → « pas le fichier des conversations »", /aucune liste de messages/.test(r.l), r.l);
// ---------------------------------------------------------------- 4. zip : bornes contre les archives démesurées
const zip = (entrees) => { // zip minimal (deflate) pour le test
  const loc = [], cen = []; let off = 0;
  for (const [nom, txt] of entrees) {
    const n = enc(nom), brut = Buffer.from(txt), comp = zlib.deflateRawSync(brut), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(brut.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(brut.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
    loc.push(h, n, comp); cen.push(c, n); off += 30 + n.length + comp.length;
  }
  const cd = Buffer.concat(cen), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(entrees.length, 8); e.writeUInt16LE(entrees.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...loc, cd, e]));
};
const bombe = zip([["conversations.json", "[" + " ".repeat(3 * 1048576) + "]"], ["claude.json", fs.readFileSync(R + "/tests/data/exports-exemples/claude-conversations.json", "utf8")]]);
const L0 = { ...V.LIMITES }; V.LIMITES.parEntree = 1048576;
r = await lire([fic("export.zip", bombe)]);
ok("zip : une entrée qui dépasse la limite une fois décompressée est ignorée (message), les autres sont lues", /ignoré/.test(r.l) && r.c.some((c) => c.ia === "claude"), r.l);
ok("zip : petite archive (" + bombe.length + " o) pour 3 Mo décompressés : la limite agit pendant la décompression", bombe.length < 64 * 1024);
V.LIMITES.parEntree = L0.parEntree; V.LIMITES.entrees = 1;
r = await lire([fic("export.zip", bombe)]);
ok("zip : trop d'entrées → archive refusée avec un message clair", r.c.length === 0 && /entrées/.test(r.l), r.l);
Object.assign(V.LIMITES, L0);
ok("zip : limites par défaut raisonnables (≤ 1 Go au total, ≤ 256 Mo par entrée, ≤ 20 000 entrées)", V.LIMITES.total <= 1024 * 1048576 && V.LIMITES.parEntree <= 256 * 1048576 && V.LIMITES.entrees <= 20000);
// ---------------------------------------------------------------- 5. rôle inconnu signalé
r = await lire([fic("perplexity.json", JSON.stringify({ id: "p1", messages: [{ role: "user", content: "bonjour" }, { kind: "?", content: "réponse sans rôle" }] }))]);
ok("rôle inconnu : classé « IA » ET signalé dans le compte rendu d'import", r.c[0].msgs[1].role === "assistant" && /sans rôle clair/.test(r.l), r.l);
// ---------------------------------------------------------------- 6. vecteurs publics du format (docs/FORMAT-CORTEX.md)
const VEC = JSON.parse(fs.readFileSync(R + "/tests/data/vecteurs-format/vecteurs.json", "utf8"));
const app = fs.readFileSync(W + "/app.js", "utf8"), normPhrase = (p) => String(p || "").trim().normalize("NFC").replace(/[\u2019\u2018\u02bc]/g, "'");
const C = new Function("normPhrase", app.slice(app.indexOf('const MAGIC = "ELEAIM2"'), app.indexOf("async function sha256hex")) + "; return { dechiffrer, enteteDe, estCortex };")(normPhrase);
const ab = (h) => { const b = Buffer.from(h, "hex"); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
for (const [k, v] of Object.entries(VEC.valides)) ok(`vecteur ${k} : déchiffré par l'appli (JS) à l'identique`, Buffer.from(await C.dechiffrer(ab(v.fichier_hex), VEC.phrase)).toString("hex") === VEC.clair_hex);
let refuse = false; try { await C.dechiffrer(ab(VEC.a_refuser.iterations_trop_basses.fichier_hex), VEC.phrase); } catch (e) { refuse = true; }
ok("vecteur à refuser (itérations < 600 000) : refusé par l'appli (JS)", refuse);
ok("vecteurs : core/eai2.py (Python) les lit et le fichier versionné est à jour", /OK/.test(execFileSync("python3", [R + "/outils/vecteurs_format.py", "--verifier"], { encoding: "utf8" })));
// ---------------------------------------------------------------- 7. démo intégrée à l'appli
const PH = (app.match(/const PHRASE_DEMO = "([^"]+)"/) || [])[1];
ok("démo : phrase de démo de l'appli = DEMO/cortex-demo/PHRASE-DEMO.txt = web/DEMO/PHRASE-DEMO.txt", PH && PH === fs.readFileSync(R + "/DEMO/cortex-demo/PHRASE-DEMO.txt", "utf8").trim() && PH === fs.readFileSync(W + "/DEMO/PHRASE-DEMO.txt", "utf8").trim());
const wdemo = fs.readFileSync(W + "/DEMO/cortex.sqlite.gz.enc");
ok("démo : web/DEMO/cortex.sqlite.gz.enc identique à DEMO/cortex-demo/ (même fichier)", Buffer.compare(wdemo, Buffer.from(cortexDemo)) === 0);
const dd = new SQL.Database(new Uint8Array(await C.dechiffrer(wdemo.buffer.slice(wdemo.byteOffset, wdemo.byteOffset + wdemo.byteLength), PH)));
ok("démo : s'ouvre avec la phrase publique, format v2, et « pain perdu » est trouvé", String(dd.exec("SELECT valeur FROM info WHERE cle='version_schema'")[0].values[0][0]).startsWith("2") && dd.exec("SELECT count(*) FROM msg_fts WHERE msg_fts MATCH 'pain'")[0].values[0][0] >= 1);
ok("démo : uniquement des conversations étiquetées [EXEMPLE FICTIF]", dd.exec("SELECT count(*) FROM conversations WHERE titre NOT LIKE '%EXEMPLE FICTIF%'")[0].values[0][0] === 0);
dd.close();
// ---------------------------------------------------------------- 8. robustesse de phrase, base64 par morceaux (export Android)
const F = new Function("normPhrase", app.slice(app.indexOf("function robustesse("), app.indexOf("function majRobustesse(")) + app.slice(app.indexOf("function base64De("), app.indexOf("// v4 : exporter la base chiffrée")) + "; return { robustesse, base64De };")(normPhrase);
ok("phrase : moins de 8 caractères → « trop courte »", F.robustesse("abc12").niveau === 0);
ok("phrase : « aaaaaaaaaaaaaaaa » jugée faible malgré sa longueur", F.robustesse("aaaaaaaaaaaaaaaa").niveau <= 1);
ok("phrase : 5 mots → au moins « moyenne »", F.robustesse("tartine girafe nuage piano orage").niveau >= 2);
const alea = crypto.randomBytes(200003);
ok("export Android : base64 par morceaux identique au base64 standard (200 003 octets)", F.base64De(new Uint8Array(alea)) === alea.toString("base64"));
// ---------------------------------------------------------------- 9. revue externe (Claude) : chaque défaut reproduit, puis corrigé
{
  const nbm = (db) => db.exec("SELECT count(*) FROM messages")[0].values[0][0];
  // 9a. messages légitimement répétés (collage sans date) : 8 collés dont 4 répétés → 8 en base (4.0.2 : 5 ou 4)
  const col = ["Moi : continue", "ChatGPT : partie 1", "Moi : continue", "ChatGPT : partie 1", "Moi : merci", "ChatGPT : de rien", "Moi : merci", "ChatGPT : de rien"].join("\n");
  let b = V.baseNeuve(SQL); V.ajouter(b, V.coller(col, "chatgpt", "t"), () => {});
  ok("répétitions : collage de 8 messages dont 4 répétés → 8 messages en base (aucun perdu)", nbm(b) === 8, nbm(b));
  V.ajouter(b, V.coller(col, "chatgpt", "t"), () => {});
  ok("répétitions : ré-import du même collage → toujours 8 (idempotent)", nbm(b) === 8, nbm(b));
  const col2 = col + "\nMoi : merci\nChatGPT : de rien";
  const c2 = V.coller(col2, "chatgpt", "t"); c2[0].conv_id = V.coller(col, "chatgpt", "t")[0].conv_id; V.ajouter(b, c2, () => {});
  ok("répétitions : même conversation complétée par un 3e « merci / de rien » → 10 (seules les nouvelles occurrences s'ajoutent)", nbm(b) === 10, nbm(b));
  // 9b. arbre ChatGPT : seule la branche affichée (current_node) est importée
  const mapping = { r: { id: "r", parent: null, children: ["u"], message: null },
    u: { id: "u", parent: "r", children: ["a1", "a2"], message: { author: { role: "user" }, create_time: 1767000000, content: { parts: ["question"] } } },
    a1: { id: "a1", parent: "u", children: [], message: { author: { role: "assistant" }, create_time: 1767000060, content: { parts: ["réponse abandonnée"] } } },
    a2: { id: "a2", parent: "u", children: [], message: { author: { role: "assistant" }, create_time: 1767000120, content: { parts: ["réponse affichée"] } } } };
  const arbre = V.analyser("conversations.json", JSON.stringify([{ id: "x", title: "t", mapping, current_node: "a2" }]));
  ok("ChatGPT régénéré : le fil principal est le fil affiché (racine → current_node)", JSON.stringify(arbre[0].msgs.map((m) => m.texte)) === JSON.stringify(["question", "réponse affichée"]), JSON.stringify(arbre[0].msgs.map((m) => m.texte)));
  ok("ChatGPT régénéré : la branche alternative n'est PAS perdue (gardée à part, « ↳ branches alternatives »)", arbre.length === 2 && arbre[1].conv_id === "x#branches" && arbre[1].msgs.map((m) => m.texte).join() === "réponse abandonnée" && /branches alternatives/.test(arbre[1].titre));
  const l = await lire([fic("conversations.json", JSON.stringify([{ id: "x", title: "t", mapping, current_node: "a2" }]))]);
  ok("ChatGPT régénéré : le journal d'import le dit (« 1 message(s) de branches alternatives gardé(s) à part »)", /1 message\(s\) de branches alternatives/.test(l.l) && /1 conversation\(s\) reconnue/.test(l.l), l.l);
  { const bb = V.baseNeuve(SQL); V.ajouter(bb, l.c, () => {}); ok("ChatGPT régénéré : en base, 3 messages sur 2 conversations (rien perdu, fil principal propre)", bb.exec("SELECT count(*) FROM messages")[0].values[0][0] === 3 && bb.exec("SELECT count(*) FROM conversations")[0].values[0][0] === 2); }
  const sansCourant = V.analyser("conversations.json", JSON.stringify([{ id: "x", title: "t", mapping }]));
  ok("ChatGPT sans current_node : ancien comportement gardé (3 messages, rien perdu)", sansCourant[0].msgs.length === 3);
  // 9c. ordre quand un message n'a pas de date
  const m2 = { r: { parent: null, children: ["1"], message: null }, 1: { parent: "r", children: ["2"], message: { author: { role: "user" }, create_time: null, content: { parts: ["premier"] } } },
    2: { parent: "1", children: ["3"], message: { author: { role: "assistant" }, create_time: 1767000060, content: { parts: ["deuxième"] } } }, 3: { parent: "2", children: [], message: { author: { role: "user" }, create_time: 1767000120, content: { parts: ["troisième"] } } } };
  ok("horodatage nul : l'ordre du fil est gardé (4.0.2 : le message sans date passait en dernier)", V.analyser("conversations.json", JSON.stringify([{ id: "y", title: "t", mapping: m2, current_node: "3" }]))[0].msgs.map((m) => m.texte).join() === "premier,deuxième,troisième");
  // 9d. Takeout JSON : entités HTML décodées comme dans la voie HTML
  const tk = V.analyser("MonActivite.json", JSON.stringify([{ header: "Gemini Apps", title: "Prompted AT&amp;T l&#39;abc", time: "2026-11-01T10:00:00Z", safeHtmlItem: [{ html: "<p>&lt;b&gt; R&amp;D</p>" }] }]));
  ok("Takeout JSON : entités décodées (« AT&T l'abc », « <b> R&D »)", tk[0].msgs[0].texte === "AT&T l'abc" && tk[0].msgs[1].texte === "<b> R&D", JSON.stringify(tk[0].msgs.map((m) => m.texte)));
  // 9e. zip ChatGPT « tel quel » : chat.html et fichiers annexes ignorés quand conversations.json est présent
  const zipStocke = (fichiers) => { const parts = [], cent = []; let off = 0;
    for (const [nom, txt] of fichiers) { const n = Buffer.from(nom), d = Buffer.from(txt), h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(n.length, 26);
      const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
      parts.push(h, n, d); cent.push(c, n); off += 30 + n.length + d.length; }
    const cd = Buffer.concat(cent), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(fichiers.length, 8); e.writeUInt16LE(fichiers.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
    return new Uint8Array(Buffer.concat([...parts, cd, e])); };
  const z = zipStocke([["conversations.json", JSON.stringify([{ id: "x", title: "t", mapping, current_node: "a2" }])], ["chat.html", "<html><body><p>Moi : question</p><p>ChatGPT : réponse affichée</p></body></html>"], ["user.json", JSON.stringify({ id: "u", email: "fictif@example.invalid" })]]);
  const lz = await lire([fic("export-chatgpt.zip", z)]);
  ok("zip ChatGPT : chat.html et user.json ignorés → pas de conversation parasite (4.0.2 : doublon)", lz.c.filter((c) => !c.estBranches).length === 1 && /2 fichier\(s\) annexe\(s\) ignoré\(s\)/.test(lz.l), lz.c.length + " " + lz.l);
}
// ---------------------------------------------------------------- fidélité : un export anonymisé garde les mêmes comptes
{ const EX = R + "/tests/data/exports-exemples"; const comptes = (c) => c.map((x) => `${x.ia}:${x.conv_id}:${x.msgs.length}:${x.msgs.map((m) => m.role + m.texte.length).join(",")}`).join("|");
  for (const f of ["chatgpt-conversations.json", "claude-conversations.json", "deepseek-conversations.json", "grok-format-messages.json"]) {
    const brut = fs.readFileSync(EX + "/" + f, "utf8"), anon = execFileSync("python3", [R + "/outils/anonymiser_export.py", EX + "/" + f], { encoding: "utf8" });
    const a = await lire([fic(f, brut)]), b = await lire([fic(f, anon)]);
    ok(`anonymiser_export : ${f} → mêmes conversations, messages, rôles et longueurs ; aucun texte d'origine`, a.c.length > 0 && comptes(a.c) === comptes(b.c)
      && !b.c.some((x) => x.msgs.some((m) => m.texte.trim() && a.c.some((y) => y.msgs.some((n) => n.texte === m.texte && /[a-wyzA-WYZ]/.test(m.texte))))), comptes(a.c).slice(0, 200) + " ≠ " + comptes(b.c).slice(0, 200));
  }
}
} catch (x) { ok("exécution sans exception", false, x.stack); }
const n = res.filter((x) => x.c).length; console.log(`\ntest-v403 : ${n}/${res.length} réussis, ${res.length - n} échoué(s)`);
if (process.env.EAI_RAPPORT) fs.writeFileSync(process.env.EAI_RAPPORT, JSON.stringify({ fichier: "test-v403", passes: n, total: res.length }, null, 1));
process.exit(n === res.length ? 0 : 1);

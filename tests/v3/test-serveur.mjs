// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// Tests du petit serveur local PC v3 (python, bibliothèque standard) : journal, relais, anti-rebinding, isolation v4 : aucune reprise des données d'une ancienne version.
import * as B from "./banc.mjs"; import { ok, wait } from "./banc.mjs"; import fs from "node:fs"; import os from "node:os"; import crypto from "node:crypto"; import { spawn } from "node:child_process";
const tmp = fs.mkdtempSync(os.tmpdir() + "/eai4srv-"); const v2 = tmp + "/.local/share/elephantai-v2-pc"; fs.mkdirSync(v2, { recursive: true }); const v3 = tmp + "/.local/share/elephantai-v3-pc"; fs.mkdirSync(v3, { recursive: true });
fs.writeFileSync(v2 + "/cortex.sqlite.gz.enc", Buffer.concat([Buffer.from("ELEAIM1"), crypto.randomBytes(64)])); fs.writeFileSync(v2 + "/manifeste.json", JSON.stringify({ version: "t", sha256: "x" }));
for (const f of ["cortex.sqlite.gz.enc", "manifeste.json"]) fs.copyFileSync(v2 + "/" + f, v3 + "/" + f);
const h = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex"); const avant = h(v2 + "/cortex.sqlite.gz.enc") + h(v2 + "/manifeste.json");
const port = await B.portLibre(), env = { ...process.env, ELEPHANTAI_V4_PC: tmp + "/v4", ELEPHANTAI_V2_PC: v2, ELEPHANTAI_V3_PC: v3, HOME: tmp, PYTHONDONTWRITEBYTECODE: "1" };
const p = spawn("python3", [B.RACINE + "/windows/src/elephantai_pc.py", "--sans-navigateur", "--port", String(port)], { env, stdio: "ignore" });
for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/api/etat`)).ok) break; } catch (e) {} await wait(150); }
const U = `http://127.0.0.1:${port}`, post = (path, o, hd = {}) => fetch(U + path, { method: "POST", headers: { "Content-Type": "application/json", ...hd }, body: JSON.stringify(o) });
try {
  const e = await (await fetch(U + "/api/etat")).json();
  ok("serveur v3 : /api/etat → plateforme pc, version " + B.VERSION, e.plateforme === "pc" && e.version_appli === B.VERSION);
  ok("isolation v4 : une Cortex d'ancienne version (v2/v3) présente sur la machine n'est NI lue NI copiée ; dossiers anciens intacts ; aucun dossier de mise à jour deviné", !fs.existsSync(tmp + "/v4/cortex.sqlite.gz.enc") && e.cortex_local === null && e.drive === null && e.edition === "vierge" && h(v2 + "/cortex.sqlite.gz.enc") + h(v2 + "/manifeste.json") === avant, JSON.stringify(e));
  ok("serveur v3 : sert la page de l'appli v3 (meta elephantai-app)", (await (await fetch(U + "/")).text()).includes('name="elephantai-app"'));
  const ent = { type: "entete", conv_id: "conf-test-1", source_ai: "conference" };
  ok("journal : POST accepté", (await post("/api/journal", { conv_id: "conf-test-1", entete: ent, ligne: { type: "message", ordre: 0, raw_text: "a" } })).ok && (await post("/api/journal", { conv_id: "conf-test-1", entete: ent, ligne: { type: "message", ordre: 1, raw_text: "b" } })).ok);
  const l = fs.readFileSync(tmp + "/v4/journal-conference/conf-test-1.jsonl", "utf8").trim().split("\n");
  ok("journal : entête écrite une seule fois, lignes ajoutées à la fin (append-only)", l.length === 3 && JSON.parse(l[0]).type === "entete" && JSON.parse(l[2]).raw_text === "b");
  ok("journal : identifiant piégé (../) refusé", (await post("/api/journal", { conv_id: "../evil", ligne: { type: "message" } })).status === 400 && !fs.existsSync(tmp + "/v4/evil.jsonl"));
  ok("relais : demande déposée, jamais écrasée (2e dépôt → « deja »)", (await (await post("/api/relais/demande", { id: "d1", texte: "q" })).json()).fichier && (await (await post("/api/relais/demande", { id: "d1", texte: "autre" })).json()).deja === true && JSON.parse(fs.readFileSync(tmp + "/v4/relais/demandes/d1.json", "utf8")).texte === "q");
  ok("relais : réponse en attente tant que le fichier n'existe pas", (await (await fetch(U + "/api/relais/reponse?id=d1")).json()).en_attente === true);
  fs.writeFileSync(tmp + "/v4/relais/reponses/d1.json", JSON.stringify({ texte: "rep" }));
  ok("relais : réponse lue dès que Agent dépose le fichier", (await (await fetch(U + "/api/relais/reponse?id=d1")).json()).texte === "rep");
  const fh = await new Promise((res) => { import("node:http").then(({ default: http }) => { const r = http.request({ host: "127.0.0.1", port, path: "/api/etat", headers: { Host: "evil.example.com" } }, (x) => res(x.statusCode)); r.end(); }); });
  ok("anti-rebinding : en-tête Host étranger refusé (403)", fh === 403, fh);
  ok("anti-CSRF : Origin d'un autre site refusée (403)", (await post("/api/journal", { conv_id: "x", ligne: {} }, { Origin: "https://evil.example" })).status === 403);
  { const port = Number(new URL(U).port), autre = port === 65000 ? 65001 : 65000;
    ok("anti-CSRF (4.0.3) : page locale servie sur un AUTRE port refusée (403)", (await post("/api/journal", { conv_id: "x", ligne: {} }, { Origin: "http://127.0.0.1:" + autre })).status === 403);
    ok("anti-CSRF (4.0.3) : Origin de l'appli elle-même acceptée", (await post("/api/journal", { conv_id: "conf-test-origine", entete: { type: "entete" }, ligne: { type: "message", ordre: 0, raw_text: "o" } }, { Origin: "http://127.0.0.1:" + port })).ok);
    { const r = await fetch(U + "/"), c = r.headers.get("content-security-policy") || "";
      ok("CSP stricte par en-tête sur PC (4.0.3) : script-src 'self' 'wasm-unsafe-eval', sans unsafe-inline ni unsafe-eval", /script-src 'self' 'wasm-unsafe-eval'/.test(c) && !/unsafe-inline|'unsafe-eval'/.test(c), c);
      const j = await fetch(U + "/app.js"); ok("CSP : en-tête réservé aux pages HTML (pas sur app.js)", !j.headers.get("content-security-policy")); }
    ok("routes v3 retirées (4.0.3) : /api/reglages et /api/demande-collecte → 404", (await post("/api/reglages", {})).status === 404 && (await post("/api/demande-collecte", {})).status === 404); }
  ok("corps trop gros refusé (413)", (await fetch(U + "/api/journal", { method: "POST", headers: { "Content-Length": String(9 * 1024 * 1024) }, body: "x" }).then((r) => r.status).catch(() => 413)) === 413);
} catch (x) { ok("exécution sans exception", false, x.stack); }
finally { p.kill(); }
process.exit(B.resume("test-serveur") ? 1 : 0);

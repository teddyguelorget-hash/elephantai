// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// Outils communs des tests elephantAI v3.0 : résultats, serveurs, navigateurs. Aucune vraie IA, aucun site réel, aucun Drive.
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import net from "node:net";
import puppeteer from "puppeteer-core";
export const RACINE = path.resolve(new URL("../..", import.meta.url).pathname);
const _v = fs.readFileSync(RACINE + "/VERSION", "utf8").split("\n");
export const VERSION = _v[0].trim(), VERSION_CODE = _v[1].trim(); // une seule source de vérité : le fichier VERSION
export const BANC = process.env.EAI_BANC || RACINE + "/.banc/navigateurs";
export const CHROME = process.env.CHROME_TEST || fs.readdirSync(BANC + "/chrome").filter((d) => d.startsWith("linux-")).map((d) => `${BANC}/chrome/${d}/chrome-linux64/chrome`)[0];
const _ff = [BANC + "/ff161/firefox/firefox", ...(fs.existsSync(BANC + "/firefox") ? fs.readdirSync(BANC + "/firefox").filter((d) => d.startsWith("linux-")).map((d) => `${BANC}/firefox/${d}/firefox/firefox`) : [])].find((x) => fs.existsSync(x));
export const FIREFOX = process.env.FIREFOX_TEST || _ff || BANC + "/ff161/firefox/firefox";
export const R = [];
export function ok(nom, cond, det = "") { R.push({ nom, ok: !!cond, det: cond ? "" : String(det) }); console.log((cond ? "OK  " : "KO  ") + nom + (cond ? "" : "  — " + String(det).slice(0, 300))); return !!cond; }
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export function resume(nomFichier) { const n = R.filter((x) => x.ok).length, ko = R.filter((x) => !x.ok); console.log(`\n${nomFichier} : ${n}/${R.length} réussis, ${ko.length} échoué(s)`); if (process.env.EAI_RAPPORT) fs.writeFileSync(process.env.EAI_RAPPORT, JSON.stringify({ fichier: nomFichier, passes: n, total: R.length, echecs: ko }, null, 1)); return ko.length; }
export function portLibre() { return new Promise((res) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); }); }
export async function serveurPC(tmp) {
  const port = await portLibre();
  const env = { ...process.env, ELEPHANTAI_V4_PC: tmp + "/donnees-pc", HOME: tmp + "/home", USERPROFILE: tmp + "/home", PYTHONDONTWRITEBYTECODE: "1" };
  fs.mkdirSync(env.HOME, { recursive: true });
  const p = spawn("python3", [RACINE + "/windows/src/elephantai_pc.py", "--sans-navigateur", "--port", String(port)], { env, stdio: "ignore" });
  for (let i = 0; i < 40; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/api/etat`); if (r.ok) break; } catch (e) { /* pas prêt */ } await wait(150); }
  return { port, url: `http://127.0.0.1:${port}/`, donnees: env.ELEPHANTAI_V4_PC, arreter: () => p.kill() };
}
export function certificat(dir) { fs.mkdirSync(dir, { recursive: true }); execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", dir + "/key.pem", "-out", dir + "/cert.pem", "-days", "2", "-subj", "/CN=grok.com", "-addext", "subjectAltName=DNS:grok.com"], { stdio: "ignore" }); }
export function erreursPage(pg, liste) {
  pg.on("pageerror", (e) => liste.push("pageerror: " + e.message));
  pg.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_|net::/.test(m.text())) liste.push("console: " + m.text()); });
}
export const lancerChrome = (ext, extra = []) => puppeteer.launch({ executablePath: CHROME, headless: true, pipe: true, protocolTimeout: 90000, enableExtensions: [ext], args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required", ...extra] });
export const texteOf = (pg, sel) => pg.$eval(sel, (e) => e.textContent);

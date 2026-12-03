// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// Test : Firefox 161 (bureau, Linux) + extension MV2 réelle (event page) + FAUSSES pages d'IA. Deux configurations :
//  (a) appli servie par le serveur local PC (http://127.0.0.1) + content script de pont ;  (b) appli DANS une page de l'extension (moz-extension://…/app/) = configuration Firefox Android.
// ⚠ Ce n'est PAS Firefox pour Android : même moteur WebExtensions, mais pas testé sur un téléphone.
import * as B from "./banc.mjs"; import { ok, wait } from "./banc.mjs";
import { demarrer, REP } from "../fakes/serveur-fakes.mjs";
import puppeteer from "puppeteer-core"; import fs from "node:fs"; import os from "node:os";
const tmp = fs.mkdtempSync(os.tmpdir() + "/eai3ff-"); const fk = await demarrer(0), F = fk.port, recus = fk.etat.recus; const pc = await B.serveurPC(tmp);
const UUID = "5a1d3c2e-1111-4222-8333-444455556666";
const br = await puppeteer.launch({ browser: "firefox", executablePath: B.FIREFOX, headless: true, protocolTimeout: 90000, extraPrefsFirefox: { "extensions.webextensions.uuids": JSON.stringify({ "elephantai-v4@elephantai.invalid": UUID }), "xpinstall.signatures.required": false } });
const extId = await br.installExtension(B.RACINE + "/extension/paquet-firefox-mv2"); await wait(1500);
const err = [];
async function scenario(etiq, url, modeAttendu) {
  let pg;
  if (url.startsWith("moz-extension:")) { // la commande de test ne peut pas naviguer vers moz-extension:// : on fait ouvrir l'onglet par l'extension elle-même (comme le bouton « ouvrir elephantAI » du popup)
    const amorce = await br.newPage(); await amorce.goto(pc.url, { waitUntil: "networkidle0" }); await wait(1200);
    await amorce.evaluate((u) => Pont.appel("ouvrir", { url: u }), url);
    for (let i = 0; i < 40 && !pg; i++) { await wait(500); for (const p of await br.pages()) { const u = await Promise.race([p.evaluate(() => location.href).catch(() => ""), wait(3000).then(() => "")]); if (u.startsWith("moz-extension:") && u.includes("/app/index.html")) { pg = p; break; } } }
    if (!pg) throw new Error("onglet de l'extension non ouvert"); await amorce.close();
    B.erreursPage(pg, err); pg.on("dialog", (d) => d.accept()); await wait(2500);
  } else { pg = await br.newPage(); await pg.setViewport({ width: 1100, height: 1000 }); B.erreursPage(pg, err); pg.on("dialog", (d) => d.accept());
    await pg.goto(url, { waitUntil: "networkidle0" }); await wait(1500); }
  const ev = (f, ...a) => pg.evaluate(f, ...a);
  await ev(() => { localStorage.setItem("eai4-conference", "1"); appliquerConference(); Conference.setMode("conference"); }); // v4 : conférence facultative, activée pour ce test
  ok(`[${etiq}] pont : extension MV2 détectée, mode « ${modeAttendu} »`, (await ev(() => Pont.mode)) === modeAttendu && (await ev(() => Pont.info && Pont.info.plateforme)) === "mv2", JSON.stringify(await ev(() => [Pont.mode, Pont.info])));
  ok(`[${etiq}] l'appli v3 démarre sans erreur (CSP de l'extension : wasm autorisé, pas d'inline)`, err.length === 0, err.join(" | "));
  await ev((F) => { for (const [n, ia, i, s] of [["Démo IA 1", "ia1", "textarea#entree", "button#envoyer"], ["Démo IA 2", "ia2", "div#editor", "button#envoyer"]]) Comptes.ajouter({ label: n, url: `http://localhost:${F}/${ia}/`, input: i, send: s, response: ".assistant-msg", stop: "button.stop" }); Comptes.tous().forEach((c) => Comptes.maj(c.id, { participe: c.id.startsWith("demo-") })); Conference.config.stable_ms = 700; Conference.config.poll_ms = 300; Conference.setMode("conference"); }, F);
  const n0 = recus.length, Q = `Question Firefox ${etiq} : précautions randonnée ?`;
  await pg.type("#q", Q); await pg.click("#barre button[type=submit]"); await pg.waitForSelector(".cf-carte[data-etat=a_valider]");
  ok(`[${etiq}] 2 messages à valider, rien envoyé avant le clic`, (await pg.$$(".cf-carte[data-etat=a_valider]")).length === 2 && recus.length === n0);
  const cfg = await ev(() => Comptes.pourExt(Comptes.get("demo-ia-1")));
  const x1 = await ev((c) => Pont.appel("envoyer", { site: "demo-ia-1", texte: "intrus", cfg: c }), cfg);
  const vA = await ev(() => Pont.appel("valider", { site: "demo-ia-1", texte: "A", geste: true }));
  const x3 = await ev((c, j) => Pont.appel("envoyer", { site: "demo-ia-1", texte: "B", cfg: c, jeton: j }), cfg, vA.jeton);
  ok(`[${etiq}] extension : envoi sans jeton refusé, texte modifié refusé, rien reçu`, x1.code === "NON_VALIDE" && x3.code === "TEXTE_MODIFIE" && recus.length === n0, [x1.code, x3.code].join());
  const id = (c) => ev((c) => Conference.etat().tours.at(-1).brouillons.find((b) => b.compteId === c).id, c);
  const att = (c, e, ms = 40000) => pg.waitForFunction((c, e) => Conference.etat().tours.at(-1).brouillons.find((b) => b.compteId === c).etat === e, { polling: 250, timeout: ms }, c, e).then(() => true).catch(() => false);
  await pg.click(`[data-cx-act=envoyer][data-cx-id=${await id("demo-ia-1")}]`); await pg.click(`[data-cx-act=envoyer][data-cx-id=${await id("demo-ia-2")}]`);
  ok(`[${etiq}] envoi après clic + réponses reçues (injection programmatique tabs.executeScript, zone textarea ET contenteditable)`, (await att("demo-ia-1", "recue")) && (await att("demo-ia-2", "recue")));
  const reps = await ev(() => Conference.etat().tours.at(-1).brouillons.map((b) => b.reponse && b.reponse.texte));
  ok(`[${etiq}] réponses mot pour mot`, reps[0] === REP.ia1 && reps[1] === REP.ia2, JSON.stringify(reps));
  ok(`[${etiq}] texte reçu par les fausses IA = texte validé`, recus.length === n0 + 2 && recus.slice(n0).every((r) => r.texte === Q));
  await pg.waitForSelector(".cf-analyse", { timeout: 15000 });
  ok(`[${etiq}] trompe : contradiction repérée (même sans Cortex ouverte, avec avertissement)`, (await ev(() => Conference.etat().tours[0].analyse)).contradictions.length >= 1);
  await fetch(`http://localhost:${F}/__connecter?ia=ia2&v=0`); await wait(900);
  await pg.click("#q", { clickCount: 3 }); await pg.type("#q", "Question session expirée"); await pg.click("#barre button[type=submit]"); await pg.waitForFunction(() => Conference.etat().tours.length === 2, { polling: 250 });
  const n1 = recus.length; await pg.click(`[data-cx-act=envoyer][data-cx-id=${await id("demo-ia-2")}]`);
  ok(`[${etiq}] session expirée : alerte, rien envoyé, compte « à reconnecter »`, (await att("demo-ia-2", "session_expiree")) && recus.length === n1 && (await ev(() => Comptes.get("demo-ia-2").etat)) === "a_reconnecter");
  await fetch(`http://localhost:${F}/__reset`);
  const j = await ev(() => Conference.exporterTexte()); const types = j.trim().split("\n").slice(1).map((l) => JSON.parse(l).evenement);
  ok(`[${etiq}] journal : question, envoi, réponse, analyse, session_expiree`, ["question", "envoi", "reponse", "analyse", "session_expiree"].every((t) => types.includes(t)), types.join());
  await pg.close();
}
try {
  await scenario("PC http://127.0.0.1", pc.url, "postmessage");
  await scenario("page de l'extension (≈ Android)", `moz-extension://${UUID}/app/index.html`, "direct");
  ok("aucune erreur JavaScript non gérée (Firefox)", err.length === 0, err.join(" | "));
} catch (e) { ok("exécution du test sans exception", false, e.stack || e); }
finally { await br.close().catch(() => {}); pc.arreter(); fk.srv.close(); }
process.exit(B.resume("test-firefox-mv2") ? 1 : 0);

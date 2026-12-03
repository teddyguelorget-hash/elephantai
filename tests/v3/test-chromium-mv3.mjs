// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// Test complet : Chrome (for Testing 158) + extension MV3 réelle + serveur local PC v3 + FAUSSES pages d'IA. Aucune vraie IA.
import * as B from "./banc.mjs"; import { ok, wait } from "./banc.mjs";
import { demarrer, demarrerHttps, REP, REP_GROK } from "../fakes/serveur-fakes.mjs";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn, execFileSync } from "node:child_process";
const SHOTS = process.env.EAI_CAPTURES || "/tmp/eai4-captures"; fs.mkdirSync(SHOTS, { recursive: true });
const tmp = fs.mkdtempSync(os.tmpdir() + "/eai3-"); B.certificat(tmp + "/cert");
const fk = await demarrer(0), F = fk.port, recus = fk.etat.recus;
const gk = await demarrerHttps(0, tmp + "/cert", recus);
const pc = await B.serveurPC(tmp);
const br = await B.lancerChrome(B.RACINE + "/extension/paquet-chromium-mv3", [`--host-resolver-rules=MAP grok.com 127.0.0.1:${gk.port}`, "--ignore-certificate-errors"]);
const pg = await br.newPage(); await pg.setViewport({ width: 1100, height: 1000 }); const err = []; B.erreursPage(pg, err);
pg.on("dialog", (d) => d.accept());
const ev = (f, ...a) => pg.evaluate(f, ...a);
const IAS = [["Démo IA 1", "ia1", "textarea#entree", "button#envoyer", "grok"], ["Démo IA 2", "ia2", "div#editor", "button#envoyer", "gemini"], ["Démo IA 3", "ia3", "textarea#entree", "", "claude"]];
const ID = { ia1: "demo-ia-1", ia2: "demo-ia-2", ia3: "demo-ia-3" };
const brouillon = async (tour, cid) => { await pg.bringToFront(); return ev((t, c) => { const x = Conference.etat().tours[t].brouillons.find((b) => b.compteId === c); return x ? { id: x.id, etat: x.etat, texte: x.texte, rep: x.reponse && x.reponse.texte, msg: x.message, partiel: x.partiel } : null; }, tour, cid); };
const attendre = (tour, cid, etat, ms = 40000) => pg.waitForFunction((t, c, e) => { const x = Conference.etat().tours[t].brouillons.find((b) => b.compteId === c); return x && x.etat === e; }, { polling: 250, timeout: ms }, tour, cid, etat).then(() => true).catch(async () => { console.log("   état réel :", JSON.stringify(await brouillon(tour, cid))); return false; });
const participants = (ids) => ev((ids) => { Comptes.tous().forEach((c) => Comptes.maj(c.id, { participe: ids.includes(c.id) })); Conference.rendreChoix(); }, ids);
const poser = async (q) => { await pg.bringToFront(); const n = await ev(() => Conference.etat().tours.length); await pg.click("#q", { clickCount: 3 }); await pg.type("#q", q); await pg.click("#barre button[type=submit]"); await pg.waitForFunction((n) => Conference.etat().tours.length > n && document.querySelector(".cf-carte"), { polling: 250, timeout: 15000 }, n); await wait(200); };
const envoyerClic = async (tour, cid) => { await pg.bringToFront(); const b = await brouillon(tour, cid); await pg.click(`[data-cx-act=envoyer][data-cx-id=${b.id}]`); };
const nbRecus = () => recus.length;
const demo = () => ev(() => { if (!document.querySelector(".demo-bandeau")) { const d = document.createElement("div"); d.className = "demo-bandeau"; d.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:99999;background:#3a2a00;color:#ffd666;padding:6px 10px;font:13px sans-serif;text-align:center"; d.textContent = "CAPTURE DE DÉMONSTRATION — fausses IA locales (« Démo IA 1, 2, 3 »), aucune vraie IA n'a été contactée, aucune vraie donnée."; document.body.prepend(d); } });
const apres = async (f) => { await f(); await wait(300); };

try {
  // ------------------------------------------------------------- démarrage et pont
  await pg.goto(pc.url, { waitUntil: "networkidle0" }); await wait(1200);
  // v4 : la conférence est FACULTATIVE et coupée par défaut ; ce test l'active comme le ferait l'utilisateur (Réglages → Fonctions facultatives)
  await pg.evaluate(() => { localStorage.setItem("eai4-conference", "1"); appliquerConference(); });
  ok("pont : extension MV3 détectée depuis la page de l'appli (postMessage via 127.0.0.1)", (await ev(() => Pont.mode)) === "postmessage" && (await ev(() => Pont.info.plateforme)) === "mv3");
  ok("version de l'appli " + B.VERSION + " et titre v4", (await pg.title()) === "elephantAI v4" && (await ev(() => VERSION_APPLI)) === B.VERSION);
  ok("identité visuelle v2.1 gardée : logo animé + #05070c", (await pg.$("#logoVideo")) !== null && (await ev(() => getComputedStyle(document.body).backgroundColor)) === "rgb(5, 7, 12)");
  // Cortex fictive en mode vierge (aucune donnée personnelle)
  await pg.click("#btnVierge"); await pg.waitForSelector("#vP1", { visible: true, timeout: 15000 }); await pg.type("#vP1", "phrase-de-test-v3"); await pg.type("#vP2", "phrase-de-test-v3");
  const fich = fs.readdirSync(B.RACINE + "/tests/data").filter((f) => f.endsWith(".jsonl")).map((f) => B.RACINE + "/tests/data/" + f);
  await (await pg.$("#vFichiers")).uploadFile(...fich); await wait(300); await pg.click("#vCreer");
  await pg.waitForFunction(() => !document.querySelector("#v-recherche").hidden, { polling: 250, timeout: 60000 }).catch(async (e) => { console.log("   journal import :", await ev(() => document.querySelector("#vJournal").textContent + " | vue : " + [...document.querySelectorAll(".vue")].filter((s) => !s.hidden).map((s) => s.id))); throw e; }); await wait(500);
  ok("Cortex fictive (4 IA d'exemple) ouverte en mode vierge", (await ev(() => IAS.length)) >= 3, await ev(() => IAS.length));
  ok("mode Recherche inchangé : une recherche trouve des résultats (v2.1)", await (async () => { await pg.type("#q", "randonnée"); await pg.click("#barre button[type=submit]"); await pg.waitForSelector("#res .res", { polling: 250, timeout: 15000 }); const n = (await pg.$$("#res .res")).length; return n >= 1 || console.log("   résultats:", n); })());
  await ev(() => { $("#q").value = ""; });

  // ------------------------------------------------------------- Mes comptes
  await pg.click("#onglets button[data-v=comptes]"); await wait(300);
  const lignes = await pg.$$eval("#cptListe .cpt", (d) => d.map((x) => x.querySelector("b").textContent));
  ok("Mes comptes : liste de départ (Gemini, Grok, Mistral, Claude, ChatGPT, DeepSeek, Perplexity, Copilot, UIA)", ["Gemini", "Grok", "Mistral (Le Chat)", "Claude", "ChatGPT", "DeepSeek", "Perplexity", "Copilot", "UIA (locale)"].every((n) => lignes.includes(n)), lignes.join("|"));
  ok("UIA : case locale prête et vide (mode local, adresse vide)", await ev(() => { const u = Comptes.get("uia"); return u.uia.mode === "local" && u.uia.base === "" && u.transport === "uia"; }));
  ok("aucun champ mot de passe de compte (seul le jeton UIA facultatif existe, en mémoire de session)", (await pg.$$eval("#v-comptes input[type=password]", (d) => d.map((x) => x.dataset.cptChamp))).every((x) => x === "uia-jeton") && !/passw|motdepasse|mot_de_passe/i.test(await ev(() => localStorage.getItem("eai3-comptes"))));
  for (const [nom, ia, inp, snd, cx] of IAS) {
    await pg.type("#formAjout [name=nom]", nom); await pg.type("#formAjout [name=adresse]", `http://localhost:${F}/${ia}/`); await pg.type("#formAjout [name=cortex]", cx);
    await pg.type("#formAjout [name=input]", inp); if (snd) await pg.type("#formAjout [name=send]", snd);
    await pg.type("#formAjout [name=response]", ".assistant-msg"); await pg.type("#formAjout [name=stop]", "button.stop");
    await pg.click("#formAjout button[type=submit]"); await wait(150);
  }
  ok("Ajouter une IA : 3 fausses IA ajoutées (nom + adresse + sélecteurs)", (await ev(() => Comptes.tous().filter((c) => !c.builtin).length)) === 3);
  ok("Ajouter une IA : refus d'une adresse invalide / sans sélecteur", await ev(() => !Comptes.ajouter({ label: "X", url: "pas une url", input: "a", response: "b" }).ok && !Comptes.ajouter({ label: "Y", url: "http://a.b", input: "", response: "" }).ok));
  for (const ia of ["ia1", "ia2", "ia3"]) { await pg.click(`[data-cx-act=verifier][data-cx-id=${ID[ia]}]`); await pg.waitForFunction((i) => Comptes.get(i).etat !== "inconnu", { polling: 250, timeout: 30000 }, ID[ia]); }
  ok("vérification de session : 3 fausses IA « connecté » (extension réelle, injection à la demande)", await ev(() => ["demo-ia-1", "demo-ia-2", "demo-ia-3"].every((i) => Comptes.get(i).etat === "connecte")), await ev(() => JSON.stringify(Comptes.tous().filter((c) => !c.builtin).map((c) => c.etat + ":" + c.etat_raison))));
  await demo(); await pg.screenshot({ path: SHOTS + "/2-mes-comptes.png", fullPage: false });

  // ------------------------------------------------------------- Conférence 1 : validation obligatoire
  await pg.click("#modeBascule [data-mode=conference]"); await wait(200);
  ok("barre : bouton Préparer, placeholder « Conférence », mode retenu", (await pg.$eval("#barre button[type=submit]", (e) => e.textContent)) === "Préparer" && /Pose UNE question/.test(await pg.$eval("#q", (e) => e.placeholder)) && !(await pg.$eval("#v-conference", (e) => e.hidden)));
  await ev(() => { Conference.config.stable_ms = 700; Conference.config.poll_ms = 300; Conference.config.relais_poll_ms = 500; });
  await participants([ID.ia1, ID.ia2, ID.ia3]);
  const Q = "Quelles précautions pour une randonnée en forêt au printemps ?";
  await poser(Q);
  const cartes = await pg.$$eval(".cf-carte[data-etat=a_valider] .cf-texte", (d) => d.map((x) => x.value));
  ok("3 messages préparés, texte exact de la question, état « À valider »", cartes.length === 3 && cartes.every((c) => c === Q), JSON.stringify(cartes));
  ok("RIEN n'est parti avant la validation (les fausses IA n'ont rien reçu)", nbRecus() === 0);
  await demo(); await pg.screenshot({ path: SHOTS + "/1-validation-envoi.png" });
  // contournements : appli puis extension
  const r1 = await ev(async () => { const e = Conference.etat(), t = e.tours[0], b = t.brouillons[0]; return Conference.envoyer(t, b); });
  ok("garde de l'appli : envoyer() sans validation → NON_VALIDE", r1.code === "NON_VALIDE" && nbRecus() === 0, JSON.stringify(r1));
  const cfg1 = await ev(() => Comptes.pourExt(Comptes.get("demo-ia-1")));
  const x1 = await ev((c) => Pont.appel("envoyer", { site: "demo-ia-1", texte: "intrus", cfg: c }), cfg1);
  const x2 = await ev((c) => Pont.appel("envoyer", { site: "demo-ia-1", texte: "intrus", cfg: c, jeton: "faux" }), cfg1);
  const v0 = await ev(() => Pont.appel("valider", { site: "demo-ia-1", texte: "texte A", geste: false }));
  const vA = await ev(() => Pont.appel("valider", { site: "demo-ia-1", texte: "texte A", geste: true }));
  const x3 = await ev((c, j) => Pont.appel("envoyer", { site: "demo-ia-1", texte: "texte B", cfg: c, jeton: j }), cfg1, vA.jeton);
  const x4 = await ev((c, j) => Pont.appel("envoyer", { site: "demo-ia-1", texte: "texte A", cfg: c, jeton: j }), cfg1, vA.jeton);
  ok("garde de l'extension : sans jeton, jeton faux, geste non humain, texte modifié, jeton déjà utilisé/détruit → tous refusés", x1.code === "NON_VALIDE" && x2.code === "NON_VALIDE" && v0.code === "GESTE_REQUIS" && x3.code === "TEXTE_MODIFIE" && x4.code === "NON_VALIDE" && nbRecus() === 0, [x1.code, x2.code, v0.code, x3.code, x4.code, nbRecus()].join());
  // édition + annulation + envoi individuel
  await pg.$eval(`[data-cf-texte]`, () => 0); const b3 = await brouillon(0, ID.ia3);
  await pg.focus(`[data-cf-texte=${b3.id}]`); await pg.keyboard.down("Control"); await pg.keyboard.press("End"); await pg.keyboard.up("Control"); await pg.keyboard.type(" (relu)");
  const t3 = await brouillon(0, ID.ia3); ok("le texte est modifiable avant validation, et c'est ce texte exact qui sera retenu", t3.texte === Q + " (relu)");
  await pg.click(`[data-cx-act=annuler][data-cx-id=${b3.id}]`); await wait(300);
  ok("Annuler : état « Annulé », rien reçu par la fausse IA 3", (await brouillon(0, ID.ia3)).etat === "annule" && nbRecus() === 0);
  await envoyerClic(0, ID.ia1); await envoyerClic(0, ID.ia2);
  ok("après les 2 clics Envoyer : réponses reçues", (await attendre(0, ID.ia1, "recue")) && (await attendre(0, ID.ia2, "recue")));
  const rc = recus.map((r) => r.ia + ":" + r.texte);
  ok("les fausses IA ont reçu EXACTEMENT le texte validé, à ia1 et ia2 seulement (pas ia3 annulée)", recus.length === 2 && recus.every((r) => r.texte === Q) && recus.map((r) => r.ia).sort().join() === "ia1,ia2", rc.join(" | "));
  const rep1 = await brouillon(0, ID.ia1), rep2 = await brouillon(0, ID.ia2);
  ok("réponses lues mot pour mot (aucune modification), y compris sauts de ligne", rep1.rep === REP.ia1 && rep2.rep === REP.ia2, JSON.stringify([rep1.rep, rep2.rep]));
  await pg.waitForSelector(".cf-analyse", { polling: 250, timeout: 15000 });
  const an = await ev(() => Conference.etat().tours[0].analyse);
  ok("trompe : contradiction repérée entre les 2 réponses (« n'est pas recommandé » / « est recommandé » ; 2 litres / 1 litre)", an.contradictions.length >= 1 && an.contradictions[0].phrases.length === 2, JSON.stringify(an.contradictions).slice(0, 200));
  ok("trompe : accord + priorités avec raisons", an.accords.length >= 1 && an.priorites.length === 2 && an.priorites.every((p) => p.raisons.length), JSON.stringify(an.priorites));
  ok("trompe : cherche dans Cortex ce que chaque IA a déjà dit, avec les DATES (20/05/2026 dans l'exemple)", an.parIA.some((p) => p.cortex && p.cortex.n > 0 && p.cortex.recents[0].date.match(/^\d\d\/\d\d\/\d{4}$/)), JSON.stringify(an.parIA.map((p) => p.cortex && [p.cortex.n, p.cortex.recents[0] && p.cortex.recents[0].date])));
  ok("trompe : ce que l'utilisateur avait déjà dit (messages user) avec dates", an.moi && an.moi.n > 0 && !!an.moi.recents[0].date);
  ok("trompe : l'analyse affichée a des liens vers les fils Cortex (data-fil)", (await pg.$$(".cf-analyse [data-fil]")).length >= 1);
  await demo(); await pg.screenshot({ path: SHOTS + "/3-conference-analyse.png", fullPage: true });

  // ------------------------------------------------------------- « les faire réagir »
  const avant = nbRecus();
  await pg.click("[data-cx-act=reagir]"); await pg.waitForSelector("[data-tour='2'] .cf-carte[data-etat=a_valider]");
  const r2a = await brouillon(1, ID.ia1), r2b = await brouillon(1, ID.ia2);
  ok("« Les faire réagir » : 2 messages à valider, chacun contient la réponse de l'AUTRE (pas la sienne), mot pour mot", r2a.texte.includes(REP.ia2) && !r2a.texte.includes(REP.ia1) && r2b.texte.includes(REP.ia1) && !r2b.texte.includes(REP.ia2));
  ok("« Les faire réagir » : rien n'est parti avant validation", nbRecus() === avant);
  await pg.click("[data-cx-act=tout-envoyer]");
  ok("tour 2 : réponses de réaction reçues après validation (Tout envoyer, textes visibles avant)", (await attendre(1, ID.ia1, "recue")) && (await attendre(1, ID.ia2, "recue")) && nbRecus() === avant + 2);
  ok("tour 2 : réponse de réaction mot pour mot", /^Réaction de Démo IA 1 : j'ai lu les avis des autres IA \(\d+ caractères reçus\)\.$/.test((await brouillon(1, ID.ia1)).rep));

  // ------------------------------------------------------------- session expirée
  await fetch(`http://localhost:${F}/__connecter?ia=ia2&v=0`); await wait(900);
  await poser("Deuxième question pour tester la session expirée.");
  const n0 = nbRecus();
  await envoyerClic(2, ID.ia2);
  ok("session expirée : alerte « Session à rouvrir », RIEN envoyé", (await attendre(2, ID.ia2, "session_expiree")) && nbRecus() === n0);
  ok("session expirée : le compte passe à « à reconnecter » dans Mes comptes", await ev(() => Comptes.get("demo-ia-2").etat === "a_reconnecter"));
  ok("session expirée : message clair affiché", /Rien n'a été envoyé|rien n'a été envoyé/.test((await brouillon(2, ID.ia2)).msg), (await brouillon(2, ID.ia2)).msg);
  await demo(); await pg.screenshot({ path: SHOTS + "/4-session-expiree.png", fullPage: true });
  // expiration EN PLEINE réponse (ia1 lente)
  await fetch(`http://localhost:${F}/__lent?ms=6000`);
  await envoyerClic(2, ID.ia1);
  await pg.waitForFunction(() => { const b = Conference.etat().tours[2].brouillons.find((x) => x.compteId === "demo-ia-1"); return b && b.etat === "attente"; }, { polling: 250, timeout: 20000 });
  await wait(1200); await fetch(`http://localhost:${F}/__connecter?ia=ia1&v=0`);
  ok("session expirée EN PLEINE conférence : détectée pendant la réponse, état « session à rouvrir »", await attendre(2, ID.ia1, "session_expiree", 30000));
  ok("…le début de réponse lu est conservé à part (jamais présenté comme réponse complète)", (await brouillon(2, ID.ia1)).partiel !== undefined && (await brouillon(2, ID.ia1)).rep === null);
  await fetch(`http://localhost:${F}/__reset`);
  await pg.click(`[data-cx-act=annuler][data-cx-id=${(await brouillon(2, ID.ia3)).id}]`); await wait(300);

  // ------------------------------------------------------------- journal
  const jsonl = await ev(() => Conference.exporterTexte());
  const L = jsonl.trim().split("\n").map((l) => JSON.parse(l));
  const ent = L[0], msgs = L.slice(1), types = msgs.map((m) => m.evenement);
  ok("journal : entête au format pivot v2 (source_ai=conference, conv_id, dates Paris)", ent.type === "entete" && ent.source_ai === "conference" && /^conf-/.test(ent.conv_id) && /\+0[12]:00$/.test(ent.date_debut), JSON.stringify(ent));
  ok("journal : événements question, envoi_valide, envoi, envoi_annule, reponse, analyse, session_expiree, info", ["question", "envoi_valide", "envoi", "envoi_annule", "reponse", "analyse", "session_expiree", "info"].every((t) => types.includes(t)), [...new Set(types)].join());
  ok("journal : ordre continu, sha256 correct, rôles user/assistant", msgs.every((m, i) => m.ordre === i && ["user", "assistant"].includes(m.role)) && (await ev(async (m) => { for (const x of m) if (x.sha256 !== (await Journal.sha(x.raw_text))) return false; return true; }, msgs)));
  ok("journal : texte envoyé = texte exact validé ; réponse = verbatim", msgs.filter((m) => m.evenement === "envoi" && m.extra === undefined).some((m) => m.raw_text === Q && m.auteur === "Moi → Démo IA 1") && msgs.some((m) => m.evenement === "reponse" && m.raw_text === REP.ia2 && m.auteur === "Démo IA 2"));
  ok("journal : aucun message « envoyé » pour la fausse IA 3 (annulée)", !msgs.some((m) => m.evenement === "envoi" && m.destinataire === ID.ia3));
  await wait(600);
  const fdisque = path.join(pc.donnees, "journal-conference", ent.conv_id + ".jsonl");
  ok("journal : copie append-only écrite sur disque par le serveur local PC", fs.existsSync(fdisque) && fs.readFileSync(fdisque, "utf8").trim().split("\n").length === L.length, fs.existsSync(fdisque) ? fs.readFileSync(fdisque, "utf8").trim().split("\n").length + " vs " + L.length : "absent");
  fs.writeFileSync(tmp + "/journal-conf-1.jsonl", jsonl);
  // importable dans le Cortex : outil Python (dossier de données de TEST, pas le vrai) + relecture par eai2
  const dsrc = tmp + "/cortex-test"; fs.mkdirSync(dsrc, { recursive: true });
  const sortie = execFileSync("python3", [B.RACINE + "/outils/importer_journal_conference.py", tmp + "/journal-conf-1.jsonl"], { env: { ...process.env, ELEPHANTAI_V2_DONNEES: dsrc, PYTHONDONTWRITEBYTECODE: "1" } }).toString();
  const lu = execFileSync("python3", ["-c", `import sys,glob;sys.path.insert(0,"${B.RACINE}/core");import eai2;f=glob.glob("${dsrc}/source/conference/*.jsonl")[0];e,m=eai2.lire_pivot(__import__("pathlib").Path(f));print(e["source_ai"],len(m))`], { env: { ...process.env, ELEPHANTAI_V2_DONNEES: dsrc, PYTHONDONTWRITEBYTECODE: "1" } }).toString().trim();
  ok("journal : importable dans le dossier source de Cortex (outil Python, dossier de test) et relu par eai2.lire_pivot", /^OK/.test(sortie) && lu === `conference ${msgs.length}`, sortie + lu);
  const reimport = execFileSync("python3", [B.RACINE + "/outils/importer_journal_conference.py", tmp + "/journal-conf-1.jsonl"], { env: { ...process.env, ELEPHANTAI_V2_DONNEES: dsrc, PYTHONDONTWRITEBYTECODE: "1" } }).toString();
  ok("journal : réimporter deux fois n'ajoute rien (append-only)", /DÉJÀ/.test(reimport), reimport);

  // ------------------------------------------------------------- Conférence 2 : limite de compte gratuit
  await pg.click("[data-cx-act=nouvelle-conf]");
  await fetch(`http://localhost:${F}/__mode?ia=ia3&m=limite`);
  await participants([ID.ia1, ID.ia3]);
  await poser("Question pour tester la limite du compte gratuit.");
  const n1 = nbRecus();
  await envoyerClic(0, ID.ia3); await envoyerClic(0, ID.ia1);
  ok("limite de compte gratuit : message clair, état « Limite du compte », rien envoyé à cette IA", (await attendre(0, ID.ia3, "limite")) && /limite|limit/i.test((await brouillon(0, ID.ia3)).msg) && /Rien n'a été envoyé/.test((await brouillon(0, ID.ia3)).msg), JSON.stringify(await brouillon(0, ID.ia3)));
  ok("limite : l'autre IA répond normalement (rien n'est bloqué)", (await attendre(0, ID.ia1, "recue")) && nbRecus() === n1 + 1);
  ok("limite : journalisée", (await ev(() => Conference.exporterTexte())).includes('"evenement":"limite"'));
  await fetch(`http://localhost:${F}/__reset`);

  // ------------------------------------------------------------- Conférence 3 : Entrée (ia3) + configuration INTÉGRÉE (grok, injection statique)
  await pg.click("[data-cx-act=nouvelle-conf]");
  await participants([ID.ia3, "grok"]);
  await poser("Question pour la touche Entrée et la page Grok intégrée.");
  const n2 = nbRecus(); await envoyerClic(0, ID.ia3); await envoyerClic(0, "grok");
  ok("IA sans bouton Envoyer : envoi par la touche Entrée, réponse lue", (await attendre(0, ID.ia3, "recue")) && (await brouillon(0, ID.ia3)).rep === REP.ia3);
  ok("IA intégrée « Grok » (content script déclaré dans le manifeste, sélecteurs du registre, page https fausse) : envoi + réponse", (await attendre(0, "grok", "recue")) && (await brouillon(0, "grok")).rep === REP_GROK && nbRecus() === n2 + 2, JSON.stringify(await brouillon(0, "grok")));

  // ------------------------------------------------------------- Conférence 4 : mode automatique plafonné
  await pg.click("[data-cx-act=nouvelle-conf]");
  await participants([ID.ia1, ID.ia2]);
  await poser("Question pour le mode automatique plafonné.");
  await envoyerClic(0, ID.ia1); await envoyerClic(0, ID.ia2);
  await attendre(0, ID.ia1, "recue"); await attendre(0, ID.ia2, "recue"); await pg.waitForSelector("details.cf-auto");
  const n3 = nbRecus();
  ok("mode automatique : désactivé par défaut (aucun message n'est parti seul)", (await ev(() => Conference.etat().auto.actif)) === false && (await ev(() => Conference.etat().tours.length)) === 1);
  await pg.$eval("details.cf-auto", (d) => (d.open = true)); await pg.$eval("#cfAutoN", (e) => (e.value = "1")); await pg.click("[data-cx-act=auto-go]");
  await pg.waitForFunction(() => Conference.etat().tours.length === 2 && Conference.etat().tours[1].brouillons.every((b) => b.etat === "recue"), { polling: 250, timeout: 40000 });
  await wait(1500);
  ok("mode automatique : plafond de 1 tour respecté (exactement 2 messages de plus, puis arrêt)", nbRecus() === n3 + 2 && (await ev(() => Conference.etat().tours.length)) === 2 && (await ev(() => Conference.etat().auto.actif)) === false, `recus +${nbRecus() - n3}`);
  ok("mode automatique : chaque message est journalisé comme « auto »", (await ev(() => Conference.exporterTexte())).includes('"via":"auto"'));
  const lot = await ev(() => Pont.appel("autoriser_lot", { max: 1, sites: ["demo-ia-3"], minutes: 5, geste: true }));
  const cfg3 = await ev(() => Comptes.pourExt(Comptes.get("demo-ia-3")));
  const l1 = await ev((c, l) => Pont.appel("envoyer", { site: "demo-ia-3", texte: "[test plafond 1]", cfg: c, lot: l }), cfg3, lot.lot);
  const l2 = await ev((c, l) => Pont.appel("envoyer", { site: "demo-ia-3", texte: "[test plafond 2]", cfg: c, lot: l }), cfg3, lot.lot);
  const l3 = await ev((c, l) => Pont.appel("envoyer", { site: "demo-ia-1", texte: "[hors lot]", cfg: Comptes.pourExt(Comptes.get("demo-ia-1")), lot: l }), cfg3, lot.lot);
  const l4 = await ev(() => Pont.appel("autoriser_lot", { max: 1, geste: false }));
  ok("extension : plafond du lot appliqué côté extension (1er passe, 2e PLAFOND_ATTEINT, destinataire hors lot refusé, activation sans geste refusée)", l1.ok && l2.code === "PLAFOND_ATTEINT" && l3.code === "NON_VALIDE" && l4.code === "GESTE_REQUIS", [l1.code, l2.code, l3.code, l4.code].join());

  // ------------------------------------------------------------- Conférence 5 : copier-coller assisté + relais Agent
  await pg.click("[data-cx-act=nouvelle-conf]");
  await ev(() => { Comptes.maj("demo-ia-1", { transport: "manuel" }); Comptes.maj("demo-ia-2", { transport: "relais" }); });
  await participants([ID.ia1, ID.ia2]);
  await poser("Question pour le copier-coller et le relais.");
  const n4 = nbRecus();
  await envoyerClic(0, ID.ia1); await envoyerClic(0, ID.ia2);
  ok("copier-coller assisté : en attente de la réponse collée (rien ne passe par l'extension)", (await attendre(0, ID.ia1, "attente_manuel")) && nbRecus() === n4);
  const b1 = await brouillon(0, ID.ia1); await pg.type(`[data-cf-colle=${b1.id}]`, "Réponse collée à la main par l'utilisateur.\nDeuxième ligne."); await pg.click(`[data-cx-act=collee][data-cx-id=${b1.id}]`);
  ok("copier-coller assisté : la réponse collée est gardée telle quelle", (await attendre(0, ID.ia1, "recue")) && (await brouillon(0, ID.ia1)).rep === "Réponse collée à la main par l'utilisateur.\nDeuxième ligne.");
  await attendre(0, ID.ia2, "attente_manuel");
  const dem = fs.readdirSync(pc.donnees + "/relais/demandes");
  ok("relais Agent : demande déposée en fichier (id, texte exact, destinataire)", dem.length === 1 && JSON.parse(fs.readFileSync(pc.donnees + "/relais/demandes/" + dem[0], "utf8")).texte === "Question pour le copier-coller et le relais.");
  fs.writeFileSync(pc.donnees + "/relais/reponses/" + dem[0], JSON.stringify({ id: dem[0].replace(".json", ""), texte: "Réponse déposée par Agent (fichier).", ts_paris: "2026-12-02T14:00:00+01:00" }));
  ok("relais Agent : la réponse déposée en fichier apparaît toute seule dans la conférence", (await attendre(0, ID.ia2, "recue", 20000)) && (await brouillon(0, ID.ia2)).rep === "Réponse déposée par Agent (fichier).");
  const suspect = await fetch(pc.url + "api/relais/reponse?id=../../etc/passwd"); ok("serveur local : identifiant de relais piégé refusé (400)", suspect.status === 400);
  const cross = await fetch(pc.url + "api/journal", { method: "POST", headers: { Origin: "https://evil.example", "Content-Type": "application/json" }, body: "{}" }); ok("serveur local : requête venant d'un autre site web refusée (403)", cross.status === 403);

  // ------------------------------------------------------------- Conférence 6 : UIA (adaptateur)
  const uiaPort = await B.portLibre();
  const uia = spawn("python3", [B.RACINE + "/uia/uia_exemple_serveur.py", "--port", String(uiaPort)], { env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" }, stdio: "ignore" }); await wait(800);
  await pg.click("[data-cx-act=nouvelle-conf]");
  await participants(["uia"]);
  await poser("Question pour UIA, case vide.");
  await envoyerClic(0, "uia");
  ok("UIA : case vide → message clair « pas encore branchée », rien de parti", (await attendre(0, "uia", "erreur")) && /pas encore branchée/.test((await brouillon(0, "uia")).msg), JSON.stringify(await brouillon(0, "uia")));
  await pg.click("#onglets button[data-v=comptes]");
  await pg.select("[data-cpt=uia] [data-cpt-champ=uia-mode]", "distant"); await pg.$eval("[data-cpt=uia] [data-cpt-champ=uia-base]", (e, v) => { e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); }, "http://exemple.invalid:1");
  const refus = await ev(() => UiaAdaptateur.etat(Comptes.get("uia").uia)); ok("UIA : mode distant en http:// non local refusé (https obligatoire)", refus.code === "UIA_ADRESSE", JSON.stringify(refus));
  await pg.select("[data-cpt=uia] [data-cpt-champ=uia-mode]", "local"); await pg.$eval("[data-cpt=uia] [data-cpt-champ=uia-base]", (e, v) => { e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); }, `http://127.0.0.1:${uiaPort}`);
  await pg.click("[data-cx-act=verifier][data-cx-id=uia]"); await pg.waitForFunction(() => Comptes.get("uia").etat === "connecte", { polling: 250, timeout: 10000 });
  ok("UIA locale : « Tester » → connecté (serveur d'exemple, CORS inclus)", true);
  await pg.click("#modeBascule [data-mode=conference]"); await pg.click("[data-cx-act=nouvelle-conf]"); await participants(["uia"]); await poser("Question pour UIA branchée.");
  await envoyerClic(0, "uia");
  ok("UIA locale : message validé envoyé, réponse reçue mot pour mot", (await attendre(0, "uia", "recue")) && /^\[EXEMPLE\] UIA a bien reçu \d+ caractères \(tour 1\)\.$/.test((await brouillon(0, "uia")).rep), JSON.stringify(await brouillon(0, "uia")));
  uia.kill();
  ok("aucune erreur JavaScript non gérée dans l'appli pendant tout le test", err.length === 0, err.join(" | "));
} catch (e) { ok("exécution du test sans exception", false, e.stack || e); }
finally { fs.writeFileSync(tmp + "/dernier-etat.txt", "ok"); await br.close().catch(() => {}); pc.arreter(); fk.srv.close(); gk.srv.close(); }
process.exit(B.resume("test-chromium-mv3") ? 1 : 0);

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v4 — CONFÉRENCE (module EXPÉRIMENTAL, désactivé par défaut) : la barre de l'accueil devient une barre de chat. L'utilisateur est le chef :
//  1. il écrit UNE question et coche les IA ;  2. l'appli prépare un message par IA et le MONTRE (texte exact, destinataire) ;
//  3. rien ne part sans son clic « Envoyer » (ou, s'il le décide lui-même, un mode automatique plafonné) ;
//  4. les réponses arrivent mot pour mot ;  5. la trompe analyse ;  6. « Les faire réagir » prépare le tour suivant, à valider aussi.
"use strict";
const Conference = (() => {
  const E = (s) => document.querySelector(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const config = { stable_ms: EAI_SITES.COMMUN.stable_ms, delai_max_ms: EAI_SITES.COMMUN.delai_max_ms, poll_ms: 900, relais_poll_ms: 3000 };
  let conv = null, tours = [], uid = 0, mode = "recherche";
  let auto = { actif: false, max: 0, reste: 0, lot: null, stop: false };
  const TERMINAUX = ["recue", "erreur", "session_expiree", "limite", "annule", "abandon"];
  const LIB = { a_valider: "À valider", envoi: "Envoi…", attente: "Réponse en cours…", attente_manuel: "À toi : colle la réponse", recue: "Réponse reçue", erreur: "Erreur", session_expiree: "Session à rouvrir", limite: "Limite du compte", annule: "Annulé", abandon: "Abandonné" };

  const participants = () => Comptes.tous().filter((c) => c.participe);
  const trans = (c) => Comptes.transport(c);
  const tourActuel = () => tours[tours.length - 1];
  const cherche = (id) => { for (const t of tours) { const b = t.brouillons.find((x) => x.id === id); if (b) return [t, b]; } return [null, null]; };
  const heure = () => new Date().toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", second: "2-digit" });

  // ---------------------------------------------------------------- modes de la barre
  function setMode(m, silencieux = false) {
    mode = m; localStorage.setItem("eai4-mode", m);
    document.body.classList.toggle("mode-conf", m === "conference");
    document.querySelectorAll("#modeBascule .seg").forEach((b) => { const on = b.dataset.mode === m; b.classList.toggle("actif", on); b.setAttribute("aria-pressed", String(on)); });
    E("#q").placeholder = m === "conference" ? "Pose UNE question à toutes les IA cochées…" : "Chercher dans toutes tes IA…";
    E("#barre button[type=submit]").textContent = m === "conference" ? "Préparer" : "Chercher";
    E("#blocConf").hidden = m !== "conference"; E("#blocOptions").hidden = m === "conference";
    if (m === "conference") { rendreChoix(); rendreFil(); if (!silencieux) montrer("conference"); } else if (!silencieux) onglet("recherche");
  }
  function rendreChoix() {
    const z = E("#cfChoix"); if (!z) return;
    z.innerHTML = Comptes.tous().map((c) => `<label class="chip"><input type="checkbox" data-cf-part="${esc(c.id)}"${c.participe ? " checked" : ""}><span><i class="pt ${c.etat === "connecte" ? "ok" : c.etat === "a_reconnecter" ? "ko" : "inc"}"></i> ${esc(c.label)}</span></label>`).join("");
    const n = participants().length, pont = Pont.mode === "aucun" ? "sans extension : copier-coller assisté" : "extension reliée (" + (Pont.info ? Pont.info.plateforme : "") + ")";
    E("#cfPont").textContent = n + " IA cochée" + (n > 1 ? "s" : "") + " · " + pont;
  }

  // ---------------------------------------------------------------- préparation (rien ne part ici)
  async function preparer(question) {
    question = String(question || "").trim(); if (!question) return null;
    const ps = participants(); if (!ps.length) { toast("Coche au moins une IA (en haut, « Qui participe »)."); return null; }
    if (!conv) { conv = (await Journal.creer(question.slice(0, 60))).conv_id; tours = []; auto = { actif: false, max: 0, reste: 0, lot: null, stop: false }; }
    await Journal.ajouter(conv, { type: "question", role: "user", auteur: "Moi", texte: question, extra: { tour: tours.length + 1, destinataires: ps.map((c) => c.id) } });
    const t = { n: tours.length + 1, genre: "question", question, brouillons: ps.map((c) => nouveauBrouillon(c, question)), analyse: null };
    tours.push(t); E("#q").value = ""; montrer("conference"); rendreFil(); return t;
  }
  function nouveauBrouillon(c, texte, extra = {}) { return { id: "b" + ++uid, compteId: c.id, label: c.label, texte, etat: "a_valider", transport: trans(c), valide: null, reponse: null, message: "", ...extra }; }

  // ---------------------------------------------------------------- validation par l'utilisateur → envoi
  async function validerClic(ev, id) {
    const [t, b] = cherche(id); if (!b || b.etat !== "a_valider") return;
    if (!ev || !ev.isTrusted) return toast("Validation refusée : elle doit venir d'un clic de l'utilisateur.");
    const c = Comptes.get(b.compteId);
    b.valide = { ts: Journal.parisIso(), via: "clic" };
    if (b.transport === "manuel" || b.transport === "relais") { if (b.transport === "manuel") { copier(b.texte); } if (c.url) window.open(c.url, "_blank", "noopener"); } // dans le geste du clic
    return envoyer(t, b);
  }
  async function envoyer(t, b) {
    if (!b.valide || b.etat !== "a_valider") return { ok: false, code: "NON_VALIDE", message: "Pas de validation de l'utilisateur : rien n'est envoyé." };
    const c = Comptes.get(b.compteId); b.sha = await Journal.sha(b.texte); b.etat = "envoi"; rendreCarte(b);
    await Journal.ajouter(conv, { type: "envoi_valide", auteur: "elephantAI (journal)", texte: "Tu as validé l'envoi à " + b.label + " (" + b.valide.via + ", " + b.transport + ", sha256 " + b.sha.slice(0, 12) + "…).", extra: { tour: t.n, destinataire: b.compteId } });
    let r;
    try {
      if (b.transport === "extension") r = await viaExtension(t, b, c);
      else if (b.transport === "uia") r = await viaUia(t, b, c);
      else r = await viaMain(t, b, c);
    } catch (e) { r = { ok: false, code: "ERREUR", message: String(e.message || e) }; }
    await finEnvoi(t, b, c, r); return r;
  }

  async function confirmeEnvoi(t, b) {
    b.ts_envoi = Journal.parisIso();
    await Journal.ajouter(conv, { type: "envoi", role: "user", auteur: "Moi → " + b.label, texte: b.texte, extra: { tour: t.n, destinataire: b.compteId, transport: b.transport, via: b.valide.via, sha256_envoye: b.sha } });
  }
  async function viaExtension(t, b, c) {
    const site = c.id, cfg = c.builtin ? undefined : Comptes.pourExt(c);
    const cle = b.valide.via === "auto" ? { lot: auto.lot } : { ...(await Pont.appel("valider", { site, texte: b.texte, geste: true })) };
    if (b.valide.via !== "auto" && !cle.ok) return cle;
    const e = await Pont.appel("envoyer", { site, texte: b.texte, cfg, jeton: cle.jeton, lot: cle.lot, nouvelle: t.n === 1 && !b.continuer }, 90000);
    if (!e.ok) return e;
    await confirmeEnvoi(t, b); b.etat = "attente"; rendreCarte(b);
    return lireReponse(site, cfg, e.base || { n: 0, texte: "" }, b);
  }
  async function lireReponse(site, cfg, base, b) {
    const t0 = Date.now(); let dernier = "", depuis = Date.now(), erreurs = 0;
    while (Date.now() - t0 < config.delai_max_ms) {
      if (b.abandon) return { ok: false, code: "ABANDON", message: "Attente abandonnée par l'utilisateur.", partiel: dernier };
      await sleep(config.poll_ms);
      const p = await Pont.appel("photo", { site, cfg });
      if (!p || !p.ok) { if (++erreurs > 5) return { ok: false, code: (p && p.code) || "ERREUR", message: (p && p.message) || "La page de l'IA ne répond plus.", partiel: dernier }; continue; }
      if (p.session && p.session !== "connecte") return { ok: false, code: "SESSION_EXPIREE", message: "La session s'est fermée pendant la réponse (« " + p.session + " »).", partiel: dernier || p.texte };
      if (p.limite) return { ok: false, code: "LIMITE", message: "Limite du compte détectée : « " + p.limite + " ».", partiel: p.texte };
      if (!(p.n > base.n || (p.texte && p.texte !== base.texte))) continue;
      if (p.texte !== dernier) { dernier = p.texte; depuis = Date.now(); }
      if (!p.occupe && Date.now() - depuis >= config.stable_ms) return { ok: true, texte: p.texte };
    }
    return { ok: false, code: "DELAI", message: "Pas de réponse complète dans le délai (" + Math.round(config.delai_max_ms / 1000) + " s). Le début lu est gardé.", partiel: dernier };
  }
  async function viaUia(t, b, c) {
    await confirmeEnvoi(t, b); b.etat = "attente"; rendreCarte(b);
    const r = await UiaAdaptateur.envoyer(c.uia, b.texte, { id: b.id, ts_paris: b.ts_envoi, titre: conv, tour: t.n });
    return r && r.ok ? { ok: true, texte: String(r.reponse ?? "") } : r;
  }
  // copier-coller assisté (+ relais Agent en fichiers) : l'appli ne peut pas lire la page de l'IA, l'utilisateur rapporte la réponse.
  async function viaMain(t, b, c) {
    if (b.transport === "relais") {
      const dem = { id: conv + "-" + b.id, ia: b.compteId, label: b.label, texte: b.texte, tour: t.n, titre: conv, ts_paris: Journal.parisIso() };
      const ok = await fetch("/api/relais/demande", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dem) }).then((r) => r.ok).catch(() => false);
      if (!ok) telecharger("demande-" + dem.id + ".json", JSON.stringify(dem, null, 1), "application/json");
      b.message = ok ? "Demande déposée pour Agent (dossier relais). La réponse apparaîtra ici." : "Demande téléchargée (pas de serveur local) : donne ce fichier à Agent, puis colle la réponse ci-dessous.";
      b.relaisId = dem.id;
    } else b.message = "Texte copié. Colle-le dans la page de " + b.label + ", envoie-le, puis reviens coller la réponse ici.";
    await confirmeEnvoi(t, b); b.etat = "attente_manuel"; rendreCarte(b);
    const attente = new Promise((res) => { b._resoudre = res; });
    if (b.relaisId) sonderRelais(b); // la réponse déposée en fichier par Agent arrive toute seule
    return attente;
  }
  async function sonderRelais(b) {
    while (b.etat === "attente_manuel" && b.relaisId) {
      await sleep(config.relais_poll_ms);
      const r = await fetch("/api/relais/reponse?id=" + encodeURIComponent(b.relaisId)).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (r && r.ok && r.texte != null && b._resoudre) { const f = b._resoudre; b._resoudre = null; f({ ok: true, texte: String(r.texte) }); return; }
    }
  }
  function telecharger(nom, contenu, type) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([contenu], { type })); a.download = nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

  async function finEnvoi(t, b, c, r) {
    if (r && r.ok) {
      b.reponse = { texte: r.texte, ts: Journal.parisIso() }; b.etat = "recue";
      await Journal.ajouter(conv, { type: "reponse", auteur: b.label, texte: r.texte, extra: { tour: t.n, destinataire: b.compteId, transport: b.transport } });
      if (b.transport === "extension") Comptes.maj(c.id, { etat: "connecte", etat_ts: Date.now(), etat_raison: "réponse reçue" });
    } else {
      const code = (r && r.code) || "ERREUR", msg = (r && r.message) || "Erreur inconnue.";
      b.message = msg; b.partiel = r && r.partiel;
      b.etat = code === "SESSION_EXPIREE" ? "session_expiree" : code === "LIMITE" ? "limite" : code === "ABANDON" ? "abandon" : "erreur";
      if (code === "SESSION_EXPIREE") Comptes.maj(c.id, { etat: "a_reconnecter", etat_ts: Date.now(), etat_raison: msg });
      await Journal.ajouter(conv, { type: code === "SESSION_EXPIREE" ? "session_expiree" : code === "LIMITE" ? "limite" : "erreur", auteur: "elephantAI (journal)", texte: b.label + " : " + msg + (b.partiel ? "\n[début de réponse lu]\n" + b.partiel : ""), extra: { tour: t.n, destinataire: b.compteId, code } });
      if (auto.actif && ["SESSION_EXPIREE", "LIMITE", "PLAFOND_ATTEINT"].includes(code)) { auto.actif = false; auto.stop = true; toast("Mode automatique arrêté : " + msg, 5000); }
    }
    rendreCarte(b); rendreChoix(); await finDeTour(t);
  }

  async function annuler(id) {
    const [t, b] = cherche(id); if (!b || b.etat !== "a_valider") return;
    b.etat = "annule"; await Journal.ajouter(conv, { type: "envoi_annule", auteur: "elephantAI (journal)", texte: "Tu as annulé l'envoi à " + b.label + ". Rien n'est parti.", extra: { tour: t.n, destinataire: b.compteId } });
    rendreCarte(b); await finDeTour(t);
  }

  // ---------------------------------------------------------------- fin de tour : trompe
  async function finDeTour(t) {
    if (t.analyse || !t.brouillons.every((b) => TERMINAUX.includes(b.etat))) return;
    if (!t.brouillons.some((b) => b.etat === "recue")) { rendreFil(); return; }
    const reps = t.brouillons.filter((b) => b.etat !== "annule").map((b) => ({ compteId: b.compteId, label: b.label, texte: b.reponse ? b.reponse.texte : "" }));
    t.analyse = Trompe.analyser({ question: t.question, reponses: reps, comptes: Comptes.tous() });
    await Journal.ajouter(conv, { type: "analyse", auteur: "Trompe elephantAI", texte: Trompe.texte(t.analyse), extra: { tour: t.n, analyse: t.analyse } });
    rendreFil();
    if (auto.actif && !auto.stop && auto.reste > 0 && t === tourActuel()) await reagir(true);
    else if (auto.actif && auto.reste <= 0) { auto.actif = false; toast("Mode automatique : plafond de tours atteint, arrêt.", 4000); rendreFil(); }
  }

  // ---------------------------------------------------------------- « les faire réagir »
  function messageReaction(question, autres) {
    return "Contexte : l'utilisateur mène une conférence entre plusieurs IA. Sa question de départ était :\n« " + question + " »\n\nVoici les réponses des autres IA, mot pour mot :\n\n" +
      autres.map((a) => "— " + a.label + " :\n« " + a.texte + " »").join("\n\n") + "\n\nRéagis : points d'accord, désaccords, ce que tu corrigerais ou ajouterais. Réponds à l'utilisateur.";
  }
  async function reagir(viaAuto = false) {
    const t = tourActuel(); if (!t) return;
    const rec = t.brouillons.filter((b) => b.etat === "recue");
    if (rec.length < 2) return toast("Il faut au moins deux réponses pour les faire réagir.");
    const racine = tours[0].question;
    const nt = { n: tours.length + 1, genre: "reaction", question: racine, brouillons: rec.map((b) => nouveauBrouillon(Comptes.get(b.compteId), messageReaction(racine, rec.filter((x) => x !== b).map((x) => ({ label: x.label, texte: x.reponse.texte }))), { continuer: true })), analyse: null };
    tours.push(nt);
    await Journal.ajouter(conv, { type: "info", auteur: "elephantAI (journal)", texte: "Tour " + nt.n + " préparé : les réponses du tour " + t.n + " sont transmises les unes aux autres" + (viaAuto ? " (mode automatique, " + auto.reste + " tour(s) restant(s) avant celui-ci)." : ", à valider par l'utilisateur."), extra: { tour: nt.n } });
    rendreFil();
    if (viaAuto) {
      auto.reste -= 1;
      await Promise.all(nt.brouillons.map((b) => { if (auto.stop) return null; b.valide = { ts: Journal.parisIso(), via: "auto" }; return envoyer(nt, b); }));
    }
  }
  async function activerAuto(n) {
    n = Math.floor(Number(n)); if (!(n >= 1 && n <= 10)) return toast("Nombre de tours : entre 1 et 10.");
    const t = tourActuel(); if (!t || !t.analyse) return toast("Le mode automatique démarre après un premier tour validé par toi et analysé.");
    const ps = t.brouillons.filter((b) => b.etat === "recue");
    if (ps.some((b) => b.transport === "manuel" || b.transport === "relais")) return toast("Impossible en automatique : une IA est en copier-coller / relais.", 5000);
    if (!confirm("Mode automatique : les réactions partiront SANS ta validation, " + n + " tour(s) au maximum (" + n * ps.length + " messages). Tu peux arrêter à tout moment. Continuer ?")) return;
    const ext = ps.filter((b) => b.transport === "extension");
    if (ext.length) { const l = await Pont.appel("autoriser_lot", { max: n * ps.length, sites: ext.map((b) => b.compteId), minutes: 60, geste: true }); if (!l.ok) return toast(l.message || "Lot refusé.", 5000); auto.lot = l.lot; }
    auto = { actif: true, max: n, reste: n, lot: auto.lot, stop: false };
    await Journal.ajouter(conv, { type: "info", auteur: "elephantAI (journal)", texte: "Mode automatique activé par toi : " + n + " tour(s) maximum.", extra: { plafond: n } });
    await reagir(true);
  }
  function stopAuto() { auto.stop = true; auto.actif = false; toast("Mode automatique arrêté."); rendreFil(); }

  // ---------------------------------------------------------------- affichage
  const dest = (b) => `<b>À : ${esc(b.label)}</b> <span class="cpt-tr">${esc(b.transport === "manuel" ? "copier-coller" : b.transport === "relais" ? "relais Agent" : b.transport === "uia" ? "adaptateur UIA" : "extension")}</span>`;
  function carte(b) {
    const brut = `<div class="cf-tete">${dest(b)}<span class="cf-etat e-${b.etat}">${LIB[b.etat]}</span></div>`;
    if (b.etat === "a_valider") return `<div class="cf-carte" id="cf-b-${b.id}" data-etat="a_valider">${brut}
      <textarea class="cf-texte" data-cf-texte="${b.id}" rows="${Math.min(10, Math.max(3, b.texte.split("\n").length + 1))}" aria-label="Texte exact envoyé à ${esc(b.label)}">${esc(b.texte)}</textarea>
      <div class="actions"><button type="button" data-cx-act="envoyer" data-cx-id="${b.id}">Envoyer à ${esc(b.label)}</button><button type="button" class="secondaire" data-cx-act="annuler" data-cx-id="${b.id}">Annuler</button></div></div>`;
    let h = `<div class="cf-carte" id="cf-b-${b.id}" data-etat="${b.etat}">${brut}<div class="cf-envoye"><span class="meta">${["attente", "attente_manuel", "recue"].includes(b.etat) ? "Message envoyé :" : "Message validé (envoi non confirmé) :"}</span><pre class="texte">${esc(b.texte)}</pre></div>`;
    if (b.message) h += `<div class="${["erreur", "session_expiree", "limite"].includes(b.etat) ? "erreur" : "meta"}">${esc(b.message)}</div>`;
    if (b.etat === "attente_manuel") h += `<textarea class="cf-colle" data-cf-colle="${b.id}" rows="5" placeholder="Colle ici la réponse de ${esc(b.label)}, telle quelle."></textarea>
      <div class="actions"><button type="button" data-cx-act="collee" data-cx-id="${b.id}">J'ai collé la réponse</button><button type="button" class="secondaire" data-cx-act="abandon" data-cx-id="${b.id}">Abandonner</button></div>`;
    if (b.etat === "attente") h += `<div class="actions"><button type="button" class="secondaire" data-cx-act="abandon" data-cx-id="${b.id}">Arrêter d'attendre</button></div>`;
    if (b.etat === "session_expiree") h += `<div class="actions"><button type="button" data-cx-act="cx-seconnecter" data-cx-id="${b.compteId}">Se connecter</button><button type="button" class="secondaire" data-cx-act="reessayer" data-cx-id="${b.id}">Préparer un nouvel essai</button></div>`;
    if (b.etat === "limite" || b.etat === "erreur") h += `<div class="actions"><button type="button" class="secondaire" data-cx-act="reessayer" data-cx-id="${b.id}">Préparer un nouvel essai</button></div>`;
    if (b.partiel) h += `<details><summary class="meta">Début de réponse lu avant l'arrêt</summary><pre class="texte">${esc(b.partiel)}</pre></details>`;
    if (b.reponse) h += `<div class="cf-rep"><span class="meta">Réponse de ${esc(b.label)} (mot pour mot) — ${esc(b.reponse.ts.slice(11, 19))}</span><pre class="texte" data-cf-rep="${b.id}">${esc(b.reponse.texte)}</pre></div>`;
    return h + "</div>";
  }
  function rendreCarte(b) { const el = document.getElementById("cf-b-" + b.id); if (el) el.outerHTML = carte(b); else rendreFil(); }
  function blocAnalyse(t) {
    const a = t.analyse; if (!a) return t.brouillons.some((b) => b.etat === "recue") ? `<div class="meta">La trompe analysera quand toutes les réponses seront arrivées (ou refusées).</div>` : "";
    const liens = (r) => (r && r.recents.length ? r.recents.map((x) => `<button type="button" class="lien" data-fil="${x.conv}" data-cible="${x.mid}">${esc(x.date)} « ${esc(x.titre || "")} »</button>`).join(" · ") : "");
    return `<div class="cf-analyse"><h4>🐘 La trompe</h4>${a.avertissements.map((w) => `<p class="alerte">⚠ ${esc(w)}</p>`).join("")}
      <div class="meta">Mots-clés : ${esc(a.motsCles.join(", ") || "—")}</div>
      <h5>Ce qui a déjà été dit (Cortex)</h5><ul>${a.parIA.map((p) => `<li><b>${esc(p.label)}</b> : ${p.cortex ? (p.cortex.n ? p.cortex.n + " message(s) — " + liens(p.cortex) : "rien sur ce sujet") : "non cherché"}</li>`).join("")}
      ${a.moi ? `<li><b>Toi</b> : ${a.moi.n ? a.moi.n + " message(s) — " + a.moi.recents.map((x) => `<button type="button" class="lien" data-fil="${x.conv}" data-cible="${x.mid}">${esc(x.date)} (${esc(x.ia)}) « ${esc(x.titre || "")} »</button>`).join(" · ") : "rien sur ce sujet"}</li>` : ""}</ul>
      <h5>Accords</h5>${a.accords.length ? "<ul>" + a.accords.map((x) => `<li>${esc(x.entre.join(" ↔ "))} : accord ${x.force} <span class="meta">(${esc(x.mots.join(", "))})</span></li>`).join("") + "</ul>" : '<p class="meta">Aucun repéré.</p>'}
      <h5>Contradictions possibles</h5>${a.contradictions.length ? "<ul>" + a.contradictions.map((c) => `<li><b>${esc(c.entre.join(" ↔ "))}</b> — ${esc(c.raison)}<br><span class="meta">« ${esc(c.phrases[0])} »<br>« ${esc(c.phrases[1])} »</span></li>`).join("") + "</ul>" : '<p class="meta">Aucune repérée.</p>'}
      <h5>À qui parler en priorité</h5><ol>${a.priorites.map((p) => `<li><b>${esc(p.label)}</b> — ${esc(p.raisons.join(" ; ") || "rien de particulier")}</li>`).join("")}</ol>
      <p class="meta">${esc(a.note)}</p></div>`;
  }
  function rendreFil() {
    const tete = E("#cfTete"), fil = E("#cfFil"), act = E("#cfActions"); if (!tete) return;
    if (!conv) {
      tete.innerHTML = `<h2>Conférence (expérimental)</h2><p>Module expérimental, proposé pour interpeller les développeurs de modèles de langage. Écris <b>une</b> question dans la barre ci-dessus, coche les IA, puis « Préparer ». Rien ne part sans ton clic « Envoyer » sur chaque message. Respecte les conditions d'utilisation de chaque service (voir l'Aide et le README).</p><p class="meta" id="cfAideVide">Aucune IA branchée ? Va dans « Mes comptes ». Sans extension, l'appli copie la question et ouvre la page : tu colles la réponse ici.</p>`;
      fil.innerHTML = ""; act.innerHTML = ""; return;
    }
    tete.innerHTML = `<div class="ligne"><b>Conférence en cours (expérimental)</b> <span class="meta">${tours.length} tour(s)${auto.actif ? " · AUTO : " + auto.reste + "/" + auto.max + " tour(s) restant(s)" : ""}</span> <button type="button" class="petit" data-cx-act="nouvelle-conf">Nouvelle conférence</button> <button type="button" class="petit" data-cx-act="export">Exporter le journal (.jsonl)</button></div>`;
    fil.innerHTML = tours.map((t) => {
      const att = t.brouillons.filter((b) => b.etat === "a_valider");
      return `<section class="cf-tour" data-tour="${t.n}"><h3>Tour ${t.n} — ${t.genre === "question" ? "ta question" : "les IA réagissent entre elles"}</h3>
        ${t.genre === "question" ? `<div class="cf-q"><span class="meta">Ma question</span><pre class="texte">${esc(t.question)}</pre></div>` : ""}
        ${att.length > 1 ? `<div class="actions"><button type="button" data-cx-act="tout-envoyer" data-cx-id="${t.n}">Tout envoyer (${att.length}), après relecture</button><button type="button" class="secondaire" data-cx-act="tout-annuler" data-cx-id="${t.n}">Tout annuler</button></div>` : ""}
        <div class="cf-cartes">${t.brouillons.map(carte).join("")}</div>${blocAnalyse(t)}</section>`;
    }).join("");
    const t = tourActuel(), pret = t && t.analyse, nrec = t ? t.brouillons.filter((b) => b.etat === "recue").length : 0;
    act.innerHTML = pret ? `<div class="carte"><div class="actions"><button type="button" data-cx-act="reagir"${nrec < 2 ? " disabled" : ""}>Les faire réagir (à valider)</button><button type="button" class="secondaire" data-cx-act="focus-q">Nouvelle question à ces IA</button></div>
      <details class="cf-auto"><summary>Mode automatique (facultatif, désactivé par défaut)</summary>
      <p class="meta">Tu fixes toi-même un plafond de tours. Chaque message reste affiché et journalisé. Pas possible avec le copier-coller / relais.</p>
      ${auto.actif ? `<button type="button" class="secondaire" data-cx-act="auto-stop">Arrêter l'automatique (reste ${auto.reste})</button>` : `<label>Tours max <input type="number" id="cfAutoN" min="1" max="10" value="2" class="num"></label> <button type="button" class="secondaire" data-cx-act="auto-go">Activer</button>`}</details></div>` : "";
  }

  // ---------------------------------------------------------------- journal (vue)
  async function vueJournal() {
    const l = (await Journal.toutes()).sort((a, b) => (a.date_debut < b.date_debut ? 1 : -1));
    E("#jnListe").innerHTML = "<h2>Journal des conférences (expérimental)</h2><p class=\"meta\">Local, jamais envoyé. Chaque fichier .jsonl suit le format pivot v2 : il s'importe dans Cortex (outils/importer_journal_conference.py) ou dans le mode vierge.</p>" +
      (l.length ? l.map((c) => `<div class="conv"><b>${esc(c.titre)}</b> <span class="meta">${esc(c.date_debut.slice(0, 16).replace("T", " "))} · ${c.lignes.length} lignes</span> <button type="button" class="petit" data-cx-act="export-un" data-cx-id="${esc(c.conv_id)}">Exporter .jsonl</button></div>`).join("") : '<p class="meta">Aucune conférence pour l\'instant.</p>');
  }

  // ---------------------------------------------------------------- événements
  function init() {
    E("#modeBascule").addEventListener("click", (e) => { const b = e.target.closest(".seg"); if (b) setMode(b.dataset.mode); });
    E("#blocConf").addEventListener("change", (e) => { const id = e.target.dataset.cfPart; if (id) { Comptes.maj(id, { participe: e.target.checked }); Comptes.rendre(); rendreChoix(); } });
    const v = E("#v-conference");
    v.addEventListener("input", (e) => {
      if (e.target.dataset.cfTexte) { const [, b] = cherche(e.target.dataset.cfTexte); if (b && b.etat === "a_valider") b.texte = e.target.value; }
    });
    v.addEventListener("click", async (e) => {
      const bt = e.target.closest("button[data-cx-act]"); if (!bt) return; const a = bt.dataset.cxAct, id = bt.dataset.cxId;
      if (a === "envoyer") return validerClic(e, id);
      if (a === "annuler") return annuler(id);
      if (a === "tout-envoyer") { if (!e.isTrusted) return; const t = tours.find((x) => x.n === +id); const att = t.brouillons.filter((b) => b.etat === "a_valider"); await Promise.all(att.map((b) => validerClic(e, b.id))); return; }
      if (a === "tout-annuler") { const t = tours.find((x) => x.n === +id); for (const b of t.brouillons.filter((x) => x.etat === "a_valider")) await annuler(b.id); return; }
      if (a === "collee") { const [, b] = cherche(id), ta = document.querySelector(`[data-cf-colle="${id}"]`); if (!b || !ta || !ta.value.trim()) return toast("Colle d'abord la réponse."); const f = b._resoudre; b._resoudre = null; if (f) f({ ok: true, texte: ta.value }); return; }
      if (a === "abandon") { const [, b] = cherche(id); if (!b) return; b.abandon = true; const f = b._resoudre; b._resoudre = null; if (f) f({ ok: false, code: "ABANDON", message: "Abandonné par l'utilisateur." }); return; }
      if (a === "cx-seconnecter") return Comptes.seConnecter(id);
      if (a === "reessayer") { const [t, b] = cherche(id); if (!b) return; const c = Comptes.get(b.compteId); t.analyse = null; Object.assign(b, { etat: "a_valider", valide: null, message: "", partiel: "", reponse: null, abandon: false, transport: trans(c) }); return rendreFil(); }
      if (a === "reagir") return reagir(false);
      if (a === "focus-q") { E("#q").focus(); return; }
      if (a === "auto-go") return activerAuto(E("#cfAutoN").value);
      if (a === "auto-stop") return stopAuto();
      if (a === "nouvelle-conf") { conv = null; tours = []; auto = { actif: false, max: 0, reste: 0, lot: null, stop: false }; return rendreFil(); }
      if (a === "export") return exporter(conv);
    });
    E("#v-journal").addEventListener("click", (e) => { const bt = e.target.closest("button[data-cx-act=export-un]"); if (bt) exporter(bt.dataset.cxId); });
    setMode(localStorage.getItem("eai4-mode") === "conference" ? "conference" : "recherche", true);
  }
  async function exporter(id) { const s = await Journal.exporter(id); if (s) telecharger("conference-" + id + ".jsonl", s, "application/x-ndjson"); }

  return { init, preparer, setMode, mode: () => mode, rendreChoix, vueJournal, config, validerClic, envoyer, annuler, reagir, etat: () => ({ conv, tours, auto }), exporterTexte: (id) => Journal.exporter(id || conv) };
})();

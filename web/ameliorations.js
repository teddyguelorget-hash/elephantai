// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI 3.0.1 — AMÉLIORATIONS : l'appli note LOCALEMENT ce qui cloche (erreurs, lenteurs, sélecteurs cassés, gênes, usage des fonctions),
// en tire des PROPOSITIONS lisibles que l'utilisateur valide ou refuse. Les propositions validées sont écrites dans un fichier de demandes
// (propositions-validees.json) que Agent lit pour reprendre sans repartir de zéro.
// GARANTIES : (1) aucun envoi réseau de ces données (le seul appel est une copie sur le disque du PC via 127.0.0.1) ; (2) jamais de phrase, de contenu
// de conversation, de requête de recherche ni d'URL : seulement des codes, des noms de fonctions, des identifiants d'IA et des durées ;
// (3) AUCUNE modification de code automatique : une proposition validée n'est qu'une demande écrite dans un fichier.
"use strict";
const Ameliorations = (() => {
  const CFG = (typeof EAI_CONFIG !== "undefined" && EAI_CONFIG.ameliorations) || { maxObservations: 400, seuilLentMs: 4000, fichierPropositions: "propositions-validees.json" };
  const K_OBS = "eai4-observations", K_PROP = "eai4-propositions";
  const VERSION = (typeof EAI_CONFIG !== "undefined" && EAI_CONFIG.version) || "?";
  const actif = () => !(typeof EAI_CONFIG !== "undefined" && EAI_CONFIG.fonctions && EAI_CONFIG.fonctions.ameliorations === false);
  const maintenant = () => (typeof Journal !== "undefined" ? Journal.parisIso() : new Date().toISOString());
  const lire = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage plein : on perd une observation, pas l'appli */ } };

  /** Nettoie un message d'erreur : pas de texte entre guillemets, pas d'URL, pas d'identifiant long, 120 caractères max. */
  function nettoyer(s) {
    return String(s == null ? "" : s).replace(/https?:\/\/\S+/g, "<url>").replace(/"[^"]*"|'[^']*'|«[^»]*»|`[^`]*`/g, "…").replace(/[A-Za-z0-9_\-]{24,}/g, "<id>").replace(/\s+/g, " ").trim().slice(0, 120);
  }
  const codeSur = (c) => String(c == null ? "?" : c).replace(/[^A-Za-z0-9_\-:. ]/g, "").slice(0, 60) || "?";
  const TYPES = ["erreur", "lenteur", "selecteur", "gene", "usage"];

  function etat() { const o = lire(K_OBS, null); return o && o.v === 1 ? o : { v: 1, depuis: maintenant(), ouvertures: 0, compteurs: {}, evenements: [] }; }
  /** Note une observation. type ∈ erreur|lenteur|selecteur|gene|usage ; code = court identifiant ; extra : {ms:nombre, site:identifiant d'IA}. */
  function noter(type, code, extra) {
    if (!actif() || !TYPES.includes(type)) return;
    code = codeSur(code); const o = etat(), cle = type + ":" + code + (extra && extra.site ? "@" + codeSur(extra.site) : "");
    const c = o.compteurs[cle] || (o.compteurs[cle] = { type, code, site: extra && extra.site ? codeSur(extra.site) : null, n: 0, premier: maintenant(), dernier: null, ms_max: 0, ms_total: 0 });
    c.n++; c.dernier = maintenant();
    if (extra && Number.isFinite(extra.ms)) { c.ms_max = Math.max(c.ms_max, Math.round(extra.ms)); c.ms_total += Math.round(extra.ms); }
    if (type !== "usage") { o.evenements.push({ t: c.dernier, type, code, site: c.site, ms: extra && Number.isFinite(extra.ms) ? Math.round(extra.ms) : undefined }); if (o.evenements.length > CFG.maxObservations) o.evenements.splice(0, o.evenements.length - CFG.maxObservations); }
    ecrire(K_OBS, o);
  }
  const usage = (nom) => noter("usage", nom);
  /** Chronomètre : const fin = Ameliorations.chrono("ouverture-cortex"); … fin(); → note une durée, et une « lenteur » au-delà du seuil. */
  function chrono(code) { const t0 = performance.now(); return () => { const ms = performance.now() - t0; noter("usage", "duree:" + code, { ms }); if (ms > CFG.seuilLentMs) noter("lenteur", code, { ms }); return ms; }; }
  function depuisJournal(type, site, code) { if (type === "erreur") noter(/SELECT|INPUT|INTROUV|ZONE|BOUTON|REPONSE/i.test(String(code || "")) ? "selecteur" : "erreur", "conf-" + codeSur(code), { site }); else noter("gene", type === "limite" ? "limite-compte" : "session-expiree", { site }); }
  function ouverture() { const o = etat(); o.ouvertures++; ecrire(K_OBS, o); }

  // ---------------------------------------------------------------- propositions (règles lisibles, zéro IA)
  const total = (o, type, code) => Object.values(o.compteurs).filter((c) => c.type === type && (!code || c.code === code || c.code.startsWith(code))).reduce((a, c) => a + c.n, 0);
  const REGLES = [
    { id: "erreurs-recurrentes", test: (o) => Object.values(o.compteurs).filter((c) => c.type === "erreur" && c.n >= 2), gen: (c) => ({ cle: c.code, titre: `Corriger l'erreur « ${c.code} » (${c.n} fois)`, pourquoi: `Cette erreur est survenue ${c.n} fois (dernière : ${c.dernier}).`, suggestion: "Chercher la cause dans le module concerné, ajouter un test de non-régression, et un message plus clair pour l'utilisateur.", fichiers: ["web/app.js", "web/conference.js"], priorite: 2 }) },
    { id: "selecteur-casse", test: (o) => Object.values(o.compteurs).filter((c) => c.type === "selecteur" && c.n >= 2), gen: (c) => ({ cle: (c.site || "?") + ":" + c.code, titre: `Revoir les sélecteurs de ${c.site || "une IA"} (${c.n} échecs de lecture/écriture)`, pourquoi: `Le site ${c.site || "?"} a répondu « ${c.code} » ${c.n} fois : sa page a probablement changé.`, suggestion: "Ouvrir la page de l'IA, relever les nouveaux sélecteurs CSS, les mettre dans web/sites.js (ou Mes comptes → Ajouter une IA), puis rejouer les tests avec la fausse page.", fichiers: ["web/sites.js", "extension/src/engine.js"], priorite: 1 }) },
    { id: "session-expiree", test: (o) => Object.values(o.compteurs).filter((c) => c.code === "session-expiree" && c.n >= 2), gen: (c) => ({ cle: c.site || "?", titre: `Prévenir avant l'expiration de la session ${c.site || ""}`, pourquoi: `La session de ${c.site || "cette IA"} a expiré ${c.n} fois en pleine conférence.`, suggestion: "Vérifier la session de toutes les IA cochées juste avant « Préparer » et proposer « Se connecter » avant l'envoi.", fichiers: ["web/conference.js", "web/comptes.js"], priorite: 3 }) },
    { id: "limite-compte", test: (o) => Object.values(o.compteurs).filter((c) => c.code === "limite-compte" && c.n >= 1), gen: (c) => ({ cle: c.site || "?", titre: `Gérer la limite du compte gratuit ${c.site || ""}`, pourquoi: `La limite a été atteinte ${c.n} fois.`, suggestion: "Compter les messages envoyés par jour et par IA, avertir à 80 %, proposer de laisser cette IA de côté.", fichiers: ["web/conference.js"], priorite: 3 }) },
    { id: "lenteur", test: (o) => Object.values(o.compteurs).filter((c) => c.type === "lenteur" && c.n >= 2), gen: (c) => ({ cle: c.code, titre: `Accélérer « ${c.code} » (jusqu'à ${(c.ms_max / 1000).toFixed(1)} s)`, pourquoi: `${c.n} lenteurs ; la pire a duré ${(c.ms_max / 1000).toFixed(1)} s (seuil ${CFG.seuilLentMs / 1000} s).`, suggestion: c.code.includes("ouverture") ? "Proposer une Cortex allégée, ou appliquer des correctifs incrémentaux au lieu de réimporter toute la Cortex (module delta)." : "Mesurer étape par étape, réduire le travail fait à chaque frappe.", fichiers: ["web/app.js", "web/delta.js"], priorite: 2 }) },
    { id: "champ-sous-clavier", test: (o) => Object.values(o.compteurs).filter((c) => c.code === "champ-sous-clavier" && c.n >= 1), gen: (c) => ({ cle: "clavier", titre: "Le clavier cache encore un champ de saisie", pourquoi: `Un champ est resté sous le clavier ${c.n} fois, même après le défilement automatique.`, suggestion: "Réduire l'en-tête (logo) quand le clavier est ouvert, ou remonter les champs de saisie ; vérifier windowSoftInputMode et les marges natives.", fichiers: ["web/clavier.js", "android/source/android/app/src/main/java/org/elephantai/app/MainActivity.java"], priorite: 1 }) },
    { id: "import-refuse", test: (o) => Object.values(o.compteurs).filter((c) => c.code.startsWith("import-") && c.n >= 2), gen: (c) => ({ cle: c.code, titre: "Rendre l'import de Cortex plus simple", pourquoi: `L'import a été refusé ${c.n} fois (${c.code}).`, suggestion: "Afficher des captures de l'aide, détecter tout seul cortex.sqlite.gz.enc dans le dossier choisi, mieux expliquer la différence manifeste / Cortex.", fichiers: ["web/import-cortex.js"], priorite: 2 }) },
    { id: "phrase-refusee", test: (o) => Object.values(o.compteurs).filter((c) => c.code === "phrase-refusee" && c.n >= 3), gen: (c) => ({ cle: "phrase", titre: "Aider quand la phrase est refusée", pourquoi: `La phrase a été refusée ${c.n} fois.`, suggestion: "Rappeler qu'on peut afficher la phrase en tapant, que les espaces/majuscules sont normalisés, et proposer de revenir à la Cortex précédente.", fichiers: ["web/app.js"], priorite: 3 }) },
    { id: "fonction-inutilisee", test: (o) => (o.ouvertures >= 10 ? ["conference", "journal", "comptes", "ameliorations"].filter((f) => !Object.keys(o.compteurs).some((k) => k === "usage:" + f)).map((f) => ({ code: f, ouvertures: o.ouvertures })) : []), gen: (c) => ({ cle: c.code, titre: `« ${c.code} » n'est jamais utilisée : simplifier ou mieux l'expliquer ?`, pourquoi: `Aucun usage de « ${c.code} » en ${c.ouvertures} ouvertures de l'appli.`, suggestion: "Demander à l'utilisateur s'il la veut : sinon la masquer (config.js → fonctions) pour alléger l'écran ; sinon la rendre plus visible.", fichiers: ["web/config.js", "web/index.html"], priorite: 4 }) },
  ];
  function generer() {
    const o = etat(), etatProp = lire(K_PROP, {}), liste = [];
    for (const r of REGLES) for (const c of r.test(o)) { const g = r.gen(c), id = r.id + ":" + g.cle; liste.push({ id, regle: r.id, titre: g.titre, pourquoi: g.pourquoi, suggestion: g.suggestion, fichiers_concernes: g.fichiers, priorite: g.priorite, statut: (etatProp[id] && etatProp[id].statut) || "nouvelle", decide_le: (etatProp[id] && etatProp[id].decide_le) || null }); }
    return liste.sort((a, b) => a.priorite - b.priorite || a.id.localeCompare(b.id));
  }
  function decider(id, statut) {
    if (!["validee", "refusee", "nouvelle"].includes(statut)) return;
    const e = lire(K_PROP, {}); if (statut === "nouvelle") delete e[id]; else e[id] = { statut, decide_le: maintenant() }; ecrire(K_PROP, e);
    return exporterValidees();
  }
  /** Contenu du fichier de demandes pour Agent (propositions validées seulement). */
  function exporterValidees() {
    const v = generer().filter((p) => p.statut === "validee");
    return { fichier: CFG.fichierPropositions, genere_le: maintenant(), appli: "elephantAI", appli_version: VERSION,
      pour_agent: "Ces demandes ont été VALIDÉES par l'utilisateur dans l'appli. Reprends-les dans l'ordre de priorité (1 = le plus urgent), à partir de la sauvegarde de la version indiquée, sans repartir de zéro. Ne modifie le code QU'en réponse à ces demandes, propose le résultat à l'utilisateur avant publication.",
      propositions: v.map((p) => ({ id: p.id, titre: p.titre, pourquoi: p.pourquoi, suggestion: p.suggestion, fichiers_concernes: p.fichiers_concernes, priorite: p.priorite, valide_le: p.decide_le, etat: "a_faire" })) };
  }
  function exporterObservations() { const o = etat(); return { fichier: "observations.json", genere_le: maintenant(), appli_version: VERSION, note: "Aucune phrase, aucun contenu de conversation, aucune requête de recherche, aucune URL : seulement des codes, des noms de fonctions, des identifiants d'IA et des durées.", ...o }; }
  async function copieDisque() { try { await fetch("/api/ameliorations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ observations: exporterObservations(), propositions_validees: exporterValidees() }) }); } catch (e) { /* pas de serveur local : rien à faire */ } }
  function effacer() { localStorage.removeItem(K_OBS); copieDisque(); }

  // ---------------------------------------------------------------- écran
  const esc2 = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rendre() {
    const el = document.getElementById("amContenu"); if (!el) return;
    const o = etat(), props = generer();
    const lignes = Object.values(o.compteurs).sort((a, b) => b.n - a.n).slice(0, 40).map((c) => `<tr><td>${esc2(c.type)}</td><td>${esc2(c.code)}${c.site ? " · " + esc2(c.site) : ""}</td><td>${c.n}</td><td>${c.ms_max ? (c.ms_max / 1000).toFixed(1) + " s" : ""}</td></tr>`).join("");
    el.innerHTML = `<div class="carte"><h3>Propositions d'amélioration</h3>
      <p class="meta">L'appli les déduit de ce qu'elle a observé <b>sur cet appareil</b>. Rien n'est modifié sans toi : « Valider » écrit seulement une demande dans le fichier <code>${esc2(CFG.fichierPropositions)}</code> que l'assistant qui reprend le travail lira.</p>
      ${props.length ? props.map((p) => `<div class="am-prop ${p.statut}" data-am-id="${esc2(p.id)}"><h4>${esc2(p.titre)}</h4><div class="am-statut">priorité ${p.priorite} · ${p.statut === "nouvelle" ? "à décider" : p.statut === "validee" ? "validée le " + esc2(p.decide_le || "") : "refusée"}</div>
        <p>${esc2(p.pourquoi)}</p><p class="meta">Idée : ${esc2(p.suggestion)}<br>Fichiers : ${p.fichiers_concernes.map(esc2).join(", ")}</p>
        <div class="am-actions"><button type="button" data-am-act="validee">Valider</button><button type="button" class="secondaire" data-am-act="refusee">Refuser</button>${p.statut !== "nouvelle" ? '<button type="button" class="secondaire" data-am-act="nouvelle">Remettre à décider</button>' : ""}</div></div>`).join("") : '<p class="meta" id="amVide">Aucune proposition pour l\'instant : l\'appli n\'a rien observé qui mérite d\'être corrigé.</p>'}
    </div>
    <div class="carte"><h3>Ce que l'appli a noté (local)</h3><p class="meta">${Object.keys(o.compteurs).length} type(s) d'observation depuis ${esc2(o.depuis)} · ${o.ouvertures} ouverture(s). Aucune phrase, aucun contenu de conversation, aucune requête, aucune URL. Rien n'est envoyé sur le réseau.</p>
      ${lignes ? `<table class="am-table"><tr><th>type</th><th>code</th><th>n</th><th>max</th></tr>${lignes}</table>` : '<p class="meta">Rien noté.</p>'}
      <div class="am-actions"><button type="button" id="amExportObs" class="secondaire">Exporter les observations (.json)</button><button type="button" id="amExportProp" class="secondaire">Exporter les propositions validées (.json)</button>
      <button type="button" id="amCopier" class="secondaire">Copier les propositions validées</button><button type="button" id="amEffacer" class="secondaire">Effacer les observations</button></div>
      <p class="meta" id="amInfo"></p></div>`;
  }
  function telecharger(nom, obj) { const b = new Blob([JSON.stringify(obj, null, 1)], { type: "application/json" }), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = nom; document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 1500); }
  function init() {
    if (!actif()) return;
    window.addEventListener("error", (e) => noter("erreur", "js:" + codeSur((e.filename || "").split("/").pop()) + ":" + (e.lineno || 0) + ":" + nettoyer(e.message).slice(0, 25).replace(/[^\w ]/g, "")));
    window.addEventListener("unhandledrejection", (e) => noter("erreur", "promesse:" + nettoyer(e.reason && e.reason.message || e.reason).slice(0, 30).replace(/[^\w ]/g, "")));
    document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("button,[data-v],[data-cx-act]"); if (!b) return; const n = (b.dataset && (b.dataset.cxAct || b.dataset.v)) || b.id; if (n && /^[\w\-]{1,40}$/.test(n)) usage(n); }, true);
    document.addEventListener("click", (e) => {
      const b = e.target.closest && e.target.closest("[data-am-act],#amExportObs,#amExportProp,#amCopier,#amEffacer"); if (!b) return;
      const info = (t) => { const i = document.getElementById("amInfo"); if (i) i.textContent = t; };
      if (b.dataset.amAct) { const p = b.closest("[data-am-id]"); decider(p.dataset.amId, b.dataset.amAct); rendre(); copieDisque(); return; }
      if (b.id === "amExportObs") { telecharger("observations.json", exporterObservations()); info("Fichier observations.json préparé."); copieDisque(); }
      if (b.id === "amExportProp") { telecharger(CFG.fichierPropositions, exporterValidees()); info("Fichier " + CFG.fichierPropositions + " préparé."); copieDisque(); }
      if (b.id === "amCopier") { const t = JSON.stringify(exporterValidees(), null, 1); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => info("Copié : colle-le dans ta discussion avec ton assistant."), () => info("Copie impossible : utilise « Exporter ».")); }
      if (b.id === "amEffacer") { effacer(); rendre(); }
    });
    ouverture();
  }
  init();
  return { noter, usage, chrono, depuisJournal, generer, decider, exporterValidees, exporterObservations, etat, rendre, nettoyer };
})();

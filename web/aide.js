// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v4 — AIDE INTELLIGENTE HORS LIGNE : une barre où l'on tape une question, l'appli renvoie les meilleures fiches.
// Moteur local : normalisation (accents, ponctuation), corrections de dictée vocale, synonymes, racines courtes,
// tolérance aux fautes (distance d'édition), score BM25 pondéré par champ. Aucun réseau, aucune IA, aucune API.
// Disponible dès l'installation, AVANT toute base ouverte ou toute connexion.
"use strict";
const ElephantAide = (() => {
  const QR = (typeof EAI_AIDE_QR !== "undefined" ? EAI_AIDE_QR : (typeof require === "function" ? require("./aide-questions.js").EAI_AIDE_QR : [])).slice();
  const CATS = typeof EAI_AIDE_CATS !== "undefined" ? EAI_AIDE_CATS : (typeof require === "function" ? require("./aide-questions.js").EAI_AIDE_CATS : {});
  const GUIDE = typeof EAI_GUIDE !== "undefined" ? EAI_GUIDE : (typeof require === "function" ? require("./guide-import.js").EAI_GUIDE : []);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // fiches « export de chaque IA » générées depuis le guide d'import
  for (const g of GUIDE) {
    const nom = g.label.replace(/\s*\(.*\)/, "");
    QR.push({ id: "guide-" + g.id, cat: "exporter", q: g.officiel ? `Comment exporter mon historique ${nom} ?` : "Comment importer une IA qui n'a pas d'export ?",
      alt: [`export ${nom}`, `télécharger mes conversations ${nom}`, `récupérer mon historique ${nom}`, `importer ${nom}`, g.label],
      r: `<ol>${g.etapes.map((e) => `<li>${esc(e)}</li>`).join("")}</ol><p><b>Fichier :</b> ${esc(g.fichier)}<br><b>Dans elephantAI :</b> ${esc(g.deposer)}<br><b>Limites :</b> ${esc(g.limites)}</p>` });
  }
  // corrections de dictée vocale / orthographes fréquentes (appliquées sur le texte normalisé)
  const DICTEE = [
    [/\bchat ?g ?p ?t\b|\bchat ?gepete\b|\bchat ?j ?p ?t\b|\btchat ?gpt\b|\bchagpt\b|\bchatgtp\b/g, "chatgpt"], [/\bd?jemini\b|\bgemeni\b|\bgemmini\b|\bjiminy\b/g, "gemini"],
    [/\btake ?out\b|\btekaout\b|\btake ?away\b|\btakeaout\b|\bteikaout\b|\btake ?a ?out\b/g, "takeout"], [/\bclaud\b|\bclode\b|\bclaudes\b|\bglaude\b/g, "claude"],
    [/\bgroc?k\b|\bgrock\b|\bgroque\b/g, "grok"], [/\bdeep ?sick\b|\bdeep ?seek\b|\bdips?ik\b/g, "deepseek"], [/\bperplexite\b|\bperplexi\b|\bperplexy\b/g, "perplexity"],
    [/\bcopilote\b|\bco ?pilot\b/g, "copilot"], [/\bmistrale?\b|\ble chat\b|\bvibe\b/g, "mistral"], [/\bguide ?hub\b|\bgit ?hub\b|\bgitub\b/g, "github"],
    [/\belephant ?(eye|ai|taille|i a|aie)\b|\belefan ?ai\b/g, "elephantai"], [/\bdrave\b|\bdraive\b|\bdrive google\b|\bgoogle drive\b/g, "drive"],
    [/\bcortexe?\b|\bcortez\b/g, "cortex"], [/\ba ?p ?k\b/g, "apk"], [/\bclef\b/g, "cle"], [/\bpass ?phrase\b/g, "phrase"], [/\bwhat ?sapp\b/g, "whatsapp"],
  ];
  // synonymes -> forme canonique (un mot de la question compte aussi pour son canonique)
  const SYN = {
    installer: ["installation", "install", "mettre", "telecharger", "charger", "apk"], exporter: ["export", "exportation", "telecharger", "recuperer", "sortir", "extraire", "sauver", "portabilite"],
    importer: ["import", "deposer", "charger", "ajouter", "integrer", "remplir", "alimenter", "nourrir", "mettre"], chercher: ["recherche", "rechercher", "trouver", "retrouver", "fouiller"],
    phrase: ["passe", "motdepasse", "password", "code", "secret", "cle"], base: ["cortex", "memoire", "index", "donnees", "historique"],
    conversation: ["discussion", "chat", "echange", "fil", "message", "historique", "thread"], supprimer: ["effacer", "retirer", "enlever", "delete", "vider"],
    erreur: ["bug", "plante", "probleme", "marche", "fonctionne", "bloque", "crash", "echoue", "panne"], gratuit: ["prix", "payant", "cout", "coute", "tarif", "abonnement"],
    compte: ["inscription", "inscrire", "login", "connecter", "connexion", "identifiant", "signup"], prive: ["confidentialite", "privee", "securite", "rgpd", "chiffre", "chiffrement"],
    telephone: ["android", "portable", "smartphone", "mobile", "tel"], ordinateur: ["pc", "linux", "windows", "mac", "bureau"], hors: ["offline", "internet", "reseau", "avion"],
    stockage: ["usb", "sd", "disque", "externe", "cloud", "onedrive", "dropbox"], sauvegarde: ["backup", "copie", "sauvegarder", "sauver"],
    vide: ["vierge", "rien", "aucune", "blanc", "zero"], lent: ["lenteur", "long", "longtemps", "rame", "attente"], conditions: ["cgu", "legal", "responsabilite", "licence", "droit"],
    gemini: ["takeout", "google", "bard"], takeout: ["gemini"],
  };
  const STOP = new Set("le la les un une des de du d l j je tu il elle on nous vous ils elles me te se mon ma mes ton ta tes son sa ses notre votre leur leurs ce cet cette ces ca cela c est et ou mais donc or ni car a au aux en dans par pour sur avec sans sous chez qui que quoi quel quelle quels quelles comment est-ce est ce faire fait faut peut peux puis-je pourquoi y ne pas plus tres bien alors bah ben euh hein voila the a an to of is how do i my what can it in on for".split(" "));
  const sansAcc = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  function normaliser(s) {
    let t = sansAcc(String(s || "").toLowerCase()).replace(/<[^>]+>/g, " ").replace(/['’`]/g, " ").replace(/[^a-z0-9.\s-]/g, " ").replace(/\s+/g, " ");
    for (const [rx, v] of DICTEE) t = t.replace(rx, v);
    return t.trim();
  }
  const racine = (w) => (w.length > 5 ? w.slice(0, 5) : w.replace(/(s|x)$/, ""));
  function mots(s) { return normaliser(s).split(/[\s.-]+/).filter((w) => w && w.length > 1 && !STOP.has(w)); }
  const VERS_CANON = {}; for (const [c, l] of Object.entries(SYN)) for (const w of [c, ...l]) (VERS_CANON[racine(w)] = VERS_CANON[racine(w)] || new Set()).add(racine(c));
  function termes(s) { const out = []; for (const w of mots(s)) { const r = racine(w); out.push(r); } return out; }
  // index BM25F (champs pondérés)
  const CHAMPS = [["q", 3], ["alt", 2.2], ["cat", 1], ["r", 1]];
  const docs = QR.map((x) => {
    const tf = {}; let len = 0;
    for (const [ch, w] of CHAMPS) {
      const txt = ch === "alt" ? (x.alt || []).join(" ") : ch === "cat" ? (CATS[x.cat] || x.cat || "") : (x[ch] || "");
      for (const t of termes(txt)) {
        tf[t] = (tf[t] || 0) + w; len += w;
        const cs = VERS_CANON[t]; if (cs) for (const c of cs) if (c !== t) tf[c] = (tf[c] || 0) + w * 0.5;
      }
    }
    return { x, tf, len };
  });
  const N = docs.length, avg = docs.reduce((a, d) => a + d.len, 0) / Math.max(1, N), df = {};
  for (const d of docs) for (const t of Object.keys(d.tf)) df[t] = (df[t] || 0) + 1;
  const VOCAB = Object.keys(df);
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let mn = i;
      for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); mn = Math.min(mn, cur[j]); }
      if (mn > max) return max + 1; prev = cur;
    }
    return prev[b.length];
  }
  // développe la question : termes exacts (poids 1), synonymes (0.6), voisins à 1-2 fautes (0.7)
  function developper(question) {
    const poids = {};
    const add = (t, w) => { poids[t] = Math.max(poids[t] || 0, w); };
    for (const t of termes(question)) {
      if (df[t]) add(t, 1);
      else {
        const max = t.length <= 4 ? 1 : 2; let best = null, bd = 9;
        for (const v of VOCAB) { if (v[0] !== t[0] && t.length > 3) continue; const d = lev(t, v, max); if (d <= max && d < bd) { bd = d; best = v; } }
        if (best) add(best, bd === 1 ? 0.75 : 0.35);
      }
      const cs = VERS_CANON[t]; if (cs) for (const c of cs) add(c, 0.6);
    }
    return poids;
  }
  function chercher(question, n = 5) {
    const q = developper(question); const k1 = 1.2, b = 0.6;
    // aucun mot reconnu tel quel (seulement des ressemblances lointaines) : réponse peu sûre
    const sur = Object.values(q).some((w) => w >= 0.6) ? 1 : 0.3;
    const res = [];
    for (const d of docs) {
      let s = 0;
      for (const [t, w] of Object.entries(q)) {
        const f = d.tf[t]; if (!f) continue;
        const idf = Math.log(1 + (N - df[t] + 0.5) / (df[t] + 0.5));
        s += w * idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.len / avg));
      }
      s *= sur;
      if (s > 0) res.push({ id: d.x.id, cat: d.x.cat, q: d.x.q, r: d.x.r, score: Math.round(s * 100) / 100 });
    }
    res.sort((a, z) => z.score - a.score);
    return res.slice(0, n);
  }
  // ---------------------------------------------------------------- interface (si on est dans l'appli)
  const SEUIL = 1.2;
  function rendreResultats(question) {
    const r = question.trim() ? chercher(question, 6) : [];
    if (!question.trim()) return `<p class="meta">Tape ta question avec tes mots (même approximatifs), ou choisis un thème.</p>`;
    if (!r.length || r[0].score < SEUIL) return `<p>Je n'ai pas de réponse sûre. Essaie d'autres mots, ou choisis un thème ci-dessous.</p>` + (r.length ? `<p class="meta">Peut-être :</p>` + r.slice(0, 3).map(fiche).join("") : "");
    return r.map((x, i) => fiche(x, i === 0)).join("");
  }
  function fiche(x, ouverte) { return `<details class="aide-fiche" data-aide-id="${esc(x.id)}"${ouverte ? " open" : ""}><summary>${esc(x.q)} <span class="meta">· ${esc(CATS[x.cat] || x.cat)}</span></summary><div class="aide-rep">${x.r}</div></details>`; }
  function rendreTheme(cat) { return QR.filter((x) => x.cat === cat).map((x) => fiche(x, false)).join(""); }
  function rendre(conteneur) {
    if (!conteneur) return;
    conteneur.innerHTML = `<div class="carte"><h2>Aide</h2>
      <p class="meta">Marche sans connexion, avant même d'avoir une base. Exemples : « comment faire mon take out », « j'ai oublié ma phrase », « mettre ma base sur une clé USB ».</p>
      <form id="aideForm" autocomplete="off"><input id="aideQ" type="search" placeholder="Pose ta question…" enterkeyhint="search" autocapitalize="off"> <button type="submit">Chercher</button></form>
      <div id="aideThemes" class="rang cases">${Object.entries(CATS).map(([k, v]) => `<button type="button" class="chip" data-aide-cat="${esc(k)}">${esc(v)}</button>`).join("")}</div>
      <div id="aideRes"></div>
      <p><button type="button" class="secondaire" id="aideGuide">Ouvrir le guide d'import pas à pas</button></p></div>`;
    const q = conteneur.querySelector("#aideQ"), res = conteneur.querySelector("#aideRes");
    let t = null;
    q.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => (res.innerHTML = rendreResultats(q.value)), 150); });
    conteneur.querySelector("#aideForm").addEventListener("submit", (e) => { e.preventDefault(); res.innerHTML = rendreResultats(q.value); });
    conteneur.querySelector("#aideThemes").addEventListener("click", (e) => { const b = e.target.closest("[data-aide-cat]"); if (b) res.innerHTML = rendreTheme(b.dataset.aideCat); });
    res.innerHTML = rendreResultats("");
  }
  return { chercher, normaliser, termes, rendre, rendreResultats, nbFiches: () => QR.length, SEUIL };
})();
if (typeof module !== "undefined") module.exports = ElephantAide;

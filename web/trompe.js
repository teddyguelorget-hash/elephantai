// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v3.0 — la TROMPE : lit les réponses reçues (jamais modifiées), cherche dans Cortex ce que chaque IA et l'utilisateur ont déjà dit
// (avec les dates), signale accords et contradictions, propose à qui parler en priorité. Zéro IA, zéro token, zéro API : règles simples et visibles.
// ⚠ Les accords/contradictions sont des signalements AUTOMATIQUES APPROXIMATIFS (mots communs, négations, chiffres). À relire par l'utilisateur.
"use strict";
const Trompe = (() => {
  const STOP = new Set(("le la les un une des du de d l et ou mais donc or ni car que qui quoi dont ou au aux ce cet cette ces se sa son ses leur leurs mon ma mes ton ta tes notre nos votre vos il elle ils elles on nous vous je tu me te lui y en " +
    "est sont etait etre ete avoir a ai as avons avez ont fait faire peut peuvent plus moins tres pour par sur sous dans avec sans chez entre vers comme si ne pas non oui ainsi alors aussi cela ceci tout tous toute toutes autre autres meme " +
    "the a an and or but of to in on for with is are was were be been it its this that these those as at by from not no yes you your we our they their i my me he she his her will can could should would may might have has had do does did about what which who how when where why more most than then there here").split(/\s+/));
  const NEG = /\b(non|pas|jamais|aucun|aucune|ni|impossible|faux|incorrect|deconseill\w*|interdit|never|not|cannot|isn't|aren't|don't|doesn't|won't|no|false|wrong|avoid|unsafe)\b|n'/i;
  const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[\u2019\u2018]/g, "'");
  function mots(s) { return norm(s).split(/[^\p{L}\p{N}]+/u).filter((t) => t.length >= 4 && !STOP.has(t) && !/^\d+$/.test(t)); }
  function motsCles(question, n = 6) { const vus = new Set(), out = []; for (const m of mots(question)) if (!vus.has(m)) { vus.add(m); out.push(m); } return out.slice(0, n); }
  const jacc = (a, b) => { const A = new Set(a), B = new Set(b); if (!A.size || !B.size) return 0; let i = 0; for (const x of A) if (B.has(x)) i++; return i / (A.size + B.size - i); };
  function phrases(t) { return String(t || "").split(/(?<=[.!?…])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length >= 25); }
  const nombres = (s) => (String(s).match(/\d+(?:[.,]\d+)?/g) || []).map((x) => x.replace(",", "."));
  const dateCourte = (ts) => (ts ? String(ts).slice(0, 10).split("-").reverse().join("/") : "date inconnue");

  function cortex(termes, ias, role, limite) {
    if (typeof db === "undefined" || !db || !termes.length) return null;
    const fq = termes.map((t) => '"' + t.replace(/"/g, "") + '"').join(" OR "), w = ["msg_fts MATCH ?"], p = [fq];
    if (ias && ias.length) { w.push(`c.ia IN (${ias.map(() => "?").join(",")})`); p.push(...ias); }
    if (role) { w.push("m.role = ?"); p.push(role); }
    w.push("c.ia <> 'conference'"); // ce que dit la conférence en cours n'est pas du « déjà dit »
    const cond = w.join(" AND ");
    try {
      const n = q1(`SELECT COUNT(*) n FROM msg_fts JOIN messages m ON m.id = msg_fts.rowid JOIN conversations c ON c.id = m.conv WHERE ${cond}`, p).n;
      const rows = qa(`SELECT m.id, m.conv, m.role, m.auteur, m.ts_paris, substr(m.raw_text,1,300) extrait, c.ia, c.titre FROM msg_fts JOIN messages m ON m.id = msg_fts.rowid JOIN conversations c ON c.id = m.conv
        WHERE ${cond} ORDER BY msg_fts.rank LIMIT ${limite || 3}`, p);
      return { n, rows };
    } catch (e) { return { n: 0, rows: [], erreur: String(e.message || e) }; }
  }

  function analyser({ question, reponses, comptes }) {
    const cles = motsCles(question), av = [];
    const ok = reponses.filter((r) => r.texte && r.texte.trim());
    const sans = reponses.filter((r) => !r.texte || !r.texte.trim());
    const ouvert = typeof db !== "undefined" && !!db;
    if (!ouvert) av.push("Cortex est fermée : l'analyse n'a pas pu chercher ce que les IA ou l'utilisateur ont déjà dit. Ouvre Cortex et relance l'analyse.");
    const ids = typeof IAS !== "undefined" ? IAS.map((i) => i.id) : [];
    const parIA = reponses.map((r) => {
      const c = comptes.find((x) => x.id === r.compteId) || {}, ias = (c.cortexIa || [r.compteId]).filter((x) => !ids.length || ids.includes(x));
      const k = ouvert && ias.length ? cortex(cles, ias, null, 3) : null;
      return { compteId: r.compteId, label: r.label, cortex: k ? { n: k.n, recents: k.rows.map((x) => ({ date: dateCourte(x.ts_paris), ts: x.ts_paris, ia: x.ia, titre: x.titre, role: x.role, extrait: x.extrait, conv: x.conv, mid: x.id })) } : null };
    });
    const moiK = ouvert ? cortex(cles, null, "user", 3) : null;
    const moi = moiK ? { n: moiK.n, recents: moiK.rows.map((x) => ({ date: dateCourte(x.ts_paris), ia: x.ia, titre: x.titre, extrait: x.extrait, conv: x.conv, mid: x.id })) } : null;

    const M = ok.map((r) => ({ r, mots: mots(r.texte), ph: phrases(r.texte) }));
    const accords = [], contradictions = [], sim = {};
    for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) {
      const A = M[i], B = M[j], s = jacc(A.mots, B.mots); sim[A.r.compteId + "|" + B.r.compteId] = s;
      const commun = [...new Set(A.mots)].filter((x) => new Set(B.mots).has(x));
      const freq = (w) => A.mots.filter((x) => x === w).length + B.mots.filter((x) => x === w).length;
      commun.sort((x, y) => freq(y) - freq(x));
      if (s >= 0.12) accords.push({ entre: [A.r.label, B.r.label], force: s >= 0.3 ? "forte" : "moyenne", similarite: +s.toFixed(2), mots: commun.slice(0, 6) });
      for (const sa of A.ph) for (const sb of B.ph) {
        const ma = new Set(mots(sa)), mb = mots(sb), comm = mb.filter((x) => ma.has(x));
        if (comm.length < 3) continue;
        const na = nombres(sa), nb = nombres(sb);
        if (NEG.test(norm(sa)) !== NEG.test(norm(sb))) contradictions.push({ entre: [A.r.label, B.r.label], ids: [A.r.compteId, B.r.compteId], raison: "l'une nie, l'autre affirme", phrases: [sa, sb], mots: [...new Set(comm)].slice(0, 4) });
        else if (na.length && nb.length && !na.some((x) => nb.includes(x))) contradictions.push({ entre: [A.r.label, B.r.label], ids: [A.r.compteId, B.r.compteId], raison: "chiffres différents (" + na.slice(0, 3).join(", ") + " / " + nb.slice(0, 3).join(", ") + ")", phrases: [sa, sb], mots: [...new Set(comm)].slice(0, 4) });
      }
    }
    contradictions.splice(6);
    const prio = reponses.map((r) => {
      const p = parIA.find((x) => x.compteId === r.compteId), raisons = []; let score = 0;
      if (!r.texte || !r.texte.trim()) return { compteId: r.compteId, label: r.label, score: -1, raisons: ["n'a pas répondu : à relancer ou à reconnecter"] };
      const couv = p && p.cortex ? p.cortex.n : null;
      if (couv) { score += 0.35 * Math.min(couv, 10) / 10; raisons.push("a déjà parlé du sujet dans Cortex (" + couv + " message" + (couv > 1 ? "s" : "") + ", dernier repère : " + p.cortex.recents[0].date + ")"); }
      else if (couv === 0) raisons.push("rien dans Cortex sur ce sujet pour cette IA");
      const nc = contradictions.filter((c) => c.ids.includes(r.compteId)).length;
      if (nc) { const autres = [...new Set(contradictions.filter((c) => c.ids.includes(r.compteId)).map((c) => c.entre.find((x) => x !== r.label)))]; score += 0.35 * Math.min(nc, 3) / 3; raisons.push("semble contredire " + autres.join(", ") + " (" + nc + " passage" + (nc > 1 ? "s" : "") + ")"); }
      const autresSim = Object.entries(sim).filter(([k]) => k.split("|").includes(r.compteId)).map(([, v]) => v);
      if (autresSim.length) { const moy = autresSim.reduce((a, b) => a + b, 0) / autresSim.length; score += 0.3 * (1 - Math.min(moy / 0.4, 1)); if (moy < 0.12) raisons.push("s'éloigne des autres (mots communs : " + Math.round(moy * 100) + " %)"); }
      return { compteId: r.compteId, label: r.label, score: +score.toFixed(3), raisons };
    }).sort((a, b) => b.score - a.score);
    if (ok.length < 2) av.push("Une seule réponse (ou moins) : pas de comparaison possible entre IA.");
    return { motsCles: cles, parIA, moi, accords, contradictions, priorites: prio, sansReponse: sans.map((x) => x.label), avertissements: av,
      note: "Signalements automatiques approximatifs (mots communs, négations, chiffres) : à relire. Aucune réponse n'a été modifiée." };
  }

  function texte(a) {
    const L = ["ANALYSE DE LA TROMPE (automatique, sans IA)", "Mots-clés : " + (a.motsCles.join(", ") || "—")];
    for (const w of a.avertissements) L.push("⚠ " + w);
    L.push("", "Déjà dit dans Cortex :");
    for (const p of a.parIA) L.push("- " + p.label + " : " + (p.cortex ? (p.cortex.n ? p.cortex.n + " message(s) ; repères : " + p.cortex.recents.map((r) => r.date + " « " + r.titre + " »").join(" ; ") : "rien sur ce sujet") : "non cherché"));
    if (a.moi) L.push("- Toi : " + (a.moi.n ? a.moi.n + " message(s) ; repères : " + a.moi.recents.map((r) => r.date + " (" + r.ia + ") « " + r.titre + " »").join(" ; ") : "rien sur ce sujet"));
    L.push("", "Points d'accord :"); if (!a.accords.length) L.push("- aucun repéré");
    for (const x of a.accords) L.push("- " + x.entre.join(" ↔ ") + " : accord " + x.force + " (mots communs : " + x.mots.join(", ") + ")");
    L.push("", "Contradictions possibles :"); if (!a.contradictions.length) L.push("- aucune repérée");
    for (const c of a.contradictions) L.push("- " + c.entre.join(" ↔ ") + " (" + c.raison + ")\n    « " + c.phrases[0] + " »\n    « " + c.phrases[1] + " »");
    L.push("", "À qui parler en priorité :");
    a.priorites.forEach((p, i) => L.push((i + 1) + ". " + p.label + " — " + (p.raisons.join(" ; ") || "rien de particulier")));
    if (a.sansReponse.length) L.push("", "Sans réponse : " + a.sansReponse.join(", "));
    L.push("", a.note); return L.join("\n");
  }
  return { analyser, texte, motsCles, mots };
})();

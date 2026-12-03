// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v4 — IMPORTATEUR : construit (ou complète) une base Cortex LOCALE à partir d'exports officiels déposés à la main
// ou de conversations copiées-collées. Aucun réseau, aucune API, aucun accès aux sites des IA : seulement les fichiers que
// l'utilisateur choisit. Formats : ChatGPT (conversations.json), Claude (conversations.json), Gemini via Google Takeout
// (Mon activité, JSON ou HTML), Grok (prod-grok-backend.json), DeepSeek (JSON), Copilot (CSV du tableau de bord confidentialité),
// Perplexity / Mistral (Le Chat) / autres : lecture « générique » des JSON (format non documenté par l'éditeur),
// consigne JSON (echanges), pivot v2 (.jsonl), .txt / .md / .csv / .html, et .zip de tout ça. Copier-coller : ElephantVierge.coller().
"use strict";
const ElephantVierge = (() => {
  const SCHEMA = `
CREATE TABLE info (cle TEXT PRIMARY KEY, valeur TEXT);
CREATE TABLE ia (id TEXT PRIMARY KEY, label TEXT, nb_conversations INTEGER, nb_messages INTEGER, premiere TEXT, derniere TEXT);
CREATE TABLE conversations (
  id INTEGER PRIMARY KEY, conv_id TEXT NOT NULL, ia TEXT NOT NULL, titre TEXT, url TEXT,
  date_debut TEXT, date_fin TEXT, statut_horodatage TEXT, collecteur TEXT, origine TEXT, nb_messages INTEGER,
  fichier_source TEXT, UNIQUE (ia, conv_id));
CREATE TABLE messages (
  id INTEGER PRIMARY KEY, conv INTEGER NOT NULL REFERENCES conversations(id), ordre INTEGER, role TEXT, auteur TEXT,
  ts_paris TEXT, jour TEXT, raw_text TEXT NOT NULL, sha256 TEXT, statut TEXT, version INTEGER NOT NULL DEFAULT 1,
  remplace INTEGER, media_type TEXT, extra TEXT);
CREATE INDEX messages_conv ON messages(conv, ordre);
CREATE INDEX messages_jour ON messages(jour);
CREATE INDEX conv_ia ON conversations(ia, date_fin);
CREATE VIRTUAL TABLE msg_fts USING fts5(norm, content='', tokenize='unicode61 remove_diacritics 2');
CREATE TABLE asr (variante TEXT, canonique TEXT, statut TEXT);
CREATE TABLE medias (id INTEGER PRIMARY KEY, nom TEXT, chemin_drive TEXT, mime TEXT, taille INTEGER, date_modif TEXT,
  lien TEXT, lien_dossier TEXT, drive_id TEXT);
CREATE TABLE termes (terme TEXT PRIMARY KEY, freq INTEGER) WITHOUT ROWID;
CREATE TABLE titres (conv INTEGER, titre_norm TEXT);
`;
  const sansAcc = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const norm = (s) => sansAcc(String(s || "").toLowerCase()).replace(/[\u2019\u2018]/g, "'").replace(/\s+/g, " ");
  const iso = (v) => {
    if (v === null || v === undefined || v === "") return null;
    if (typeof v === "number") v = new Date(v < 1e12 ? v * 1000 : v);
    else if (typeof v === "object" && v.$date) v = new Date(typeof v.$date === "object" ? +v.$date.$numberLong : v.$date);
    else v = new Date(v);
    if (isNaN(v)) return null;
    const p = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(v);
    return p.replace(" ", "T");
  };

  // ---------------------------------------------------------------- zip minimal (stockage et deflate)
  // v4.0.3 : bornes contre les archives démesurées (« bombes de décompression ») : nombre d'entrées, taille décompressée
  // par entrée et au total. Au-delà, l'entrée est ignorée ou la lecture s'arrête, avec un message clair.
  const LIMITES = { entrees: 20000, parEntree: 256 * 1048576, total: 1024 * 1048576 };
  async function inflerBorne(data, max) {
    const lecteur = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), morceaux = []; let n = 0;
    for (;;) {
      const { done, value } = await lecteur.read(); if (done) break;
      n += value.length; if (n > max) { try { await lecteur.cancel(); } catch (e) {} throw new Error("entrée trop grosse une fois décompressée"); }
      morceaux.push(value);
    }
    const out = new Uint8Array(n); let p = 0; for (const m of morceaux) { out.set(m, p); p += m.length; } return out;
  }
  async function dezipper(buf, log = () => {}) {
    const u = new Uint8Array(buf), dv = new DataView(buf), out = []; let total = 0;
    let e = u.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error("zip illisible");
    let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true);
    if (n > LIMITES.entrees) throw new Error(`zip de ${n} entrées : au-delà de ${LIMITES.entrees}, découpe l'archive`);
    for (let i = 0; i < n; i++) {
      const meth = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true),
        xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const nom = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      if (nom.endsWith("/") || !/\.(json|jsonl|txt|md|html?|csv)$/i.test(nom)) continue;
      const lo = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), data = u.subarray(lo, lo + csize);
      let brut;
      const reste = Math.min(LIMITES.parEntree, LIMITES.total - total);
      if (reste <= 0) { log(`zip : limite de ${LIMITES.total / 1048576} Mo décompressés atteinte, le reste de l'archive est ignoré`); break; }
      try {
        if (meth === 0) { if (data.length > reste) throw new Error("entrée trop grosse"); brut = data; }
        else if (meth === 8) brut = await inflerBorne(data, reste);
        else continue;
      } catch (x) { log(`${nom} : ignoré (${x.message || x}, limite ${Math.round(reste / 1048576)} Mo)`); continue; }
      total += brut.length;
      out.push({ nom, texte: new TextDecoder().decode(brut) });
    }
    return out;
  }

  // ---------------------------------------------------------------- analyseurs -> [{ia, conv_id, titre, url, msgs:[{role,auteur,ts,texte}]}]
  // v4.0.3 : les exports ChatGPT/DeepSeek sont des ARBRES (mapping/parent/children) : une réponse régénérée ou une question
  // modifiée crée une branche. Le fil principal = chemin racine → current_node (le fil vu à l'écran ; avant : tout l'arbre était
  // aplati et trié par date). Pour ChatGPT, les messages des AUTRES branches ne sont pas perdus : ils sont gardés à part, dans une
  // conversation « ↳ branches alternatives » liée (même conv_id + « #branches »). DeepSeek aussi depuis la 4.0.4. Sans current_node : tous les nœuds, comme avant.
  function cheminCourant(c) {
    const map = c.mapping || {}; let id = c.current_node; if (!id || !map[id]) return null;
    const out = [], vu = new Set();
    while (id && map[id] && !vu.has(id)) { vu.add(id); out.push(map[id]); id = map[id].parent; }
    return out.reverse();
  }
  // tri par date seulement si TOUS les messages sont datés ; sinon l'ordre du fichier est gardé (avant : un message sans date
  // passait en dernier, « null » étant trié après les chiffres)
  function trierTs(msgs) { return msgs.every((m) => m.ts) ? msgs.sort((a, b) => String(a.ts).localeCompare(String(b.ts))) : msgs; }
  function chatgpt(d) {
    return d.filter((c) => c && c.mapping).flatMap((c) => {
      const chemin = cheminCourant(c), noeuds = chemin || Object.values(c.mapping);
      const versMsg = (m) => ({ role: m.author.role, auteur: m.author.role === "user" ? "Moi" : "ChatGPT", ts: iso(m.create_time),
        texte: ((m.content && m.content.parts) || []).filter((x) => typeof x === "string").join("\n") });
      const garder = (m) => m && m.author && ["user", "assistant"].includes(m.author.role);
      let msgs = noeuds.map((n) => n && n.message).filter(garder).map(versMsg).filter((m) => m.texte.trim());
      msgs = chemin ? msgs : trierTs(msgs);
      const id = c.id || c.conversation_id || c.title, url = c.id ? "https://chatgpt.com/c/" + c.id : null;
      const surChemin = new Set(chemin || []);
      const autres = chemin ? trierTs(Object.values(c.mapping).filter((n) => n && !surChemin.has(n)).map((n) => n.message).filter(garder).map(versMsg).filter((m) => m.texte.trim())) : [];
      const principal = { ia: "chatgpt", conv_id: id, titre: c.title, url, msgs, branchesAlternatives: autres.length };
      return autres.length ? [principal, { ia: "chatgpt", conv_id: id + "#branches", titre: "↳ branches alternatives — " + (c.title || "(sans titre)"), url, msgs: autres, estBranches: true }] : [principal];
    });
  }
  function claude(d) {
    return d.filter((c) => c && c.chat_messages).map((c) => ({ ia: "claude", conv_id: c.uuid, titre: c.name || "(sans titre)", url: "https://claude.ai/chat/" + c.uuid,
      msgs: c.chat_messages.map((m) => ({ role: m.sender === "human" ? "user" : "assistant", auteur: m.sender === "human" ? "Moi" : "Claude", ts: iso(m.created_at),
        texte: m.text || (Array.isArray(m.content) ? m.content.map((x) => x.text || "").join("\n") : "") })) }));
  }
  function grok(d) {
    return (d.conversations || []).map((c) => { const cv = c.conversation || {}; return { ia: "grok", conv_id: cv.id, titre: cv.title, url: cv.id ? "https://grok.com/chat/" + cv.id : null,
      msgs: (c.responses || []).map((r) => r.response || r).map((r) => ({ role: /human|user/i.test(r.sender) ? "user" : "assistant", auteur: /human|user/i.test(r.sender) ? "Moi" : "Grok", ts: iso(r.create_time), texte: r.message || "" })) }; });
  }
  function deepseek(d) {
    return [{ ia: "deepseek", conv_id: d.id, titre: d.title, url: null,
      msgs: (d.messages || []).map((m) => ({ role: /user/i.test(m.role) ? "user" : "assistant", auteur: /user/i.test(m.role) ? "Moi" : "DeepSeek", ts: iso(m.inserted_at),
        texte: (m.fragments || []).filter((f) => f.content).map((f) => f.content).join("\n") || m.content || "" })) }];
  }
  function takeout(d) {
    const parJour = {};
    for (const it of d) {
      if (!it || !/gemini|bard/i.test((it.header || "") + (it.products || []).join(" "))) continue;
      const ts = iso(it.time), j = (ts || "").slice(0, 10);
      const rep = (it.safeHtmlItem || []).map((h) => texteHtml(h.html)).join("\n").trim(); // v4.0.3 : entités décodées (&amp; &lt; &#39;…) comme la voie HTML
      (parJour[j] = parJour[j] || []).push({ role: "user", auteur: "Moi", ts, texte: decoder(String(it.title || "")).replace(/^(Prompted|A demandé|Requête)\s*/i, "") });
      if (rep) parJour[j].push({ role: "assistant", auteur: "Gemini", ts, texte: rep });
    }
    return Object.entries(parJour).map(([j, msgs]) => ({ ia: "gemini", conv_id: "takeout-" + j, titre: "Gemini — " + j, msgs: trierTs(msgs) }));
  }
  function consigne(d, nom) {
    const msgs = [];
    for (const e of d.echanges || []) {
      msgs.push({ role: "user", auteur: "Moi", ts: iso(d.exporte_le), texte: e.message_utilisateur || "" });
      msgs.push({ role: "assistant", auteur: "IA", ts: iso(d.exporte_le), texte: e.reponse_assistant || "" });
    }
    return [{ ia: (d.source || nom.split(/[-_]/)[0] || "autre").toLowerCase(), conv_id: nom, titre: d.conversation_titre || nom, msgs }];
  }
  function pivot(txt) {
    let ent = null; const msgs = [];
    for (const l of txt.split("\n")) { if (!l.trim()) continue; const o = JSON.parse(l); if (o.type === "entete") ent = o; else if (o.type === "message") msgs.push({ role: o.role, auteur: o.auteur, ts: o.ts_paris, texte: o.raw_text || "" }); }
    return ent ? [{ ia: ent.source_ai || "autre", conv_id: ent.conv_id, titre: ent.titre, url: ent.url, msgs }] : [];
  }
  // ---------------------------------------------------------------- formats ajoutés en v4
  const LABELS = { chatgpt: "ChatGPT", claude: "Claude", gemini: "Gemini", grok: "Grok", deepseek: "DeepSeek", mistral: "Le Chat (Mistral)",
    perplexity: "Perplexity", copilot: "Copilot", euria: "Euria", autre: "Autre", conference: "Conférence multi-IA" };
  const IAS_CONNUES = ["chatgpt", "claude", "gemini", "grok", "deepseek", "mistral", "perplexity", "copilot", "euria"];
  function deviner(nom, texte) {
    const n = String(nom || "").toLowerCase();
    for (const k of IAS_CONNUES) if (n.includes(k)) return k;
    if (/le ?chat|vibe/.test(n)) return "mistral";
    if (/openai/.test(n)) return "chatgpt";
    if (/anthropic/.test(n)) return "claude";
    if (/bard|takeout|myactivity|mon ?activit/.test(n)) return "gemini";
    const t = String(texte || "").slice(0, 4000).toLowerCase();
    for (const k of IAS_CONNUES) if (t.includes(k)) return k;
    return "autre";
  }
  // hachage FNV-1a (déduplication des messages ; pas un usage cryptographique)
  function fnv(s) { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return ("0000000" + (h >>> 0).toString(16)).slice(-8); }
  // v4.0.3 : SHA-256 synchrone (UTF-8) pour l'empreinte des messages importés — remplace l'ancienne empreinte FNV-1a 32 bits
  // (collisions possibles). Pas d'usage cryptographique de sécurité : identité des messages, comme compiler.py (hashlib.sha256).
  const K256 = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  function sha256(s) {
    const o = new TextEncoder().encode(String(s)), l = o.length, n = ((l + 9 + 63) >> 6) << 6, b = new Uint8Array(n);
    b.set(o); b[l] = 0x80; const dv = new DataView(b.buffer); dv.setUint32(n - 8, Math.floor(l / 0x20000000)); dv.setUint32(n - 4, (l << 3) >>> 0);
    const H = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]), W = new Uint32Array(64);
    const r = (x, k) => (x >>> k) | (x << (32 - k));
    for (let p = 0; p < n; p += 64) {
      for (let i = 0; i < 16; i++) W[i] = dv.getUint32(p + i * 4);
      for (let i = 16; i < 64; i++) { const s0 = r(W[i-15], 7) ^ r(W[i-15], 18) ^ (W[i-15] >>> 3), s1 = r(W[i-2], 17) ^ r(W[i-2], 19) ^ (W[i-2] >>> 10); W[i] = (W[i-16] + s0 + W[i-7] + s1) | 0; }
      let [a, c, d, e, f, g, h, k] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (k + (r(f, 6) ^ r(f, 11) ^ r(f, 25)) + ((f & g) ^ (~f & h)) + K256[i] + W[i]) | 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & c) ^ (a & d) ^ (c & d))) | 0;
        k = h; h = g; g = f; f = (e + t1) | 0; e = d; d = c; c = a; a = (t1 + t2) | 0;
      }
      H[0] += a; H[1] += c; H[2] += d; H[3] += e; H[4] += f; H[5] += g; H[6] += h; H[7] += k;
    }
    return Array.from(H, (x) => x.toString(16).padStart(8, "0")).join("");
  }
  const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };
  function decoder(s) { return String(s || "").replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e.toLowerCase()] ?? m)); }
  function texteHtml(h) { return decoder(String(h || "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h\d|tr)>/gi, "\n").replace(/<(script|style)[\s\S]*?<\/\1>/gi, "").replace(/<[^>]+>/g, "")).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(); }
  const MOIS = { janv: 0, jan: 0, fevr: 1, fev: 1, feb: 1, mars: 2, mar: 2, avr: 3, apr: 3, mai: 4, may: 4, juin: 5, jun: 5, juil: 6, jul: 6, aout: 7, aug: 7, sept: 8, sep: 8, oct: 9, nov: 10, dec: 11 };
  // dates des pages Takeout (« 1 déc. 2026, 22:05:01 UTC+01:00 », « Dec 1, 2026, 10:05:01 PM CET ») -> ISO Paris
  function dateTexte(s) {
    const t = sansAcc(String(s || "")).toLowerCase();
    let m = t.match(/(\d{1,2})\s+([a-z]{3,5})\.?\s+(\d{4}),?\s+(?:a\s+)?(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(?:utc|gmt)\s*([+-]\d{1,2})(?::?(\d{2}))?)?/);
    if (m && MOIS[m[2]] !== undefined) {
      const off = m[7] !== undefined ? (+m[7]) * 60 + (m[7][0] === "-" ? -1 : 1) * (+(m[8] || 0)) : null;
      const utc = Date.UTC(+m[3], MOIS[m[2]], +m[1], +m[4], +m[5], +(m[6] || 0)) - (off === null ? (/cest|heure d.ete/.test(t) ? 120 : 60) : off) * 60000;
      return iso(utc);
    }
    m = t.match(/([a-z]{3,5})\.?\s+(\d{1,2}),\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/);
    if (m && MOIS[m[1]] !== undefined) {
      let h = +m[4]; if (m[7] === "pm" && h < 12) h += 12; if (m[7] === "am" && h === 12) h = 0;
      return iso(Date.UTC(+m[3], MOIS[m[1]], +m[2], h, +m[5], +(m[6] || 0)) - (/cest/.test(t) ? 120 : 60) * 60000);
    }
    return null;
  }
  // Google Takeout « Mon activité » au format HTML (format par défaut de Takeout)
  function takeoutHtml(html) {
    const parJour = {};
    for (const bloc of String(html).split(/class="outer-cell/).slice(1)) {
      const tete = texteHtml((bloc.match(/class="[^"]*header-cell[^"]*"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || "");
      if (!/gemini|bard/i.test(tete)) continue;
      const cell = (bloc.match(/class="[^"]*content-cell[^"]*"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || "";
      const lignes = texteHtml(cell).split("\n").map((l) => l.trim()).filter(Boolean);
      if (!lignes.length) continue;
      let iDate = lignes.findIndex((l) => dateTexte(l)); const ts = iDate >= 0 ? dateTexte(lignes[iDate]) : null;
      const avant = (iDate >= 0 ? lignes.slice(0, iDate) : lignes.slice(0, 1)).join("\n");
      const apres = (iDate >= 0 ? lignes.slice(iDate + 1) : lignes.slice(1)).join("\n");
      const question = avant.replace(/^(Prompted|Requête envoyée|Requête|A demandé|Demande|Vous avez demandé)\s*:?\s*/i, "").trim();
      const j = (ts || "").slice(0, 10) || "sans-date";
      (parJour[j] = parJour[j] || []);
      if (question) parJour[j].push({ role: "user", auteur: "Moi", ts, texte: question });
      if (apres.trim()) parJour[j].push({ role: "assistant", auteur: "Gemini", ts, texte: apres.trim() });
    }
    return Object.entries(parJour).map(([j, msgs]) => ({ ia: "gemini", conv_id: "takeout-" + j, titre: "Gemini — " + j, msgs: trierTs(msgs) }));
  }
  // DeepSeek : export « mapping » (nœuds avec fragments REQUEST / RESPONSE)
  // 4.0.4 : comme pour ChatGPT, les autres branches (réponse régénérée, question modifiée) sont gardées à part, dans « ↳ branches alternatives »
  function deepseekMapping(d) {
    const versMsgs = (n) => {
      const m = n && n.message, out = []; if (!m || !Array.isArray(m.fragments)) return out;
      for (const f of m.fragments) {
        if (!f || !f.content || /THINK/i.test(f.type || "")) continue;
        const user = /REQUEST|USER/i.test(f.type || "");
        out.push({ role: user ? "user" : "assistant", auteur: user ? "Moi" : "DeepSeek", ts: iso(m.inserted_at), texte: String(f.content) });
      }
      return out;
    };
    return d.filter((c) => c && c.mapping).flatMap((c) => {
      const chemin = cheminCourant(c), msgs = (chemin || Object.values(c.mapping)).flatMap(versMsgs);
      if (!chemin) trierTs(msgs);
      const id = c.id || c.title, url = c.id ? "https://chat.deepseek.com/a/chat/s/" + c.id : null;
      const surChemin = new Set(chemin || []);
      const autres = chemin ? trierTs(Object.values(c.mapping).filter((n) => n && !surChemin.has(n)).flatMap(versMsgs).filter((m) => m.texte.trim())) : [];
      const principal = { ia: "deepseek", conv_id: id, titre: c.title, url, msgs, branchesAlternatives: autres.length };
      return autres.length ? [principal, { ia: "deepseek", conv_id: id + "#branches", titre: "↳ branches alternatives — " + (c.title || "(sans titre)"), url, msgs: autres, estBranches: true }] : [principal];
    });
  }
  // lecture GÉNÉRIQUE d'un JSON inconnu (Perplexity, Mistral, nouveaux formats) : cherche des listes de messages
  const CLES_MSGS = ["messages", "chat_messages", "entries", "turns", "history", "items", "responses", "conversation", "thread", "chat"];
  function texteDe(v) {
    if (v == null) return "";
    if (typeof v === "string") return v;
    if (typeof v === "number") return "";
    if (Array.isArray(v)) return v.map(texteDe).filter(Boolean).join("\n");
    if (typeof v === "object") return texteDe(v.text ?? v.content ?? v.parts ?? v.value ?? v.message ?? v.answer ?? "");
    return "";
  }
  function roleDe(it) {
    const r = String(it.role ?? it.sender ?? (it.author && (it.author.role ?? it.author.name)) ?? it.author ?? it.from ?? it.speaker ?? it.type ?? "").toLowerCase();
    if (/user|human|moi|me$|client|prompt|question|request/.test(r)) return "user";
    if (/assistant|bot|ai|model|ia|answer|response|system|tool|agent|grok|claude|gemini|mistral|perplexity|copilot|deepseek|chatgpt/.test(r)) return "assistant";
    return null;
  }
  function msgsDeListe(liste, ia) {
    const out = []; const nomIa = LABELS[ia] || "IA";
    for (const it0 of liste) {
      const it = it0 && typeof it0 === "object" && it0.response && typeof it0.response === "object" ? it0.response : it0;
      if (!it || typeof it !== "object") continue;
      const ts = iso(it.created_at ?? it.createdAt ?? it.create_time ?? it.timestamp ?? it.time ?? it.date ?? it.inserted_at ?? it.updated_at);
      const q = texteDe(it.query ?? it.question ?? it.prompt ?? it.user_query), a = texteDe(it.answer ?? it.response_text ?? it.reply ?? it.completion);
      if (q || a) {
        if (q) out.push({ role: "user", auteur: "Moi", ts, texte: q });
        if (a) out.push({ role: "assistant", auteur: nomIa, ts, texte: a });
        continue;
      }
      const texte = texteDe(it.content ?? it.text ?? it.message ?? it.body ?? it.markdown ?? it.parts);
      if (!texte.trim()) continue;
      const r0 = roleDe(it), role = r0 || "assistant";
      out.push(r0 ? { role, auteur: role === "user" ? "Moi" : nomIa, ts, texte } : { role, auteur: nomIa, ts, texte, roleDevine: true });
    }
    return out;
  }
  function generique(d, nom, iaDevinee) {
    const convs = []; const vus = new Set();
    const ia = iaDevinee || deviner(nom, JSON.stringify(d).slice(0, 4000));
    function visiter(o, prof, parent) {
      if (!o || typeof o !== "object" || prof > 9 || vus.has(o)) return; vus.add(o);
      if (Array.isArray(o)) { for (const x of o) visiter(x, prof + 1, parent); return; }
      for (const k of CLES_MSGS) {
        const v = o[k];
        if (Array.isArray(v) && v.length && v.some((x) => x && typeof x === "object")) {
          const msgs = msgsDeListe(v, ia);
          if (msgs.length) {
            const id = o.id ?? o.uuid ?? o.conversation_id ?? o.thread_id ?? o.slug ?? (nom + "#" + convs.length);
            convs.push({ ia, conv_id: String(id), titre: texteDe(o.title ?? o.name ?? o.thread_title ?? o.subject) || (msgs[0].texte.slice(0, 60)), url: typeof o.url === "string" ? o.url : null, msgs });
            vus.add(v);
          }
        }
      }
      for (const [k, v] of Object.entries(o)) if (v && typeof v === "object" && !vus.has(v)) visiter(v, prof + 1, o);
    }
    visiter(d, 0, null);
    return convs;
  }
  // CSV (Copilot : tableau de bord confidentialité Microsoft ; autres exports tabulaires)
  function lireCsv(txt) {
    const L = []; let ligne = [], champ = "", g = false; txt = String(txt).replace(/^\uFEFF/, "");
    for (let i = 0; i < txt.length; i++) {
      const c = txt[i];
      if (g) { if (c === '"') { if (txt[i + 1] === '"') { champ += '"'; i++; } else g = false; } else champ += c; }
      else if (c === '"') g = true;
      else if (c === "," || c === ";" || c === "\t") { ligne.push(champ); champ = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && txt[i + 1] === "\n") i++; ligne.push(champ); champ = ""; if (ligne.some((x) => x !== "")) L.push(ligne); ligne = []; }
      else champ += c;
    }
    ligne.push(champ); if (ligne.some((x) => x !== "")) L.push(ligne);
    return L;
  }
  function csv(txt, nom) {
    const L = lireCsv(txt); if (L.length < 2) return [];
    const tete = L[0].map((h) => sansAcc(h).toLowerCase().trim());
    const col = (rx) => tete.findIndex((h) => rx.test(h));
    const cT = col(/time|date|horodat|timestamp|cree/), cC = col(/conversation|thread|session|chat ?id|fil/), cR = col(/author|role|sender|speaker|auteur|qui/),
      cA = col(/response|answer|reponse|reply|copilot/), cM = col(/message|text|content|contenu|prompt|query|question|requete/);
    if (cM < 0 && cA < 0) return [];
    const ia = deviner(nom, txt), nomIa = LABELS[ia] || "IA", groupes = {};
    for (const r of L.slice(1)) {
      const ts = cT >= 0 ? iso(r[cT]) : null, g = cC >= 0 && r[cC] ? r[cC] : (ts || "").slice(0, 10) || "sans-date";
      const arr = (groupes[g] = groupes[g] || []);
      if (cA >= 0 && cM >= 0 && cA !== cM) {
        if ((r[cM] || "").trim()) arr.push({ role: "user", auteur: "Moi", ts, texte: r[cM] });
        if ((r[cA] || "").trim()) arr.push({ role: "assistant", auteur: nomIa, ts, texte: r[cA] });
      } else {
        const texte = r[cM >= 0 ? cM : cA] || ""; if (!texte.trim()) continue;
        const role = cR >= 0 ? (roleDe({ role: r[cR] }) || "assistant") : "user";
        arr.push({ role, auteur: role === "user" ? "Moi" : nomIa, ts, texte });
      }
    }
    return Object.entries(groupes).map(([g, msgs]) => ({ ia, conv_id: "csv-" + g, titre: nomIa + " — " + g, msgs: trierTs(msgs) }));
  }
  // COPIER-COLLER : une conversation collée telle quelle (repère « Vous : », « ChatGPT a dit : », « Claude : »…)
  const RX_MOI = /^\s*(vous avez dit|vous|moi|toi|you said|you|user|utilisateur|human|me|question|q)\s*[:：]\s*/i;
  const RX_IA = /^\s*(chatgpt|claude|gemini|grok|mistral|le chat|perplexity|copilot|deepseek|euria|assistant|ia|ai|réponse|reponse|bot|r)\s*(a dit|said)?\s*[:：]\s*/i;
  function coller(texte, ia, titre) {
    texte = String(texte || "").replace(/\r\n?/g, "\n").trim(); if (!texte) return [];
    ia = (ia || "").trim().toLowerCase() || deviner("", texte);
    const nomIa = LABELS[ia] || (ia.charAt(0).toUpperCase() + ia.slice(1));
    const msgs = []; let cur = null;
    for (const l of texte.split("\n")) {
      let m;
      if ((m = l.match(RX_MOI))) { cur = { role: "user", auteur: "Moi", ts: null, texte: l.slice(m[0].length) }; msgs.push(cur); }
      else if ((m = l.match(RX_IA))) { cur = { role: "assistant", auteur: nomIa, ts: null, texte: l.slice(m[0].length) }; msgs.push(cur); }
      else if (cur) cur.texte += "\n" + l;
      else { cur = { role: "copie_ecran", auteur: "Copie", ts: null, texte: l }; msgs.push(cur); }
    }
    msgs.forEach((x) => (x.texte = x.texte.trim()));
    const t = (titre || "").trim() || texte.split("\n").find((x) => x.trim()).replace(RX_MOI, "").replace(RX_IA, "").slice(0, 70);
    return [{ ia, conv_id: "collage-" + fnv(ia + "|" + texte), titre: t, url: null, msgs: msgs.filter((x) => x.texte) }];
  }
  function analyser(nom, texte) {
    const bas = nom.toLowerCase();
    if (bas.endsWith(".jsonl")) { try { return pivot(texte); } catch (e) { return []; } }
    if (bas.endsWith(".json")) {
      let d; try { d = JSON.parse(texte.replace(/^\uFEFF/, "")); } catch (e) { return []; }
      if (Array.isArray(d)) {
        if (d.some((c) => c && c.mapping && Object.values(c.mapping).some((n) => n && n.message && n.message.fragments))) return deepseekMapping(d);
        if (d.some((c) => c && c.mapping)) return chatgpt(d);
        if (d.some((c) => c && c.chat_messages)) return claude(d);
        if (d.some((c) => c && c.header && c.time)) return takeout(d);
        return generique(d, nom);
      }
      if (d && Array.isArray(d.conversations) && d.conversations.some((c) => c && c.conversation && c.responses)) return grok(d);
      if (d && d.messages && d.messages.some && d.messages.some((m) => m && m.fragments)) return deepseek(d);
      if (d && d.echanges) return consigne(d, nom.split("/").pop().replace(/\.json$/i, ""));
      return generique(d, nom);
    }
    if (/\.html?$/i.test(bas)) {
      if (/outer-cell/.test(texte) && /gemini|bard/i.test(texte)) return takeoutHtml(texte);
      const t = texteHtml(texte); if (!t.trim()) return [];
      return coller(t, deviner(nom, t), nom.split("/").pop().replace(/\.html?$/i, ""));
    }
    if (bas.endsWith(".csv")) return csv(texte, nom);
    if (/\.(txt|md)$/i.test(bas)) {
      const court = nom.split("/").pop();
      const r = coller(texte, deviner(nom, texte), court.replace(/\.(txt|md)$/i, ""));
      r.forEach((c) => (c.conv_id = nom));
      return r;
    }
    return [];
  }
  // v4.0.3 : diagnostic quand un fichier ne donne aucune conversation (au lieu d'un simple « format non reconnu »)
  function raisonEchec(nom, octets) {
    const n = String(nom || "").toLowerCase(), u = octets instanceof Uint8Array ? octets : new Uint8Array(octets || new ArrayBuffer(0));
    const debut = new TextDecoder().decode(u.subarray(0, 8));
    if (debut.startsWith("ELEAIM")) return "c'est déjà une sauvegarde Cortex chiffrée : ouvre-la avec « J'ai déjà une sauvegarde Cortex » sur l'accueil (pas ici)";
    if (debut.startsWith("ELEAID")) return "c'est un correctif de Cortex (.eaid) : il s'applique tout seul à l'ouverture de ta Cortex, pas ici";
    if (debut.startsWith("%PDF") || /\.pdf$/.test(n)) return "les PDF ne sont pas encore lus par la v4 : ouvre le PDF, copie le texte de la conversation et colle-le ci-dessous";
    if (/\.(png|jpe?g|gif|webp|heic|bmp|tiff?)$/.test(n) || [0x89, 0xff, 0x47, 0x52].includes(u[0]) && /^(\x89PNG|\xff\xd8|GIF8|RIFF)/.test(String.fromCharCode(...u.subarray(0, 4))))
      return "les images (captures d'écran) ne sont pas lues : la v4 ne fait pas de reconnaissance de texte (OCR) ; copie-colle plutôt le texte";
    if (/\.json$/.test(n)) { try { JSON.parse(new TextDecoder().decode(u).replace(/^\uFEFF/, "")); } catch (e) { return "JSON invalide ou tronqué (téléchargement incomplet ?) : refais l'export"; } return "JSON lu, mais aucune liste de messages trouvée : ce n'est peut-être pas le fichier des conversations (voir le guide d'import)"; }
    if (/\.html?$/.test(n)) return "page HTML sans conversation reconnue : pour Google Takeout, il faut « Mon activité › Gemini » (voir le guide d'import)";
    if (/\.csv$/.test(n)) return "CSV sans colonnes de messages reconnues (pour Copilot : le CSV du tableau de bord confidentialité)";
    if (!/\.(zip|json|jsonl|txt|md|html?|csv)$/.test(n)) return "type de fichier non pris en charge (formats lus : .zip .json .jsonl .html .csv .txt .md)";
    return "format non reconnu : voir le guide d'import (copier-coller possible)";
  }
  async function lireFichiers(fichiers, log) {
    const convs = [];
    for (const f of fichiers) {
      const buf = await f.arrayBuffer(), u = new Uint8Array(buf);
      const tete = new TextDecoder().decode(u.subarray(0, 6));
      if (tete === "ELEAIM" || tete === "ELEAID") { log(`${f.name} : 0 conversation — ${raisonEchec(f.name, u)}`); continue; }
      let entrees;
      try { entrees = /\.zip$/i.test(f.name) || (u[0] === 0x50 && u[1] === 0x4b && u[2] === 3 && u[3] === 4) ? await dezipper(buf, (t) => log(`${f.name} › ${t}`)) : [{ nom: f.webkitRelativePath || f.name, texte: new TextDecoder().decode(buf) }]; }
      catch (e) { log(`${f.name} : illisible (${e.message || e})`); continue; }
      let n = 0, devines = 0, branches = 0;
      // v4.0.3 : dans une archive d'export qui contient conversations.json, les fichiers annexes ne sont PAS des conversations :
      // chat.html (rendu des mêmes conversations → doublons parasites), user(s).json, projects.json, message_feedback.json…
      if (entrees.length > 1 && entrees.some((e) => /(^|\/)conversations\.json$/i.test(e.nom))) {
        const annexes = entrees.filter((e) => /(^|\/)(chat\.html|users?\.json|projects\.json|memories\.json|message_feedback\.json|model_comparisons\.json|shared_conversations\.json|group_chats\.json)$/i.test(e.nom));
        if (annexes.length) { log(`${f.name} › ${annexes.length} fichier(s) annexe(s) ignoré(s) (${annexes.map((e) => e.nom.split("/").pop()).join(", ")}) : seules les conversations de conversations.json sont lues`); entrees = entrees.filter((e) => !annexes.includes(e)); }
      }
      for (const e of entrees) { let r = []; try { r = analyser(e.nom, e.texte); } catch (x) { r = []; } n += r.filter((c) => !c.estBranches).length; for (const c of r) { branches += c.branchesAlternatives || 0; for (const m of c.msgs || []) if (m.roleDevine) devines++; } convs.push(...r); }
      log(`${f.name} : ${n} conversation(s) reconnue(s)` + (n ? "" : " — " + (entrees.length === 1 ? raisonEchec(entrees[0].nom, entrees[0].nom === f.name || entrees[0].nom === f.webkitRelativePath ? u : new TextEncoder().encode(entrees[0].texte)) : "aucun fichier de conversations reconnu dans l'archive : voir le guide d'import"))
        + (devines ? ` · ${devines} message(s) sans rôle clair, classé(s) « IA »` : "")
        + (branches ? ` · ${branches} message(s) de branches alternatives (réponses régénérées, questions modifiées) gardé(s) à part, dans « ↳ branches alternatives »` : ""));
    }
    return convs;
  }

  // ---------------------------------------------------------------- écriture dans la base (création OU ajout, sans doublon)
  // v4.0.3 : une même conversation présente deux fois dans un lot (deux exports qui se chevauchent) est FUSIONNÉE (avant : la
  // seconde occurrence était ignorée et ses nouveaux messages perdus). Les doublons sont reconnus par comparaison EXACTE
  // (rôle, horodatage, texte), sans empreinte courte ; la colonne sha256 reçoit un vrai SHA-256 de « rôle|horodatage|texte ».
  const cleMsg = (role, ts, texte) => role + "\u0000" + (ts || "") + "\u0000" + texte;
  function ajouter(d, convs, log = () => {}) {
    let mid = (d.exec("SELECT coalesce(max(id),0) FROM messages")[0] || { values: [[0]] }).values[0][0];
    let cid = (d.exec("SELECT coalesce(max(id),0) FROM conversations")[0] || { values: [[0]] }).values[0][0];
    let nC = 0, nM = 0, nIgnores = 0;
    d.exec("BEGIN");
    const selC = d.prepare("SELECT id FROM conversations WHERE ia=? AND conv_id=?");
    const selH = d.prepare("SELECT role, ts_paris, raw_text FROM messages WHERE conv=?");
    const insC = d.prepare("INSERT INTO conversations (id, conv_id, ia, titre, url, date_debut, date_fin, statut_horodatage, collecteur, origine, nb_messages) VALUES (?,?,?,?,?,?,?,?,?,?,?)");
    const insM = d.prepare("INSERT INTO messages (id, conv, ordre, role, auteur, ts_paris, jour, raw_text, sha256) VALUES (?,?,?,?,?,?,?,?,?)");
    const insF = d.prepare("INSERT INTO msg_fts (rowid, norm) VALUES (?,?)");
    const insT = d.prepare("INSERT INTO titres VALUES (?,?)");
    try {
      for (const c of convs) {
        const msgs = (c.msgs || []).filter((m) => String(m.texte || "").trim());
        if (!msgs.length) continue;
        selC.bind([c.ia, String(c.conv_id)]); const existe = selC.step() ? selC.get()[0] : null; selC.reset();
        // v4.0.3 : dédoublonnage par COMPTE (multi-ensemble) et non par ensemble : un message légitimement répété dans une
        // conversation (« continue », « merci », sans date dans un collage) est gardé autant de fois qu'il apparaît ; seules les
        // occurrences déjà présentes en base sont ignorées (ré-import idempotent, exports qui se chevauchent fusionnés).
        let conv = existe, deja = new Map(), ordre0 = 0;
        if (existe) { selH.bind([existe]); while (selH.step()) { const [r, t, x] = selH.get(); const k = cleMsg(r, t, x); deja.set(k, (deja.get(k) || 0) + 1); ordre0++; } selH.reset(); }
        const nouveaux = msgs.filter((m) => { const k = cleMsg(m.role, m.ts, m.texte), reste = deja.get(k) || 0; if (reste > 0) { deja.set(k, reste - 1); return false; } m._h = sha256(m.role + "|" + (m.ts || "") + "|" + m.texte); return true; });
        if (!nouveaux.length) { nIgnores++; continue; }
        if (!existe) {
          cid++; conv = cid; nC++;
          const ts = msgs.map((m) => m.ts).filter(Boolean).sort();
          insC.run([cid, String(c.conv_id), c.ia, c.titre || "(sans titre)", c.url || null, ts[0] || null, ts[ts.length - 1] || null, ts.length ? "horodatage_export" : "inconnu", "import_v4", "depot", msgs.length]);
          insT.run([cid, norm(c.titre || "")]);
        }
        nouveaux.forEach((m, i) => { mid++; nM++; insM.run([mid, conv, ordre0 + i, m.role, m.auteur, m.ts || null, m.ts ? m.ts.slice(0, 10) : null, m.texte, m._h]); insF.run([mid, norm(m.texte)]); });
      }
      d.exec(`UPDATE conversations SET nb_messages=(SELECT count(*) FROM messages WHERE conv=conversations.id),
        date_debut=coalesce((SELECT min(ts_paris) FROM messages WHERE conv=conversations.id), date_debut), date_fin=coalesce((SELECT max(ts_paris) FROM messages WHERE conv=conversations.id), date_fin)`);
      d.exec("DELETE FROM ia");
      const st = d.exec("SELECT c.ia, count(DISTINCT c.id), count(m.id), min(m.ts_paris), max(m.ts_paris) FROM conversations c JOIN messages m ON m.conv=c.id GROUP BY c.ia");
      for (const [ia, nc, nm, mi, ma] of (st[0] || { values: [] }).values) d.run("INSERT INTO ia VALUES (?,?,?,?,?,?)", [ia, LABELS[ia] || ia.charAt(0).toUpperCase() + ia.slice(1), nc, nm, mi, ma]);
      d.exec("DELETE FROM termes; CREATE VIRTUAL TABLE IF NOT EXISTS temp.vocab USING fts5vocab(main, msg_fts, 'row'); INSERT INTO termes SELECT term, doc FROM temp.vocab WHERE length(term) >= 4 ORDER BY doc DESC LIMIT 40000;");
      const tot = d.exec("SELECT (SELECT count(*) FROM messages), (SELECT count(*) FROM conversations)")[0].values[0];
      for (const [k, v] of [["version_schema", "2.0"], ["fabrique_le", new Date().toISOString()], ["nb_messages", String(tot[0])], ["nb_conversations", String(tot[1])], ["application", "elephantAI v4"]])
        d.run("INSERT OR REPLACE INTO info VALUES (?,?)", [k, v]);
      d.exec("COMMIT");
    } catch (e) { try { d.exec("ROLLBACK"); } catch (x) {} throw e; }
    finally { [selC, selH, insC, insM, insF, insT].forEach((s) => s.free()); }
    log(`Ajouté : ${nC} nouvelle(s) conversation(s), ${nM} message(s)` + (nIgnores ? ` · ${nIgnores} déjà présente(s), ignorée(s)` : "") + ".");
    return { conversations: nC, messages: nM, ignores: nIgnores };
  }
  function baseNeuve(SQL) { const d = new SQL.Database(); d.exec(SCHEMA); return d; }
  async function construire(SQL, fichiers, log, collages = []) {
    const convs = (await lireFichiers(fichiers || [], log)).concat(collages);
    if (!convs.length) throw new Error("aucune conversation reconnue dans ces fichiers (ouvre le guide d'import, ou colle la conversation à la main)");
    const d = baseNeuve(SQL);
    const r = ajouter(d, convs, log);
    log(`Base construite : ${r.conversations} conversations, ${r.messages} messages.`);
    return d;
  }
  return { construire, ajouter, lireFichiers, baseNeuve, analyser, coller, dezipper, norm, csv, takeoutHtml, generique, dateTexte, fnv, sha256, raisonEchec, LIMITES, LABELS };
})();
if (typeof module !== "undefined") module.exports = ElephantVierge;

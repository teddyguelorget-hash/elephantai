// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI 3.0.1 — CORTEX INCRÉMENTALE : applique un « correctif de Cortex » (fichier .eaid, chiffré avec la même phrase) à la Cortex ouverte,
// sans retélécharger ni recompiler les ~57 Mo. Le correctif contient seulement les NOUVEAUX messages / conversations (format pivot v2, append-only).
// Règles : jamais de suppression ni de modification d'un message existant ; un message d'une conversation existante n'est ajouté que si son `ordre`
// dépasse le dernier ordre déjà présent → appliquer deux fois le même correctif ne change rien (idempotent). Fabrication : outils/cortex_delta.py.
"use strict";
const Delta = (() => {
  const nz = (v) => (v === undefined ? null : v);
  const STD = ["type", "ordre", "role", "auteur", "ts_paris", "raw_text", "sha256", "statut", "media_type"];
  const extra = (m) => { const e = {}; for (const k of Object.keys(m)) if (!STD.includes(k)) e[k] = m[k]; return Object.keys(e).length ? JSON.stringify(e) : null; }; // comme compiler.py
  function lire(texte) {
    let tete = null; const convs = []; let cur = null;
    for (const l of texte.split("\n")) {
      if (!l.trim()) continue;
      const o = JSON.parse(l);
      if (o.type === "delta") tete = o;
      else if (o.type === "entete") { cur = { ia: o.source_ai || "autre", conv_id: String(o.conv_id), titre: o.titre || "(sans titre)", url: nz(o.url), label: o.label_ia || null, msgs: [] }; convs.push(cur); }
      else if ((o.type === "message" || o.type === "correction") && cur) cur.msgs.push(o);
    }
    if (!tete) throw new Error("Ce fichier n'est pas un correctif de Cortex (en-tête « delta » absent).");
    return { tete, convs };
  }
  function un(d, sql, p) { const s = d.prepare(sql); try { s.bind(p || []); return s.step() ? s.getAsObject() : null; } finally { s.free(); } }

  /** Applique le correctif (texte déjà déchiffré) à la base sql.js `d`. Renvoie {convs, msgs, ignores}. */
  function appliquer(d, texte) {
    const { tete, convs } = lire(texte);
    const st = { convs: 0, msgs: 0, ignores: 0, ia: new Set(), de: tete.de_version || null, vers: tete.vers_version || null };
    let mid = (un(d, "SELECT COALESCE(MAX(id),0) m FROM messages") || { m: 0 }).m, cid = (un(d, "SELECT COALESCE(MAX(id),0) m FROM conversations") || { m: 0 }).m;
    d.exec("BEGIN");
    try {
      const insC = d.prepare("INSERT INTO conversations (id, conv_id, ia, titre, url, date_debut, date_fin, statut_horodatage, collecteur, origine, nb_messages) VALUES (?,?,?,?,?,?,?,?,?,?,?)");
      const insM = d.prepare("INSERT INTO messages (id, conv, ordre, role, auteur, ts_paris, jour, raw_text, sha256, statut, version, remplace, media_type, extra) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
      const insF = d.prepare("INSERT INTO msg_fts (rowid, norm) VALUES (?,?)");
      const insT = d.prepare("INSERT INTO titres VALUES (?,?)");
      for (const c of convs) {
        let ex = un(d, "SELECT id FROM conversations WHERE ia=? AND conv_id=?", [c.ia, c.conv_id]), id, ordMax = -1;
        if (ex) { id = ex.id; ordMax = (un(d, "SELECT COALESCE(MAX(ordre),-1) m FROM messages WHERE conv=?", [id]) || { m: -1 }).m; }
        const neufs = c.msgs.filter((m) => String(m.raw_text || "").trim() && (ex ? Number(m.ordre) > ordMax : true));
        st.ignores += c.msgs.length - neufs.length;
        if (!neufs.length) continue;
        if (!ex) { id = ++cid; insC.run([id, c.conv_id, c.ia, c.titre, c.url, null, null, "delta", "delta_cortex", "delta", 0]); insT.run([id, ElephantVierge.norm(c.titre)]); st.convs++; }
        const ordreVersId = {};
        for (const m of neufs) {
          mid++; const ts = m.ts_paris || null;
          let remplace = null, version = 1;
          if (m.type === "correction") { version = 2; const o = un(d, "SELECT id FROM messages WHERE conv=? AND ordre=? ORDER BY version LIMIT 1", [id, nz(m.corrige_ordre)]); remplace = o ? o.id : null; }
          insM.run([mid, id, nz(m.ordre), nz(m.role), nz(m.auteur), ts, ts ? ts.slice(0, 10) : null, m.raw_text, nz(m.sha256), nz(m.statut), version, remplace, nz(m.media_type), extra(m)]);
          insF.run([mid, ElephantVierge.norm(m.raw_text)]); ordreVersId[m.ordre] = mid; st.msgs++;
        }
        d.run("UPDATE conversations SET nb_messages=(SELECT COUNT(*) FROM messages WHERE conv=?1), date_debut=(SELECT MIN(ts_paris) FROM messages WHERE conv=?1 AND ts_paris IS NOT NULL), date_fin=(SELECT MAX(ts_paris) FROM messages WHERE conv=?1 AND ts_paris IS NOT NULL) WHERE id=?1", [id]);
        st.ia.add(c.ia);
      }
      [insC, insM, insF, insT].forEach((s) => s.free());
      for (const ia of st.ia) {
        const a = un(d, "SELECT COUNT(*) c, COALESCE(SUM(nb_messages),0) m, MIN(date_debut) p, MAX(date_fin) f FROM conversations WHERE ia=?", [ia]);
        const lab = (convs.find((c) => c.ia === ia) || {}).label || ia.charAt(0).toUpperCase() + ia.slice(1);
        if (un(d, "SELECT id FROM ia WHERE id=?", [ia])) d.run("UPDATE ia SET nb_conversations=?, nb_messages=?, premiere=?, derniere=? WHERE id=?", [a.c, a.m, a.p, a.f, ia]);
        else d.run("INSERT INTO ia VALUES (?,?,?,?,?,?)", [ia, lab, a.c, a.m, a.p, a.f]);
      }
      const tot = un(d, "SELECT (SELECT COUNT(*) FROM messages) m, (SELECT COUNT(*) FROM conversations) c");
      d.run("INSERT OR REPLACE INTO info VALUES ('nb_messages', ?)", [String(tot.m)]); d.run("INSERT OR REPLACE INTO info VALUES ('nb_conversations', ?)", [String(tot.c)]);
      if (st.msgs) { const prev = (un(d, "SELECT valeur v FROM info WHERE cle='deltas_appliques'") || { v: "" }).v; d.run("INSERT OR REPLACE INTO info VALUES ('deltas_appliques', ?)", [(prev ? prev + "," : "") + (st.vers || "?")]); }
      d.exec("COMMIT");
    } catch (e) { try { d.exec("ROLLBACK"); } catch (x) { /* déjà annulé */ } throw e; }
    st.ia = Array.from(st.ia); return st;
  }

  /** Applique tous les correctifs en attente (rangés par ImportCortex) à `d`, puis ré-enregistre la Cortex chiffrée avec la même phrase. */
  async function appliquerEnAttente(d, phrase) {
    if (!(EAI_CONFIG.fonctions && EAI_CONFIG.fonctions.deltaCortex)) return null;
    const en = await idbGet("deltas"); if (!en || !en.length) return null;
    const total = { convs: 0, msgs: 0, ignores: 0, fichiers: 0, erreurs: [] }; let vers = null;
    for (const f of en) {
      try { const clair = await dechiffrer(f.buf, phrase); let st; try { st = appliquer(d, new TextDecoder().decode(clair)); } finally { effacer(clair); } total.convs += st.convs; total.msgs += st.msgs; total.ignores += st.ignores; total.fichiers++; vers = st.vers || vers; }
      catch (e) { total.erreurs.push(f.nom + " : " + (e.message || e)); if (typeof Ameliorations !== "undefined") Ameliorations.noter("erreur", "delta-refuse"); }
    }
    if (total.msgs) await enregistrer(d, phrase, vers);
    if (!total.erreurs.length) await idbPut("deltas", []);
    journal("delta_applique", { fichiers: total.fichiers, convs: total.convs, msgs: total.msgs });
    return total;
  }
  async function enregistrer(d, phrase, vers) {
    const exporte = d.export(); let blob; try { blob = await chiffrer(exporte, phrase); } finally { effacer(exporte); }
    const nb = un(d, "SELECT (SELECT COUNT(*) FROM messages) m, (SELECT COUNT(*) FROM conversations) c");
    const man = { application: "elephantAI (Cortex + correctifs)", version: vers || ("delta-" + new Date().toISOString().replace(/\D/g, "").slice(0, 14)), fabrique_le: new Date().toISOString(), fichier: "cortex.sqlite.gz.enc",
      taille: blob.byteLength, sha256: await sha256hex(blob), nb_messages: nb.m, nb_conversations: nb.c, note: "recompilée localement à partir de la Cortex précédente + correctifs (aucun recalcul complet)" };
    if (PC) await fetch("/api/importer", { method: "POST", body: blob, headers: { "X-EAI-Manifeste": encodeURIComponent(JSON.stringify(man)) } });
    else await garderCortex(blob, man);
  }
  return { lire, appliquer, appliquerEnAttente };
})();

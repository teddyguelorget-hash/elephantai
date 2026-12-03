// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v3.0 — journal de conférence : local, append-only, exportable au format pivot v2 (1 conférence = 1 fichier .jsonl)
// → importable dans le Cortex (outils/importer_journal_conference.py, ou « mode vierge » de l'appli). Rien n'est envoyé nulle part.
"use strict";
const Journal = (() => {
  const NOM = "elephantai-v4-journal", ST = "conf";
  let envoiDisque = Promise.resolve();
  function idb() { return new Promise((ok, ko) => { const r = indexedDB.open(NOM, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }); }
  async function get(k) { const d = await idb(); return new Promise((ok) => { const t = d.transaction(ST).objectStore(ST).get(k); t.onsuccess = () => ok(t.result || null); t.onerror = () => ok(null); }); }
  async function put(k, v) { const d = await idb(); return new Promise((ok, ko) => { const t = d.transaction(ST, "readwrite"); t.objectStore(ST).put(v, k); t.oncomplete = ok; t.onerror = () => ko(t.error); }); }
  async function toutes() { const d = await idb(); return new Promise((ok) => { const t = d.transaction(ST).objectStore(ST).getAll(); t.onsuccess = () => ok(t.result || []); t.onerror = () => ok([]); }); }
  async function sha(s) { const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, "0")).join(""); }
  function parisIso(d = new Date()) {
    const loc = d.toLocaleString("sv-SE", { timeZone: "Europe/Paris" }).replace(" ", "T");
    const dec = Math.round((Date.parse(loc + "Z") - Math.floor(d.getTime() / 1000) * 1000) / 60000), a = Math.abs(dec);
    return loc + (dec < 0 ? "-" : "+") + String(Math.floor(a / 60)).padStart(2, "0") + ":" + String(a % 60).padStart(2, "0");
  }
  async function creer(titre) {
    const quand = parisIso(), id = "conf-" + quand.slice(0, 19).replace(/[-:T]/g, "") + "-" + Math.random().toString(36).slice(2, 6);
    const c = { conv_id: id, titre: titre || "Conférence multi-IA", date_debut: quand, lignes: [] };
    await put(id, c); return c;
  }
  // type : question | envoi_valide | envoi | envoi_annule | reponse | analyse | session_expiree | limite | erreur | info
  // verrou : les envois partent en parallèle, mais le journal s'écrit une ligne à la fois (sinon des lignes se perdraient)
  let verrouJ = Promise.resolve();
  const ajouter = (conv, o) => { const p = verrouJ.then(() => _ajouter(conv, o)); verrouJ = p.catch(() => {}); return p; };
  async function _ajouter(conv, { type, role = "assistant", auteur, texte, extra = {} }) {
    const c = await get(conv); if (!c) throw new Error("journal inconnu : " + conv);
    const ligne = { type: "message", ordre: c.lignes.length, role, auteur, ts_paris: parisIso(), raw_text: String(texte ?? ""), evenement: type, ...extra };
    ligne.sha256 = await sha(ligne.raw_text);
    c.lignes.push(ligne); await put(conv, c);
    if (typeof Ameliorations !== "undefined" && (type === "session_expiree" || type === "limite" || type === "erreur")) Ameliorations.depuisJournal(type, extra.destinataire, extra.code); // seulement le type, l'IA et le code : jamais le texte
    // copie sur disque par le serveur local (PC) : une requête après l'autre, dans l'ordre
    const corps = JSON.stringify({ conv_id: conv, entete: entete(c), ligne });
    envoiDisque = envoiDisque.then(() => fetch("/api/journal", { method: "POST", headers: { "Content-Type": "application/json" }, body: corps }).catch(() => {}));
    return ligne;
  }
  function entete(c) {
    return { type: "entete", conv_id: c.conv_id, source_ai: "conference", titre: c.titre, date_debut: c.date_debut, date_fin: c.lignes.length ? c.lignes[c.lignes.length - 1].ts_paris : c.date_debut,
      statut_horodatage: "horodatage_conference_local", collecteur: "elephantai_v3_conference", origine: "conference_v3" };
  }
  async function exporter(conv) { const c = await get(conv); if (!c) return ""; return [JSON.stringify(entete(c)), ...c.lignes.map((l) => JSON.stringify(l))].join("\n") + "\n"; }
  async function titre(conv, t) { const c = await get(conv); if (c) { c.titre = t; await put(conv, c); } }
  return { creer, ajouter, exporter, lire: get, toutes, parisIso, sha, titre };
})();

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v3.0 — fond de l'extension (event page MV2 sur Firefox Android / service worker MV3 sur PC). Même code des deux côtés.
// Règle d'or : RIEN n'est envoyé à une IA sans un jeton de validation émis après un geste de l'utilisateur, lié au texte exact et au destinataire.
(function () {
  "use strict";
  const api = globalThis.browser || globalThis.chrome;
  const VERSION = "4.0.3";
  const attente = (ms) => new Promise((r) => setTimeout(r, ms));
  const JETON_MINUTES = 5;

  async function sha256hex(s) { const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, "0")).join(""); }
  const alea = () => Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, "0")).join("");
  async function lire(cle, def) { const o = await api.storage.local.get(cle); return o[cle] === undefined ? def : o[cle]; }
  const ecrire = (cle, v) => api.storage.local.set({ [cle]: v });

  // ---------------------------------------------------------------- validation (jetons)
  // Toutes les opérations sur les jetons passent par un verrou : deux envois simultanés ne doivent pas s'écraser (lecture-modification-écriture).
  let chaine = Promise.resolve();
  const verrou = (f) => { const p = chaine.then(f, f); chaine = p.catch(() => {}); return p; };
  async function purger(j) { const t = Date.now(); for (const k of Object.keys(j)) if (j[k].exp < t) delete j[k]; return j; }
  const valider = (m) => verrou(() => _valider(m));
  async function _valider({ site, texte, geste }) {
    if (!geste) return { ok: false, code: "GESTE_REQUIS", message: "Validation refusée : elle doit venir d'un clic de l'utilisateur." };
    const j = await purger(await lire("jetons", {})), id = alea();
    j[id] = { type: "unique", site, h: await sha256hex(site + "|" + texte), exp: Date.now() + JETON_MINUTES * 60000 };
    await ecrire("jetons", j);
    return { ok: true, jeton: id, expire_dans_s: JETON_MINUTES * 60 };
  }
  // Mode automatique : L'utilisateur fixe LUI-MÊME un plafond de messages. Le fond refuse au-delà.
  const autoriserLot = (m) => verrou(() => _autoriserLot(m));
  async function _autoriserLot({ max, sites, minutes, geste }) {
    max = Math.floor(Number(max));
    if (!geste) return { ok: false, code: "GESTE_REQUIS", message: "Le mode automatique doit être activé par un clic de l'utilisateur." };
    if (!(max >= 1 && max <= 200)) return { ok: false, code: "PLAFOND_INVALIDE", message: "Plafond de messages : entre 1 et 200." };
    const j = await purger(await lire("jetons", {})), id = alea();
    j[id] = { type: "lot", restant: max, max, sites: sites || null, exp: Date.now() + (Math.min(Math.max(+minutes || 30, 1), 240)) * 60000 };
    await ecrire("jetons", j);
    return { ok: true, lot: id, max };
  }
  const consommer = (m) => verrou(() => _consommer(m));
  async function _consommer({ jeton, lot, site, texte }) {
    const j = await purger(await lire("jetons", {}));
    if (jeton) {
      const t = j[jeton];
      if (!t || t.type !== "unique") return { ok: false, code: "NON_VALIDE", message: "Jeton de validation inconnu ou expiré : rien n'est envoyé." };
      if (t.site !== site || t.h !== (await sha256hex(site + "|" + texte))) { delete j[jeton]; await ecrire("jetons", j); return { ok: false, code: "TEXTE_MODIFIE", message: "Le texte ou le destinataire ne correspond pas à ce que tu as validé : rien n'est envoyé." }; }
      delete j[jeton]; await ecrire("jetons", j); return { ok: true };
    }
    if (lot) {
      const t = j[lot];
      if (!t || t.type !== "lot") return { ok: false, code: "NON_VALIDE", message: "Lot automatique inconnu ou expiré : rien n'est envoyé." };
      if (t.sites && !t.sites.includes(site)) return { ok: false, code: "NON_VALIDE", message: "Ce destinataire n'est pas dans le lot automatique validé." };
      if (t.restant <= 0) return { ok: false, code: "PLAFOND_ATTEINT", message: "Plafond du mode automatique atteint (" + t.max + " messages) : arrêt." };
      t.restant -= 1; await ecrire("jetons", j); return { ok: true, restant: t.restant };
    }
    return { ok: false, code: "NON_VALIDE", message: "Aucune validation de l'utilisateur : rien n'est envoyé." };
  }

  // ---------------------------------------------------------------- onglets
  function configDe(site, cfg) {
    if (cfg) return Object.assign({ perso: true }, cfg, { id: site });
    const s = EAI_SITES.SITES.find((x) => x.id === site);
    return s || null;
  }
  // IA intégrées : par nom d'hôte. IA ajoutées à la main : par origine + chemin de l'adresse donnée (les motifs ignorent le port).
const motifs = (c) => { if (c.hosts && c.hosts.length) return c.hosts.map((h) => "*://" + h + "/*"); const u = new URL(c.url); return [u.protocol + "//" + u.hostname + u.pathname + "*"]; };
  async function onglet(c, ouvrir, nouvelle) {
    let t = (await api.tabs.query({ url: motifs(c) }))[0];
    if (t && nouvelle && c.url) { await api.tabs.update(t.id, { url: c.url }); await attente(800); t = await api.tabs.get(t.id); }
    if (!t && ouvrir) { t = await api.tabs.create({ url: c.url, active: false }); }
    return t || null;
  }
  async function moteur(tabId, c) {
    const msg = { eai: "cs", op: "ping" };
    if (c.perso) msg.cfg = c;
    const fin = Date.now() + 20000; let injecte = false;
    while (Date.now() < fin) {
      try { const r = await api.tabs.sendMessage(tabId, msg); if (r && r.ok) return true; } catch (e) { /* pas encore de moteur dans la page */ }
      if (c.perso && !injecte) {
        injecte = true;
        try {
          if (api.scripting) await api.scripting.executeScript({ target: { tabId }, files: ["sites.js", "engine.js"] });
          else { await api.tabs.executeScript(tabId, { file: "sites.js" }); await api.tabs.executeScript(tabId, { file: "engine.js" }); }
        } catch (e) { return false; }
      }
      await attente(400);
    }
    return false;
  }
  async function versPage(site, cfg, op, extra = {}, { ouvrir = false, nouvelle = false } = {}) {
    const c = configDe(site, cfg); if (!c) return { ok: false, code: "SITE_INCONNU", message: "IA inconnue : " + site };
    const t = await onglet(c, ouvrir, nouvelle);
    if (!t) return { ok: false, code: "PAS_D_ONGLET", message: "Aucun onglet ouvert pour " + (c.label || site) + ". Ouvre la page (« Se connecter ») puis réessaie." };
    if (!(await moteur(t.id, c))) return { ok: false, code: "MOTEUR_ABSENT", message: "La page de " + (c.label || site) + " ne répond pas (pas chargée, ou site non autorisé pour l'extension).", tabId: t.id };
    const r = await api.tabs.sendMessage(t.id, Object.assign({ eai: "cs", op }, c.perso ? { cfg: c } : {}, extra));
    return Object.assign({ tabId: t.id }, r);
  }

  // ---------------------------------------------------------------- opérations appelées par l'appli
  async function traiter(m) {
    switch (m.op) {
      case "ping": return { ok: true, version: VERSION, plateforme: api.runtime.getManifest().manifest_version === 2 ? "mv2" : "mv3", sites: EAI_SITES.SITES.map((s) => s.id) };
      case "valider": return valider(m);
      case "autoriser_lot": return autoriserLot(m);
      case "verifier": return versPage(m.site, m.cfg, "verifier", {}, { ouvrir: !!m.ouvrir });
      case "photo": return versPage(m.site, m.cfg, "photo");
      case "envoyer": {
        const c = await consommer(m); if (!c.ok) return c;
        const r = await versPage(m.site, m.cfg, "envoyer", { texte: m.texte }, { ouvrir: true, nouvelle: !!m.nouvelle });
        return r;
      }
      case "ouvrir": { const t = await api.tabs.create({ url: m.url, active: true }); return { ok: true, tabId: t.id }; }
      case "ouvrir_options": { await api.runtime.openOptionsPage(); return { ok: true }; }
      case "declarer_sites": await ecrire("sites_perso", m.liste || []); return { ok: true, n: (m.liste || []).length };
      case "permission": {
        const o = { origins: [new URL(m.url).origin + "/*"] };
        return { ok: true, accorde: await api.permissions.contains(o) };
      }
      default: return { ok: false, code: "OP_INCONNUE", message: "opération inconnue : " + m.op };
    }
  }
  api.runtime.onMessage.addListener((m, sender, rep) => {
    if (!m || m.eai !== "app") return false;
    traiter(m).then(rep, (e) => rep({ ok: false, code: "ERREUR", message: String(e && e.message || e) }));
    return true;
  });
  globalThis.__EAI_BG = { traiter, valider, consommer, VERSION };
})();

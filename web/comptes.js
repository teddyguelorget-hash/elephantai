// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v3.0 — « Mes comptes » : une ligne par IA. L'appli ne garde JAMAIS de mot de passe : seulement « connecté / à reconnecter »,
// l'heure de la dernière vérification, et (IA ajoutée à la main) les sélecteurs CSS non secrets. La connexion se fait dans le vrai navigateur.
"use strict";
const Comptes = (() => {
  const CLE = "eai4-comptes";
  let liste = [];
  const slug = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24) || "ia";
  const pourExt = (c) => ({ id: c.id, label: c.label, url: c.url, hosts: [], input: c.sel.input, send: c.sel.send, stop: c.sel.stop, response: c.sel.response, loggedOut: c.sel.loggedOut || [], submit: c.sel.submit || undefined });
  function defauts() {
    const base = EAI_SITES.SITES.map((s) => ({ id: s.id, label: s.label, url: s.url, builtin: true, cortexIa: s.cortexIa, transport: "auto", participe: false, etat: "inconnu", etat_ts: null, etat_raison: "", note: s.compteCommun || (s.connexion_google ? "Connexion Google : à faire dans ton vrai navigateur, pas dans une fenêtre intégrée." : s.connexion_email ? "Connexion par e-mail possible." : "") }));
    base.push({ id: "uia", label: EAI_SITES.UIA.label, url: "", builtin: true, cortexIa: ["uia"], transport: "uia", participe: false, etat: "inconnu", etat_ts: null, etat_raison: "", uia: { ...UiaAdaptateur.DEFAUT }, note: "Case prête et vide pour l'IA locale (locale ou bot distant)." });
    return base;
  }
  function charger() {
    let sauve = []; try { sauve = JSON.parse(localStorage.getItem(CLE) || "[]"); } catch (e) { sauve = []; }
    const d = defauts(), parId = new Map(sauve.map((c) => [c.id, c]));
    liste = d.map((x) => Object.assign(x, pick(parId.get(x.id))));
    for (const c of sauve) if (!c.builtin && !liste.find((x) => x.id === c.id)) liste.push(c);
    return liste;
  }
  const pick = (o) => (o ? { transport: o.transport, participe: o.participe, etat: o.etat, etat_ts: o.etat_ts, etat_raison: o.etat_raison, uia: o.uia } : {});
  function sauver() { // aucun champ secret n'existe dans ces objets
    localStorage.setItem(CLE, JSON.stringify(liste.map((c) => { const o = { ...c }; return o; })));
  }
  const tous = () => liste;
  const get = (id) => liste.find((c) => c.id === id);
  function maj(id, patch) { const c = get(id); if (c) { Object.assign(c, patch); sauver(); } return c; }
  function ajouter({ label, url, input, send, response, stop, cortex }) {
    label = String(label || "").trim(); if (!label) return { ok: false, message: "Donne un nom à l'IA." };
    let u; try { u = new URL(String(url || "").trim()); if (!/^https?:$/.test(u.protocol)) throw 0; } catch (e) { return { ok: false, message: "Adresse web invalide (http:// ou https://)." }; }
    const lst = (s) => String(s || "").split("\n").map((x) => x.trim()).filter(Boolean);
    if (!lst(input).length || !lst(response).length) return { ok: false, message: "Il faut au moins un sélecteur pour la zone de saisie et un pour la réponse." };
    let id = slug(label), n = 2; while (get(id)) id = slug(label) + "-" + n++;
    const c = { id, label, url: u.href, builtin: false, cortexIa: [String(cortex || "").trim() || id], transport: "auto", participe: false, etat: "inconnu", etat_ts: null, etat_raison: "",
      sel: { input: lst(input), send: lst(send), response: lst(response), stop: lst(stop), submit: lst(send).length ? undefined : "enter" }, note: "IA ajoutée à la main." };
    liste.push(c); sauver();
    if (Pont.actif) Pont.appel("declarer_sites", { liste: liste.filter((x) => !x.builtin).map((x) => ({ id: x.id, label: x.label, url: x.url })) });
    return { ok: true, compte: c };
  }
  function retirer(id) { const c = get(id); if (!c || c.builtin) return false; liste = liste.filter((x) => x.id !== id); sauver(); return true; }
  function transport(c) { if (c.transport && c.transport !== "auto") return c.transport; return Pont.actif ? "extension" : "manuel"; }
  async function verifier(id, ouvrir = false) {
    const c = get(id); if (!c) return null;
    const t = transport(c);
    if (t === "uia") {
      const r = await UiaAdaptateur.etat(c.uia);
      return maj(id, r && r.ok ? { etat: "connecte", etat_ts: Date.now(), etat_raison: "UIA répond" } : { etat: "a_reconnecter", etat_ts: Date.now(), etat_raison: (r && r.message) || "UIA injoignable" });
    }
    if (t !== "extension") return maj(id, { etat: "inconnu", etat_ts: Date.now(), etat_raison: "Sans extension : impossible à vérifier (tu envoies à la main)." });
    const r = await Pont.appel("verifier", { site: c.id, cfg: c.builtin ? undefined : pourExt(c), ouvrir });
    if (r && r.ok) return maj(id, { etat: r.etat, etat_ts: Date.now(), etat_raison: r.raison || "" });
    return maj(id, { etat: r && r.code === "PAS_D_ONGLET" ? "inconnu" : "a_reconnecter", etat_ts: Date.now(), etat_raison: (r && r.message) || "pas de réponse" });
  }
  function seConnecter(id) { const c = get(id); if (!c || !c.url) return; if (Pont.actif) Pont.appel("ouvrir", { url: c.url }); else window.open(c.url, "_blank", "noopener"); }
  function heure(ts) { return ts ? new Date(ts).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }) : ""; }
  const ETAT = { connecte: ["ok", "Connecté"], a_reconnecter: ["ko", "À reconnecter"], inconnu: ["inc", "Pas vérifié"] };
  const TRANSPORT = { extension: "extension", manuel: "copier-coller", relais: "relais Agent", uia: "adaptateur UIA" };
  function ligne(c) {
    const [cls, txt] = ETAT[c.etat] || ETAT.inconnu, t = transport(c);
    const uia = c.id === "uia" ? `<div class="cpt-uia"><label>Mode <select data-cpt-champ="uia-mode"><option value="local"${c.uia.mode === "local" ? " selected" : ""}>local (même machine)</option><option value="distant"${c.uia.mode === "distant" ? " selected" : ""}>bot distant</option></select></label>
      <label>Adresse <input type="url" data-cpt-champ="uia-base" placeholder="${c.uia.mode === "local" ? "http://127.0.0.1:8780" : "https://…"}" value="${esc(c.uia.base)}"></label>
      <label>Jeton (facultatif, gardé en mémoire de session seulement) <input type="password" data-cpt-champ="uia-jeton" autocomplete="off"></label></div>` : "";
    return `<div class="cpt" data-cpt="${esc(c.id)}"><div class="cpt-l1"><i class="pt ${cls}" aria-hidden="true"></i><b>${esc(c.label)}</b>
      <span class="cpt-etat ${cls}">${txt}${c.etat_ts ? " · " + heure(c.etat_ts) : ""}</span><span class="cpt-tr">${TRANSPORT[t] || t}</span></div>
      ${c.etat_raison ? `<div class="meta">${esc(c.etat_raison)}</div>` : ""}${c.note ? `<div class="meta">${esc(c.note)}</div>` : ""}${uia}
      <div class="cpt-l2">${c.id === "uia" ? "" : `<label class="meta">Envoi <select data-cpt-champ="transport"><option value="auto"${c.transport === "auto" ? " selected" : ""}>automatique (extension si dispo)</option><option value="manuel"${c.transport === "manuel" ? " selected" : ""}>copier-coller assisté</option><option value="relais"${c.transport === "relais" ? " selected" : ""}>relais Agent (fichiers)</option></select></label>`}<label class="chip"><input type="checkbox" data-cpt-champ="participe"${c.participe ? " checked" : ""}><span>Participe à la conférence</span></label>
      ${c.url ? `<button type="button" class="petit" data-cx-act="seconnecter" data-cx-id="${esc(c.id)}">Se connecter</button>` : ""}
      <button type="button" class="petit" data-cx-act="verifier" data-cx-id="${esc(c.id)}">${c.id === "uia" ? "Tester" : "Vérifier"}</button>
      ${c.builtin ? "" : `<button type="button" class="petit" data-cx-act="retirer" data-cx-id="${esc(c.id)}">Retirer</button>`}</div></div>`;
  }
  function rendre() {
    const zone = document.getElementById("cptListe"); if (!zone) return;
    zone.innerHTML = liste.map(ligne).join("");
    const m = Pont.mode === "direct" ? "extension intégrée (Firefox Android)" : Pont.mode === "postmessage" ? "extension reliée à cette page (PC)" : "aucune extension détectée : copier-coller assisté";
    document.getElementById("cptPont").textContent = "Pont : " + m + (Pont.info ? " · extension " + Pont.info.version + " (" + Pont.info.plateforme + ")" : "") + ".";
  }
  function init() {
    charger(); rendre();
    const v = document.getElementById("v-comptes");
    v.addEventListener("click", async (e) => {
      const b = e.target.closest("button[data-cx-act]"); if (!b) return;
      const id = b.dataset.cxId, a = b.dataset.cxAct;
      if (a === "seconnecter") return seConnecter(id);
      if (a === "verifier") { b.disabled = true; await verifier(id, true); rendre(); return; }
      if (a === "retirer") { if (confirm("Retirer cette IA de la liste ?")) { retirer(id); rendre(); } return; }
    });
    v.addEventListener("change", (e) => {
      const ch = e.target.dataset.cptChamp; if (!ch) return; const id = e.target.closest("[data-cpt]").dataset.cpt, c = get(id);
      if (ch === "participe") maj(id, { participe: e.target.checked });
      if (ch === "transport") { maj(id, { transport: e.target.value }); rendre(); }
      if (ch === "uia-mode") { maj(id, { uia: { ...c.uia, mode: e.target.value } }); rendre(); }
      if (ch === "uia-base") maj(id, { uia: { ...c.uia, base: e.target.value.trim() } });
      if (ch === "uia-jeton") UiaAdaptateur.poserJeton(e.target.value);
      if (typeof Conference !== "undefined") Conference.rendreChoix();
    });
    document.getElementById("formAjout").addEventListener("submit", (e) => {
      e.preventDefault(); const f = new FormData(e.target);
      const r = ajouter({ label: f.get("nom"), url: f.get("adresse"), input: f.get("input"), send: f.get("send"), response: f.get("response"), stop: f.get("stop"), cortex: f.get("cortex") });
      document.getElementById("ajoutMsg").textContent = r.ok ? "Ajoutée : « " + r.compte.label + " ». " + (Pont.actif ? "Autorise-la une fois dans les options de l'extension (bouton ci-dessous)." : "Sans extension, elle marchera en copier-coller.") : r.message;
      document.getElementById("ajoutMsg").className = r.ok ? "meta" : "erreur";
      if (r.ok) { e.target.reset(); rendre(); if (typeof Conference !== "undefined") Conference.rendreChoix(); }
    });
    document.getElementById("btnOptionsExt").addEventListener("click", () => Pont.appel("ouvrir_options"));
  }
  return { init, charger, tous, get, maj, ajouter, retirer, verifier, seConnecter, transport, rendre, pourExt };
})();

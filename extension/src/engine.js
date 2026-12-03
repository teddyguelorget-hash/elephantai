// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v3.0 — moteur de content script (injecté dans la page d'une IA, avec la session DÉJÀ ouverte de la personne).
// Il ne lit JAMAIS de cookie, de mot de passe ni de champ de connexion. Il fait quatre choses : vérifier (« suis-je connecté ? »),
// envoyer (écrit le texte dans la zone de saisie, appuie sur Envoyer), lire (photo de la dernière réponse) et rien d'autre.
// L'envoi n'est appelé que par le fond de l'extension, après un jeton de validation (voir bg-core.js).
(function () {
  "use strict";
  if (globalThis.__EAI_ENGINE) return;
  const api = globalThis.browser || globalThis.chrome;
  const attente = (ms) => new Promise((r) => setTimeout(r, ms));
  let CFG_PERSO = null; // configuration envoyée par le fond (IA ajoutée à la main)

  function config() {
    if (CFG_PERSO) return EAI_SITES.complet(CFG_PERSO);
    const s = EAI_SITES.pourHote(location.hostname);
    return s ? EAI_SITES.complet(s) : null;
  }
  function visible(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect(), st = getComputedStyle(el);
    return st.visibility !== "hidden" && st.display !== "none" && (r.width > 0 || r.height > 0 || el.tagName === "TEXTAREA");
  }
  function tous(sels) { const out = []; for (const s of sels || []) { try { out.push(...document.querySelectorAll(s)); } catch (e) { /* sélecteur invalide : ignoré */ } } return out; }
  function premier(sels, filtre = visible) { for (const s of sels || []) { let l; try { l = Array.from(document.querySelectorAll(s)); } catch (e) { continue; } const v = l.filter(filtre); if (v.length) return v[v.length - 1]; } return null; }
  const textDe = (el) => (el ? (el.innerText ?? el.textContent ?? "") : "").replace(/\u00a0/g, " ").trim();

  function verifier() {
    const c = config();
    if (!c) return { ok: false, etat: "inconnu", raison: "site non configuré" };
    const url = location.href.toLowerCase();
    if ((c.url_connexion || []).some((m) => url.includes(m)) && !premier(c.input)) return { ok: true, etat: "a_reconnecter", raison: "page de connexion" };
    if (tous(c.loggedOut).some(visible)) return { ok: true, etat: "a_reconnecter", raison: "bouton « se connecter » visible" };
    if (!premier(c.input)) return { ok: true, etat: "a_reconnecter", raison: "zone de saisie introuvable (pas connecté, ou page pas chargée, ou sélecteur à corriger)" };
    return { ok: true, etat: "connecte", raison: "zone de saisie présente" };
  }

  function remplir(el, texte) {
    el.focus();
    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
      const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, texte);
      el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: texte }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }
    // contenteditable (ProseMirror, Quill, Lexical…) : on sélectionne tout puis on insère comme une frappe collée.
    const sel = getSelection(), r = document.createRange(); r.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(r);
    let ok = false;
    try { ok = document.execCommand("insertText", false, texte); } catch (e) { ok = false; }
    if (!ok || !textDe(el).includes(texte.slice(0, 20).trim())) {
      try { const dt = new DataTransfer(); dt.setData("text/plain", texte); el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); } catch (e) { /* suite */ }
    }
    if (!textDe(el).includes(texte.slice(0, 20).trim())) { el.textContent = texte; el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: texte })); }
  }
  const lu = (el) => (el.tagName === "TEXTAREA" || el.tagName === "INPUT" ? el.value : textDe(el));

  function occupe(c) {
    if (tous(c.stop).some(visible)) return true;
    if (tous(c.busy).some(visible)) return true;
    return !!document.querySelector('[aria-busy="true"]');
  }
  function reponses(c) { for (const s of c.response) { let l; try { l = Array.from(document.querySelectorAll(s)); } catch (e) { continue; } if (l.length) return l; } return []; }
  function photo() {
    const c = config(); if (!c) return { ok: false, code: "SITE_INCONNU" };
    const l = reponses(c), dernier = l[l.length - 1], texte = textDe(dernier);
    const page = (document.body.innerText || "").toLowerCase();
    const bandeau = (c.limite_texte || []).find((m) => page.includes(m.toLowerCase()) && !texte.toLowerCase().includes(m.toLowerCase()));
    return { ok: true, n: l.length, texte, occupe: occupe(c), limite: bandeau || null, session: verifier().etat };
  }

  async function envoyer(texte) {
    const c = config(); if (!c) return { ok: false, code: "SITE_INCONNU", message: "Cette page n'est pas une IA configurée." };
    const v = verifier();
    if (v.etat !== "connecte") return { ok: false, code: "SESSION_EXPIREE", message: "Session non ouverte ou expirée (" + v.raison + ") : rien n'a été envoyé." };
    const base = photo();
    if (base.limite) return { ok: false, code: "LIMITE", message: "Limite du compte gratuit probable : « " + base.limite + " ». Rien n'a été envoyé." };
    const champ = premier(c.input);
    remplir(champ, texte); await attente(250);
    if (!lu(champ).includes(texte.slice(0, 20).trim())) return { ok: false, code: "SAISIE_ECHEC", message: "Le texte n'a pas pu être écrit dans la zone de saisie. Rien n'a été envoyé." };
    let envoye = false;
    const tBouton = Date.now();
    while (Date.now() - tBouton < 3000) { // le bouton Envoyer s'active après la saisie
      const b = premier(c.send, (e) => visible(e) && !e.disabled && e.getAttribute("aria-disabled") !== "true");
      if (b && c.submit !== "enter") { b.click(); envoye = true; break; }
      if (c.submit === "enter") break;
      await attente(150);
    }
    if (!envoye) { // secours : touche Entrée
      for (const type of ["keydown", "keypress", "keyup"]) champ.dispatchEvent(new KeyboardEvent(type, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    }
    const t0 = Date.now();
    while (Date.now() - t0 < c.envoi_confirme_ms) { // preuve que ça part : la zone se vide ou une réponse apparaît / l'IA est occupée
      await attente(200);
      const p = photo();
      if (lu(champ).trim() === "" || p.n > base.n || p.occupe || p.texte !== base.texte) return { ok: true, envoye: true, base: { n: base.n, texte: base.texte } };
    }
    return { ok: false, code: "ENVOI_NON_CONFIRME", message: "Le bouton a été pressé mais rien ne montre que le message est parti. Vérifie la page ; ne renvoie pas à l'aveugle." };
  }

  const gestion = async (m) => {
    if (m.cfg) CFG_PERSO = m.cfg;
    if (m.op === "ping") return { ok: true, site: (config() || {}).id || null, url: location.href };
    if (m.op === "verifier") return verifier();
    if (m.op === "photo") return photo();
    if (m.op === "envoyer") return envoyer(String(m.texte ?? ""));
    return { ok: false, code: "OP_INCONNUE" };
  };
  api.runtime.onMessage.addListener((m, sender, rep) => {
    if (!m || m.eai !== "cs") return false;
    gestion(m).then(rep, (e) => rep({ ok: false, code: "ERREUR", message: String(e && e.message || e) }));
    return true; // réponse asynchrone (Chrome et Firefox)
  });
  globalThis.__EAI_ENGINE = { verifier, photo, envoyer, remplir, config };
})();

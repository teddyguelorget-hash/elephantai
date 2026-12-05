// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v4 — première base publique (v3.0.1 rendue vierge + importateur, guide d'import, aide hors ligne). Héritage : v2.1 + conférence multi-IA ; interface commune PC (servie par le petit serveur local) et Android (Capacitor).
// Cortex est déchiffré EN MÉMOIRE avec la phrase (WebCrypto) puis ouvert avec sql.js (FTS5). La phrase n'est jamais stockée.
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const VERSION_APPLI = EAI_CONFIG.version; // la version vit dans le fichier VERSION → web/config.js (outils/appliquer_version.py)
let SQL = null, db = null, PC = null, IAS = [], base = "importee"; // "importee" | "vierge"
let aCherche = false; // v2.1 : le grand logo d'accueil se replie dès qu'une recherche a été lancée
const REG_DEF = { connexion: "sans", lien_manifeste: "", cortex: true, google: false, historique: false }; // v4 : aucune connexion par défaut

// ------------------------------------------------------------------ logo animé (v2.1)
const LOGO = { video: $("#logoVideo"), img: $("#logoImg"), reduit: !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches), ko: false };
function logoImmobile() { LOGO.ko = true; if (LOGO.video) { try { LOGO.video.pause(); } catch (e) {} LOGO.video.classList.add("off"); } if (LOGO.img) LOGO.img.classList.remove("off"); }
function logoLire(oui) {
  if (!LOGO.video || LOGO.reduit || LOGO.ko) return;
  try { if (oui) { const p = LOGO.video.play(); if (p && p.catch) p.catch(logoImmobile); } else LOGO.video.pause(); } catch (e) { logoImmobile(); }
}
if (LOGO.video) {
  if (LOGO.reduit) logoImmobile();
  else { LOGO.video.muted = true; LOGO.video.addEventListener("error", logoImmobile); const s = LOGO.video.querySelector("source"); if (s) s.addEventListener("error", logoImmobile); }
}

// ------------------------------------------------------------------ utilitaires
// v4.0.3 : historique des recherches. Par défaut il reste en MÉMOIRE (perdu à la fermeture) : le stockage du navigateur n'est pas
// chiffré, et tes recherches en disent long. Réglages › « Garder mes recherches récentes sur cet appareil » le rend persistant.
let histMemoire = [];
function lireHist() { if (!reglages().historique) return histMemoire; try { return JSON.parse(localStorage.getItem("eai4-hist") || "[]"); } catch (e) { return []; } }
function ecrireHist(h) { histMemoire = h; if (reglages().historique) localStorage.setItem("eai4-hist", JSON.stringify(h)); else localStorage.removeItem("eai4-hist"); }
function nettoyerTracesClaires() {
  if (!reglages().historique) localStorage.removeItem("eai4-hist");
  try { const j = JSON.parse(localStorage.getItem("eai4-journal") || "[]"); if (j.some((e) => e && "q" in e)) localStorage.setItem("eai4-journal", JSON.stringify(j.map(({ q, ...r }) => r))); } catch (e) {}
}
function reglages() { try { return { ...REG_DEF, ...JSON.parse(localStorage.getItem("eai4-reglages") || "{}") }; } catch (e) { return { ...REG_DEF }; } }
function sauverReglages(r) { localStorage.setItem("eai4-reglages", JSON.stringify(r)); }
function toast(t, ms = 2200) { const e = $("#toast"); e.textContent = t; e.hidden = false; clearTimeout(e._t); e._t = setTimeout(() => (e.hidden = true), ms); }
function esc(s) { return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
function sansAccents(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
function normQ(s) { return sansAccents(String(s || "").toLowerCase()).replace(/[\u2019\u2018]/g, "'"); }
function normPhrase(p) { return String(p || "").trim().normalize("NFC").replace(/[\u2019\u2018\u02bc]/g, "'"); }
function dateFr(ts) {
  if (!ts) return "date inconnue";
  const d = new Date(ts); if (isNaN(d)) return ts;
  return d.toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: ts.length > 10 ? "short" : undefined }) + " (Paris)";
}
function jourParis(d = new Date()) { return d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }); }
function q1(sql, p = []) { const st = db.prepare(sql); st.bind(p); const r = st.step() ? st.getAsObject() : null; st.free(); return r; }
function qa(sql, p = []) { const st = db.prepare(sql); st.bind(p); const out = []; while (st.step()) out.push(st.getAsObject()); st.free(); return out; }
function iaLabel(id) { const x = IAS.find((i) => i.id === id); return x ? x.label : id; }
async function copier(t) {
  try { await navigator.clipboard.writeText(t); }
  catch (e) { const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
  toast("Copié dans le presse-papiers");
}
// v4.0.3 : seuls les liens http(s) sont ouverts (une url venue d'un fichier importé peut valoir « javascript: » ou « data: »)
function lienSur(url) { try { const u = new URL(String(url || ""), location.href); return /^https?:$/.test(u.protocol) ? u.href : null; } catch (e) { return null; } }
function ouvrirExterne(url) { const u = lienSur(url); if (!u) return toast("Lien ignoré : seuls les liens http(s) s'ouvrent."); window.open(u, "_blank", "noopener,noreferrer"); } // 4.0.4 : noreferrer (le site ouvert ne voit pas d'où vient le clic)
// v4.0.3 : le journal (en clair dans le stockage du navigateur) ne garde plus le TEXTE des recherches, seulement leur nombre de
// résultats ; les anciennes entrées qui en contenaient sont nettoyées au démarrage.
function journal(quoi, d = {}) {
  const j = JSON.parse(localStorage.getItem("eai4-journal") || "[]");
  j.push({ quand: new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris" }), quoi, ...d });
  localStorage.setItem("eai4-journal", JSON.stringify(j.slice(-1000)));
}

// ------------------------------------------------------------------ stockage local (IndexedDB)
function idb() { return new Promise((ok, ko) => { const r = indexedDB.open("elephantai-v4", 1); r.onupgradeneeded = () => r.result.createObjectStore("f"); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }); }
async function idbGet(k) { const d = await idb(); return new Promise((ok) => { const t = d.transaction("f").objectStore("f").get(k); t.onsuccess = () => ok(t.result || null); t.onerror = () => ok(null); }); }
async function idbPut(k, v) { const d = await idb(); return new Promise((ok, ko) => { const t = d.transaction("f", "readwrite"); t.objectStore("f").put(v, k); t.oncomplete = ok; t.onerror = () => ko(t.error); }); }

// ------------------------------------------------------------------ chiffrement (identique à core/eai2.py ; voir docs/ARCHITECTURE.md)
// v1 (lecture seule) : "ELEAIM1" | sel 16 | nonce 12 | AES-256-GCM            (PBKDF2-SHA256 600 000 implicite)
// v2                 : "ELEAIM2" | kdf 1 o | paramètres 4 o | sel 16 | nonce 12 | AES-256-GCM, AAD = les 40 octets d'en-tête
//   kdf 1 = PBKDF2-HMAC-SHA256 : paramètres = itérations u32 BE (lu toujours ; écrit jusqu'à la 4.0.3)
//   kdf 2 = Argon2id (RFC 9106, version 0x13) : paramètres = passes t (1 o) | voies p (1 o) | mémoire en Mio (u16 BE) — écrit depuis la 4.0.4
//   (bibliothèque : web/argon2-wasm.js = hash-wasm 4.13.0, MIT, WebAssembly ; vérifiée contre le vecteur de référence d'Argon2)
// Type "D" (ELEAID1/ELEAID2) = correctif de Cortex, même schéma. Sel et nonce neufs à chaque chiffrement. La phrase n'est jamais journalisée.
const MAGIC = "ELEAIM2", KDF_PBKDF2_SHA256 = 1, KDF_ARGON2ID = 2, ITERATIONS = 600000, ITER_MIN = 600000, ITER_MAX = 10000000, ENTETE_V2 = 40;
const ARGON2 = { t: 3, p: 1, mMio: 64 }; // RFC 9106 §4, 2e choix recommandé (64 Mio) : supportable par un téléphone
const A2_BORNES = { t: [2, 10], p: [1, 4], mMio: [19, 256] }; // hors bornes : refus AVANT tout calcul (en-tête affaibli ou démesuré). 4.0.4 : plafond 256 Mio (le fichier écrit par l'appli en demande 64) : un en-tête truqué ne peut pas saturer la mémoire d'un téléphone
function enteteDe(buf) {
  if (!buf || buf.byteLength < 7 + 16 + 12 + 16) return null;
  const u = new Uint8Array(buf), m = new TextDecoder().decode(u.subarray(0, 7));
  if (!/^ELEAI[MD][12]$/.test(m)) return null;
  const type = m[5], version = +m[6];
  if (version === 1) return { type, version, kdf: KDF_PBKDF2_SHA256, iterations: ITERATIONS, sel: u.slice(7, 23), iv: u.slice(23, 35), aad: null, debut: 35 };
  if (u.byteLength < ENTETE_V2 + 16) return null;
  const dv = new DataView(u.buffer, u.byteOffset + 8, 4), e = { type, version, kdf: u[7], sel: u.slice(12, 28), iv: u.slice(28, 40), aad: u.slice(0, ENTETE_V2), debut: ENTETE_V2 };
  if (e.kdf === KDF_ARGON2ID) e.argon2 = { t: u[8], p: u[9], mMio: dv.getUint16(2, false) };
  else e.iterations = dv.getUint32(0, false);
  return e;
}
function estCortex(buf) { const e = enteteDe(buf); return !!e && e.type === "M"; }
const dansBornes = (v, [a, b]) => Number.isInteger(v) && v >= a && v <= b;
function verifierKdf(e) {
  if (e.kdf === KDF_PBKDF2_SHA256) { if (e.iterations < ITER_MIN || e.iterations > ITER_MAX) throw new Error("En-tête refusé (nombre d'itérations hors limites). Rien n'a été modifié."); return; }
  if (e.kdf === KDF_ARGON2ID) { const a = e.argon2; if (!dansBornes(a.t, A2_BORNES.t) || !dansBornes(a.p, A2_BORNES.p) || !dansBornes(a.mMio, A2_BORNES.mMio)) throw new Error("En-tête refusé (paramètres Argon2id hors limites). Rien n'a été modifié."); return; }
  throw new Error("Format de clé inconnu : mets elephantAI à jour pour ouvrir ce fichier.");
}
// 4.0.4 : effacement des données sensibles (demandé par ChatGPT). effacer() met un tampon à zéro (Uint8Array.fill(0)) ; les mémoires WebAssembly
// d'Argon2id sont remises à zéro dès le calcul fini (argon2idEffacant) ; effacerSensibles() (appelé au verrouillage) met à zéro tout tampon encore inscrit sur la liste. La bibliothèque hash-wasm reste NON modifiée.
const _sensibles = [];
function effacer(t) { try { if (t instanceof ArrayBuffer) t = new Uint8Array(t); if (t && typeof t.fill === "function" && !Object.isFrozen(t)) t.fill(0); } catch (x) {} }
function effacerSensibles() { while (_sensibles.length) effacer(_sensibles.pop()); }
async function argon2idEffacant(H, params) {
  const inst = []; const orig = WebAssembly.instantiate;
  WebAssembly.instantiate = function (...a) { const r = orig.apply(this, a); return Promise.resolve(r).then((x) => { const i = x && x.exports ? x : x && x.instance; if (i && i.exports && i.exports.memory) inst.push(i); return x; }); };
  try { const r = await H.argon2id(params); return r instanceof Uint8Array ? r.slice() : r; } // copie : le résultat « binary » peut être une vue sur la mémoire WebAssembly, qu'on efface juste après
  finally {
    WebAssembly.instantiate = orig;
    for (const i of inst) effacer(new Uint8Array(i.exports.memory.buffer)); // mémoire du calcul remise à zéro dès qu'il est fini (rien n'est gardé en vie jusqu'au verrouillage)
  }
}
async function cleDe(phrase, sel, e = { kdf: KDF_PBKDF2_SHA256, iterations: ITERATIONS }) {
  const p = new TextEncoder().encode(normPhrase(phrase));
  if (e.kdf === KDF_ARGON2ID) {
    const H = globalThis.hashwasm;
    if (!H || !H.argon2id) throw new Error("Module Argon2id absent (web/argon2-wasm.js) : réinstalle elephantAI.");
    let brut;
    try {
      brut = await argon2idEffacant(H, { password: p, salt: sel, iterations: e.argon2.t, parallelism: e.argon2.p, memorySize: e.argon2.mMio * 1024, hashLength: 32, outputType: "binary" });
      return await crypto.subtle.importKey("raw", brut, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
    } finally { effacer(p); if (brut) effacer(brut); } // 4.0.4 : ni la phrase en octets ni la clé brute ne restent en mémoire
  }
  try {
    const b = await crypto.subtle.importKey("raw", p, "PBKDF2", false, ["deriveKey"]);
    return await crypto.subtle.deriveKey({ name: "PBKDF2", salt: sel, iterations: e.iterations, hash: "SHA-256" }, b, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  } finally { effacer(p); }
}
async function dechiffrer(buf, phrase) {
  const e = enteteDe(buf);
  if (!e) throw new Error("Ce fichier n'est pas un fichier elephantAI (ou il est d'une version plus récente : mets l'appli à jour).");
  verifierKdf(e);
  const u = new Uint8Array(buf), cle = await cleDe(phrase, e.sel, e);
  const algo = e.aad ? { name: "AES-GCM", iv: e.iv, additionalData: e.aad } : { name: "AES-GCM", iv: e.iv };
  let clair;
  try { clair = await crypto.subtle.decrypt(algo, cle, u.slice(e.debut)); }
  catch (x) { throw new Error("Phrase incorrecte (ou fichier abîmé). Rien n'a été modifié."); }
  const h = new Uint8Array(clair, 0, 2);
  if (h[0] === 0x1f && h[1] === 0x8b) clair = await new Response(new Blob([clair]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  return clair;
}
// 4.0.4 : écrit en Argon2id ; « kdf: 1 » reste possible (tests, outils) pour produire un fichier lisible par une 4.0.3
async function chiffrer(octets, phrase, kdf = KDF_ARGON2ID) {
  const gz = await new Response(new Blob([octets]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
  const sel = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const entete = new Uint8Array(ENTETE_V2), dv = new DataView(entete.buffer);
  entete.set(new TextEncoder().encode(MAGIC), 0); entete[7] = kdf;
  if (kdf === KDF_ARGON2ID) { entete[8] = ARGON2.t; entete[9] = ARGON2.p; dv.setUint16(10, ARGON2.mMio, false); }
  else dv.setUint32(8, ITERATIONS, false);
  entete.set(sel, 12); entete.set(iv, 28);
  const e = kdf === KDF_ARGON2ID ? { kdf, argon2: ARGON2 } : { kdf, iterations: ITERATIONS };
  let ct; try { ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: entete }, await cleDe(phrase, sel, e), gz); } finally { effacer(gz); }
  const out = new Uint8Array(ENTETE_V2 + ct.byteLength);
  out.set(entete, 0); out.set(new Uint8Array(ct), ENTETE_V2);
  return out.buffer;
}
async function sha256hex(buf) { const h = await crypto.subtle.digest("SHA-256", buf); return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, "0")).join(""); }

// ------------------------------------------------------------------ PC : petit serveur local ; Android : Drive par lien ou import
async function detecterPC() {
  try { const r = await fetch("/api/etat", { cache: "no-store" }); if (!r.ok) return null; const j = await r.json(); return j.plateforme === "pc" ? j : null; }
  catch (e) { return null; }
}
async function telecharger(url) {
  // Android : CapacitorHttp (natif, sans CORS) si présent ; sinon fetch.
  const C = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CapacitorHttp;
  if (C) {
    const r = await C.get({ url, responseType: "arraybuffer" });
    if (r.status >= 400) throw new Error("HTTP " + r.status);
    if (typeof r.data === "string") { const bin = atob(r.data); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
    return r.data;
  }
  const r = await fetch(url, { cache: "no-store" }); if (!r.ok) throw new Error("HTTP " + r.status); return r.arrayBuffer();
}
function lienDirect(url) {
  const m = String(url).match(/\/d\/([\w-]{20,})/) || String(url).match(/[?&]id=([\w-]{20,})/) || String(url).trim().match(/^([\w-]{25,60})$/); // lien Drive OU simple identifiant de fichier
  return m ? `https://drive.usercontent.google.com/download?id=${m[1]}&export=download&confirm=t` : url;
}
function etatMajAndroid(r) { return r.connexion === "avec" && r.lien_manifeste ? "Mise à jour automatique : lien de manifeste réglé (vérifiée à l'ouverture)." : "Mise à jour automatique : aucun lien de manifeste réglé (import manuel)."; }
async function verifierMajAndroid() {
  const r = reglages();
  // 4.0.4 : sans lien réglé, rien à dire sur l'accueil (le Mode Zen reste épuré) ; l'état est affiché dans Réglages (etatMajAndroid)
  if (r.connexion !== "avec" || !r.lien_manifeste) return "";
  try {
    const man = JSON.parse(new TextDecoder().decode(await telecharger(lienDirect(r.lien_manifeste))));
    const local = await idbGet("manifeste");
    if (local && local.sha256 === man.sha256) return `Cortex à jour (version ${man.version}).`;
    if (!man.lien_fichier) return "Nouvelle Cortex annoncée, mais le manifeste ne donne pas le lien du fichier : importe-le à la main.";
    $("#majInfo").textContent = "Téléchargement de la nouvelle Cortex…";
    const buf = await telecharger(lienDirect(man.lien_fichier));
    if (!estCortex(buf) || (await sha256hex(buf)) !== man.sha256) return "Téléchargement incomplet ou différent du manifeste : ancienne Cortex gardée.";
    await garderCortex(buf, man);
    return `Nouvelle Cortex téléchargée (version ${man.version}).`;
  } catch (e) { return "Pas de mise à jour (hors ligne ou lien inaccessible) : " + e.message; }
}
async function garderCortex(buf, man) {
  const ancien = await idbGet("cortex");
  if (ancien) { await idbPut("cortex-precedent", ancien); await idbPut("manifeste-precedent", await idbGet("manifeste")); }
  await idbPut("cortex", buf); aUneBaseAppareil = true;
  await idbPut("manifeste", man || { version: "import-" + jourParis(), sha256: await sha256hex(buf), importe_le: new Date().toISOString() });
}
async function obtenirBlob() {
  if (base === "vierge") return await idbGet("vierge");
  if (PC) {
    const r = await fetch("/api/cortex", { cache: "no-store" });
    if (r.ok) return await r.arrayBuffer();
    return null;
  }
  return await idbGet("cortex");
}

// ------------------------------------------------------------------ ouverture
let editionVierge = false;
async function editionJson() { try { const r = await fetch("edition.json", { cache: "no-store" }); return r.ok && ((await r.json()).edition || "").toLowerCase() === "vierge"; } catch (e) { return false; } }
async function demarrer() {
  SQL = await initSqlJs({ locateFile: (f) => f });
  const r = reglages();
  $("#cCortex").checked = r.cortex; $("#cGoogle").checked = r.google;
  base = localStorage.getItem("eai4-base") || "importee";
  PC = await detecterPC();
  editionVierge = (PC && PC.edition === "vierge") || await editionJson();
  if (!demarrer._v3) { demarrer._v3 = true; await Pont.init(); Comptes.init(); Conference.init(); }
  appliquerConference();
  let info = "";
  if (base === "vierge") info = "Ta base (fabriquée à partir de tes exports).";
  else if (PC) {
    if (PC.maj_disponible && r.connexion === "avec") {
      $("#etat").textContent = "Nouvelle Cortex dans ton dossier de mise à jour : copie…";
      const m = await (await fetch("/api/maj", { method: "POST" })).json();
      PC = await detecterPC();
      info = m.ok ? `Nouvelle Cortex récupérée (version ${m.version}).` : "Mise à jour impossible : " + (m.erreur || "?");
    } else if (PC.cortex_local) info = `Cortex sur ce PC : version ${PC.cortex_local.version || "?"}` + (PC.drive ? " · dossier de mise à jour indiqué" : " · import manuel") + ".";
    else info = PC.drive ? "Dossier de mise à jour indiqué, mais aucune Cortex dedans." : "Aucune Cortex sur ce PC pour l’instant : crée ta base à partir de tes exports, ou importe un fichier Cortex.";
  } else info = await verifierMajAndroid();
  const man = PC ? PC.cortex_local : await idbGet("manifeste");
  const blob = PC ? (PC.cortex_local ? true : null) : await obtenirBlob();
  // une base existe : Cortex importée (Android/PC) OU base fabriquée à partir des exports (« vierge », gardée dans le navigateur, y compris sur PC)
  const aUneBase = !!blob || (base === "vierge" && !!(await idbGet("vierge")));
  aUneBaseAppareil = aUneBase || !!(await idbGet("vierge")) || (!PC && !!(await idbGet("cortex")));
  if (db) return; // v4.0.3 : la démo (ou une base) a été ouverte pendant le chargement : ne pas écraser l'écran ni l'état
  if ((editionVierge || !info) && !aUneBase) info = "Aucune base sur cet appareil pour l'instant : c'est normal au premier lancement. Touche « Créer ma base » (le bouton « ? » explique tout, même sans connexion).";
  $("#ouvrirInfo").textContent = info + (man && man.fabrique_le ? ` Fabriquée le ${dateFr(man.fabrique_le)}.` : "");
  $("#repliInfo").textContent = info;
  replierCortex(aUneBase);
  // 4.0.4 : base présente mais fermée (au lancement ou après le verrouillage automatique) : ne plus dire « ta base est vide »
  $("#premierPasTexte").innerHTML = aUneBase ? "Ta base est sur cet appareil, <b>fermée</b> : entre ta phrase ci-dessous pour l'ouvrir. Pour la compléter avec de nouveaux exports : « Créer ou compléter ma base »."
    : "Ta base est vide au départ. Pour la remplir : <b>1.</b> demande l'export de tes IA, <b>2.</b> dépose les fichiers reçus (ou colle une conversation), <b>3.</b> cherche.";
  $("#formPhrase").hidden = !blob && base !== "vierge";
  $("#etat").textContent = blob ? "Cortex verrouillée : entre ta phrase." : "Pas encore de base sur cet appareil.";
  chips(); montrer(Conference.mode() === "conference" ? "conference" : "ouvrir");
  if (blob) $("#phrase").focus({ preventScroll: true });
  if (!aUneBaseAppareil && !localStorage.getItem("eai4-tuto")) afficherTuto(0); // 1er lancement : l'éléphant se présente
}

// v4.0.2 : sans base sur l'appareil, le bloc « Ouvrir Cortex » est replié derrière « J'ai déjà une sauvegarde Cortex »
// (un nouvel utilisateur n'a pas encore de fichier Cortex : il passe par « Créer ou compléter ma base »). Avec une base : affiché comme avant.
let cortexDeplie = false;
// v4.0.3 : base de DÉMONSTRATION fictive (web/DEMO/), ouverte en mémoire seulement : rien n'est enregistré, rien n'est remplacé.
// La phrase de démo est PUBLIQUE (DEMO/cortex-demo/PHRASE-DEMO.txt) : elle ne protège que des conversations inventées.
const PHRASE_DEMO = "phrase-de-demo-elephantai-publique";
let enDemo = false;
async function ouvrirDemo() {
  $("#ouvrirErreur").textContent = ""; $("#etat").textContent = "Ouverture de la démo fictive…";
  try {
    const r = await fetch("DEMO/cortex.sqlite.gz.enc", { cache: "no-store" }); if (!r.ok) throw new Error("fichier de démo absent de cette édition");
    const buf = await r.arrayBuffer(); if (!estCortex(buf)) throw new Error("fichier de démo illisible");
    if (!SQL) SQL = await initSqlJs({ locateFile: (f) => f });
    const d = new SQL.Database(new Uint8Array(await dechiffrer(buf, PHRASE_DEMO)));
    if (db) db.close(); db = d; enDemo = true;
    IAS = qa("SELECT id, label, nb_conversations, nb_messages, premiere, derniere FROM ia ORDER BY nb_messages DESC");
    journal("ouverture", { base: "demo" });
    apresOuverture();
    toast("Démo fictive ouverte : essaie « pain perdu ». Rien n'est enregistré ; 🔒 pour la refermer.", 5000);
  } catch (e) { $("#etat").textContent = "Pas encore de base sur cet appareil."; $("#ouvrirErreur").textContent = "Démo indisponible : " + (e.message || e); }
}
function replierCortex(aUneBase) {
  const ouvert = aUneBase || cortexDeplie;
  $("#cortexRepli").hidden = aUneBase;
  $("#ouvrirInfo").hidden = !aUneBase; // sans base, le message d'état est déjà affiché au-dessus du bouton (#repliInfo)
  $("#blocCortex").hidden = !ouvert;
  $("#btnDejaCortex").setAttribute("aria-expanded", ouvert ? "true" : "false");
}
$("#btnDejaCortex").addEventListener("click", () => {
  cortexDeplie = $("#btnDejaCortex").getAttribute("aria-expanded") !== "true";
  replierCortex(false);
  if (cortexDeplie) $("#btnChoisirDrive").focus({ preventScroll: false });
});

async function ouvrir(phrase) {
  $("#ouvrirErreur").textContent = ""; $("#etat").textContent = "Déchiffrement… (10 à 30 s la première fois)";
  progression(null, "Je déchiffre ta base… (10 à 30 s la première fois)");
  try { await ouvrirSansProgression(phrase); } finally { finProgression(); }
}
async function ouvrirSansProgression(phrase) {
  const fin = Ameliorations.chrono("ouverture-cortex");
  const buf = await obtenirBlob();
  if (!buf) throw new Error("Aucune Cortex à ouvrir sur cet appareil.");
  if (!estCortex(buf)) throw new Error("Ce fichier n'est pas une Cortex elephantAI.");
  const clair = await dechiffrer(buf, phrase);
  let d; try { d = new SQL.Database(new Uint8Array(clair)); } finally { effacer(clair); } // la copie en clair hors de sql.js est effacée aussitôt
  const v = d.exec("SELECT valeur FROM info WHERE cle='version_schema'");
  if (!v.length || !String(v[0].values[0][0]).startsWith("2")) { d.close(); throw new Error("Cette Cortex n'est pas au format v2 (c'est peut-être celle de la v1)."); }
  let rapportDelta = null;
  try { rapportDelta = await Delta.appliquerEnAttente(d, phrase); } catch (e) { $("#ouvrirErreur").textContent = "Correctif de Cortex non appliqué : " + (e.message || e); }
  if (db) db.close();
  db = d; enDemo = false; fin();
  if (rapportDelta && rapportDelta.msgs) toast("Correctif de Cortex appliqué : +" + rapportDelta.msgs + " message(s), +" + rapportDelta.convs + " conversation(s).", 5000);
  IAS = qa("SELECT id, label, nb_conversations, nb_messages, premiere, derniere FROM ia ORDER BY nb_messages DESC");
  journal("ouverture", { base });
  apresOuverture();
}

// 4.0.4 : verrouillage automatique après inactivité (demandé par Gemini et ChatGPT). Défaut : 15 min ; Réglages : 5, 15, 30, 60 min ou jamais.
// Refermer = la base déchiffrée quitte la mémoire (comme 🔒) ; la phrase n'est de toute façon jamais gardée. La démo fictive n'est pas concernée.
const VERROU_DEF_MIN = 15;
let derniereActivite = Date.now();
function minutesVerrou() { const v = localStorage.getItem("eai4-verrou-min"), n = v === null ? VERROU_DEF_MIN : Number(v); return Number.isFinite(n) && n >= 0 ? n : VERROU_DEF_MIN; }
function verrouiller() { if (db) db.close(); db = null; effacerSensibles(); enDemo = false; aCherche = false; $("#btnVerrou").hidden = true; $("#res").innerHTML = ""; return demarrer(); }
function verifierVerrou() {
  const m = minutesVerrou();
  if (db && !enDemo && m > 0 && Date.now() - derniereActivite >= m * 60000) { verrouiller(); toast(`Base refermée après ${m >= 1 ? m + " min" : Math.round(m * 60) + " s"} sans activité (Réglages › Verrouillage automatique).`); }
}
["pointerdown", "keydown", "wheel", "touchstart", "input"].forEach((ev) => document.addEventListener(ev, () => { derniereActivite = Date.now(); }, { passive: true, capture: true }));
document.addEventListener("visibilitychange", () => { if (!document.hidden) verifierVerrou(); }); // retour sur l'appli après une longue absence
setInterval(verifierVerrou, 1000);
$("#rVerrou").addEventListener("change", (e) => { localStorage.setItem("eai4-verrou-min", e.target.value); derniereActivite = Date.now(); toast(+e.target.value ? `Verrouillage automatique : après ${e.target.selectedOptions[0].textContent} sans activité.` : "Verrouillage automatique coupé."); });
function apresOuverture() {
  derniereActivite = Date.now();
  const nb = q1("SELECT valeur v FROM info WHERE cle='nb_messages'"), fab = q1("SELECT valeur v FROM info WHERE cle='fabrique_le'");
  // v4.0.3 : le filtre « Statut » et la vue « Médias » ne s'affichent que si la base en contient (sinon : options vides, retirées)
  try { $("#fsStatut").hidden = !q1("SELECT 1 v FROM messages WHERE statut IS NOT NULL LIMIT 1"); } catch (e) { $("#fsStatut").hidden = true; }
  try { $('#onglets [data-v="medias"]').hidden = !q1("SELECT 1 v FROM medias LIMIT 1"); } catch (e) { $('#onglets [data-v="medias"]').hidden = true; }
  $("#etat").textContent = enDemo ? "Démo fictive ouverte (rien n'est enregistré)" : base === "vierge" ? "Base vierge ouverte" : "Cortex ouvert";
  $("#etatDetail").textContent = `${Number(nb ? nb.v : 0).toLocaleString("fr-FR")} messages · ${IAS.length} sources${fab ? " · " + dateFr(fab.v) : ""}`;
  $("#btnVerrou").hidden = false; aCherche = false;
  const r = reglages();
  $("#fIA").innerHTML = IAS.map((i) => `<label><input type="checkbox" class="fIa" value="${esc(i.id)}" checked> ${esc(i.label)} <small class="meta">${i.nb_messages}</small></label>`).join("");
  $$(".fIa").forEach((c) => c.addEventListener("change", resumeFiltres));
  chips();
  montrer(Conference.mode() === "conference" ? "conference" : "recherche");
  $("#res").innerHTML = accueil();
}
function accueil() {
  const lignes = IAS.map((i) => `<li><b>${esc(i.label)}</b> : ${i.nb_conversations} conversations, ${i.nb_messages.toLocaleString("fr-FR")} messages — dernier : ${dateFr(i.derniere)}</li>`).join("");
  return `<div class="carte"><h3>Ce que contient Cortex</h3><ul>${lignes}</ul><p class="meta">Tape un mot : des suggestions apparaissent pendant la frappe. « Par IA » montre l'historique complet de chaque IA, « Ce jour-là » tout ce qui s'est dit un jour donné.</p></div>`;
}

// ------------------------------------------------------------------ recherche
function filtresCourants() {
  const ias = $$(".fIa:checked").map((c) => c.value), tout = ias.length === IAS.length;
  const st = $$(".fSt:checked").map((c) => c.value);
  return { ias: tout ? null : ias, du: $("#fDu").value || null, au: $("#fAu").value || null, st: st.length === 4 ? null : st,
    qui: ($("input[name=fQui]:checked") || {}).value || "", tri: ($("input[name=fTri]:checked") || {}).value || "pertinence" };
}
function resumeFiltres() {
  const f = filtresCourants(), p = [];
  if (f.ias) p.push(`${f.ias.length} IA`); if (f.du || f.au) p.push(`${f.du || "…"} → ${f.au || "…"}`);
  if (f.st) p.push(`statut : ${f.st.join(", ")}`); if (f.qui) p.push(f.qui === "user" ? "mes messages" : "réponses IA");
  $("#resumeFiltres").textContent = p.join(" · ");
}
function termes(q) { return normQ(q).split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 0); }
function requeteFts(q) {
  const t = termes(q); if (!t.length) return null;
  return t.map((x, i) => `"${x}"` + (i === t.length - 1 && x.length >= 2 ? "*" : "")).join(" ");
}
function extrait(texte, q, n = 420) {
  const brut = String(texte || ""), plat = normQ(brut), ts = termes(q).filter((x) => x.length > 1);
  let pos = -1; for (const t of ts) { const p = plat.indexOf(t); if (p >= 0 && (pos < 0 || p < pos)) pos = p; }
  const deb = Math.max(0, pos - 120), bout = brut.slice(deb, deb + n);
  // v4.0.3 : le surlignage est calculé sur le texte BRUT, puis chaque morceau est échappé (avant : <mark> était posé après
  // l'échappement et pouvait couper une entité — « AT&<mark>amp</mark>;T » en cherchant « amp »).
  const x = ((deb > 0 ? "…" : "") + bout + (brut.length > deb + n ? "…" : "")).normalize("NFD"), zones = [];
  for (const t of ts) {
    const rx = new RegExp(t.split("").map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[\\u0300-\\u036f]*").join(""), "gi");
    let m; while ((m = rx.exec(x))) { if (!m[0].length) { rx.lastIndex++; continue; } zones.push([m.index, m.index + m[0].length]); }
  }
  zones.sort((a, b) => a[0] - b[0]);
  let h = "", i = 0;
  for (const [a, b] of zones) { if (b <= i) continue; const d0 = Math.max(a, i); h += esc(x.slice(i, d0)) + "<mark>" + esc(x.slice(d0, b)) + "</mark>"; i = b; }
  return (h + esc(x.slice(i))).normalize("NFC");
}
function chercher(q) {
  q = q.trim(); if (!q) return;
  aCherche = true;
  const r = reglages(); r.cortex = $("#cCortex").checked; r.google = $("#cGoogle").checked; sauverReglages(r);
  const hist = lireHist().filter((x) => x !== q); hist.unshift(q);
  ecrireHist(hist.slice(0, 30)); chips();
  if (r.google) ouvrirExterne("https://www.google.com/search?q=" + encodeURIComponent(q));
  if (!r.cortex) { $("#res").innerHTML = '<p class="meta">Case Cortex décochée : recherche envoyée à Google seulement.</p>'; montrer("recherche"); return; }
  if (!db) { montrer("ouvrir"); return; }
  const fq = requeteFts(q); if (!fq) return;
  const f = filtresCourants(), w = ["msg_fts MATCH ?"], p = [fq];
  if (f.ias) { w.push(`c.ia IN (${f.ias.map(() => "?").join(",") || "''"})`); p.push(...f.ias); }
  if (f.du) { w.push("m.jour >= ?"); p.push(f.du); } if (f.au) { w.push("m.jour <= ?"); p.push(f.au); }
  if (f.st) { const v = f.st.filter((x) => x !== "non_classe"); w.push("(" + [v.length ? `m.statut IN (${v.map(() => "?").join(",")})` : "0", f.st.includes("non_classe") ? "m.statut IS NULL" : "0"].join(" OR ") + ")"); p.push(...v); }
  if (f.qui) { w.push("m.role = ?"); p.push(f.qui); }
  const ordre = f.tri === "recent" ? "m.ts_paris DESC" : f.tri === "ancien" ? "m.ts_paris ASC" : "msg_fts.rank";
  const t0 = performance.now(); let rows;
  try {
    rows = qa(`SELECT m.id, m.conv, m.ordre, m.role, m.auteur, m.ts_paris, substr(m.raw_text,1,60000) raw_text, m.sha256, m.statut, c.ia, c.titre, c.url
      FROM msg_fts JOIN messages m ON m.id = msg_fts.rowid JOIN conversations c ON c.id = m.conv WHERE ${w.join(" AND ")} ORDER BY ${ordre} LIMIT 400`, p);
  } catch (e) { $("#res").innerHTML = `<p class="erreur">Recherche impossible : ${esc(e.message)}</p>`; montrer("recherche"); return; }
  // v4.0.3 : on ne fusionne que des messages DATÉS identiques (même rôle, même date, même texte : le même message importé deux fois).
  // Un « merci » sans date dans deux conversations différentes n'est plus caché.
  const cleRes = (x) => (x.ts_paris && x.sha256 ? x.role + "|" + x.ts_paris + "|" + x.sha256 : "id:" + x.id);
  const vus = new Set(), uniq = rows.filter((x) => { const k = cleRes(x); return vus.has(k) ? false : vus.add(k); }).slice(0, 200);
  const ms = Math.round(performance.now() - t0);
  journal("recherche", { n: uniq.length });
  const parIa = {}; uniq.forEach((x) => (parIa[x.ia] = (parIa[x.ia] || 0) + 1));
  $("#res").innerHTML = `<p class="meta">${uniq.length}${rows.length >= 400 ? "+" : ""} résultat(s) en ${ms} ms (doublons fusionnés) · ` +
    Object.entries(parIa).map(([k, v]) => `${esc(iaLabel(k))} ${v}`).join(" · ") + "</p>" +
    (uniq.length ? uniq.map((x) => carteResultat(x, q)).join("") : `<p>Rien trouvé. Essaie un autre mot, ou élargis les filtres.</p>`);
  montrer("recherche");
}
function carteResultat(x, q) {
  return `<div class="res"><div class="t"><span class="badge" data-ia="${esc(x.ia)}">${esc(iaLabel(x.ia))}</span> ${esc(dateFr(x.ts_paris))} · ${esc(x.auteur || x.role)}
    ${x.statut ? `· <i>${esc(x.statut)}</i>` : ""}</div><div><b>${esc(x.titre || "")}</b></div>
    <div class="texte">${extrait(x.raw_text, q)}</div>
    <div class="actions"><button class="petit" data-fil="${x.conv}" data-cible="${x.id}">Ouvrir le fil</button>
    <button class="petit" data-ctx="${x.id}">Copier le contexte</button>
    ${x.url ? `<button class="petit" data-url="${esc(x.url)}">Ouvrir chez l'IA</button>` : ""}</div></div>`;
}

// ------------------------------------------------------------------ suggestions pendant la frappe
let selSugg = -1, tSugg = null;
function suggestions(v) {
  const box = $("#sugg"); if (!db || v.trim().length < 2) { box.hidden = true; return; }
  const t = termes(v), dernier = t[t.length - 1] || "", debut = v.slice(0, v.toLowerCase().lastIndexOf(dernier.slice(0, 1)) >= 0 ? v.length - dernier.length : v.length);
  const items = [];
  if (dernier.length >= 2) {
    for (const r of qa("SELECT terme FROM termes WHERE terme >= ? AND terme < ? ORDER BY freq DESC LIMIT 7", [dernier, dernier + "\uffff"]))
      items.push({ txt: (debut + r.terme).trim(), info: "mot de Cortex" });
  }
  for (const r of qa("SELECT c.id, c.titre, c.ia FROM titres t JOIN conversations c ON c.id = t.conv WHERE t.titre_norm LIKE ? ORDER BY c.date_fin DESC LIMIT 5", ["%" + normQ(v.trim()) + "%"]))
    items.push({ txt: r.titre, info: "conversation · " + iaLabel(r.ia), conv: r.id });
  for (const h of lireHist()) if (normQ(h).startsWith(normQ(v)) && h !== v) items.push({ txt: h, info: "déjà cherché" });
  if (!items.length) { box.hidden = true; return; }
  box.innerHTML = items.slice(0, 12).map((s, i) => `<div data-i="${i}" ${s.conv ? `data-conv="${s.conv}"` : ""} data-txt="${esc(s.txt)}">${esc(s.txt)} <small>${esc(s.info)}</small></div>`).join("");
  box.hidden = false; selSugg = -1;
}
function chips() {
  // v2.1 : deux rangées séparées. « Recherches récentes » = l'historique réel (localStorage « eai4-hist », 8 dernières) ;
  // « Conversations récentes » = titres des dernières conversations de Cortex (ancien comportement des pastilles 💡).
  let h = lireHist();
  h = h.filter((x) => typeof x === "string" && x.trim()).slice(0, 8);
  $("#recents").innerHTML = h.length ? h.map((x) => `<button type="button" class="chip" data-chip="${esc(x)}" title="Relancer cette recherche"><span class="horo">◷</span>${esc(x)}</button>`).join("")
    : '<span class="meta vide">Tes recherches apparaîtront ici.</span>';
  let sug = [];
  if (db) sug = qa("SELECT titre FROM conversations WHERE ia != 'documents' ORDER BY date_fin DESC LIMIT 6").map((r) => r.titre).filter(Boolean);
  $("#chips").innerHTML = sug.map((x) => `<button type="button" class="chip" data-chip="${esc(x.slice(0, 40))}"><span class="horo">💡</span>${esc(x.slice(0, 40))}</button>`).join("");
  $("#blocIdees").hidden = !sug.length;
}

// ------------------------------------------------------------------ fil complet, contexte
function ouvrirFil(conv, cible = null, page = null) {
  const c = q1("SELECT * FROM conversations WHERE id = ?", [conv]); if (!c) return;
  const TAILLE = 200;
  if (page === null) { const o = cible ? q1("SELECT ordre FROM messages WHERE id=?", [cible]) : null; page = o ? Math.floor(o.ordre / TAILLE) : 0; }
  const msgs = qa("SELECT id, ordre, role, auteur, ts_paris, raw_text, statut, version, remplace, media_type FROM messages WHERE conv=? ORDER BY ordre LIMIT ? OFFSET ?", [conv, TAILLE, page * TAILLE]);
  const pages = Math.ceil(c.nb_messages / TAILLE);
  const nav = pages > 1 ? `<div class="ligne">${page > 0 ? `<button class="petit" data-filpage="${conv}:${page - 1}">◀ messages précédents</button>` : ""}<span class="meta">page ${page + 1}/${pages}</span>${page < pages - 1 ? `<button class="petit" data-filpage="${conv}:${page + 1}">messages suivants ▶</button>` : ""}</div>` : "";
  $("#fil").innerHTML = `<div class="carte"><button class="petit" id="filRetour">◀ retour</button>
    <h3>${esc(c.titre || c.conv_id)}</h3><div class="meta"><span class="badge" data-ia="${esc(c.ia)}">${esc(iaLabel(c.ia))}</span> ${c.nb_messages} messages · du ${esc(dateFr(c.date_debut))} au ${esc(dateFr(c.date_fin))}
    · horodatage : ${esc(c.statut_horodatage || "?")} · collecteur : ${esc(c.collecteur || "?")}</div>
    <div class="actions">${c.url ? `<button class="petit" data-url="${esc(c.url)}">Ouvrir chez l'IA</button>` : ""}<button class="petit" data-ctxconv="${conv}">Copier tout le fil</button></div></div>${nav}` +
    msgs.map((m) => {
      const long = (m.raw_text || "").length > 4000;
      return `<div class="msg ${m.role === "user" ? "user" : ""} ${m.id === cible ? "cible" : ""}" id="m${m.id}"><div class="qui">${esc(m.auteur || m.role)} · ${esc(dateFr(m.ts_paris))}${m.version > 1 ? " · correction (l'original reste)" : ""}${m.media_type ? " · " + esc(m.media_type) : ""}</div>
      <div class="texte">${esc(long ? m.raw_text.slice(0, 4000) + "…" : m.raw_text || (m.media_type ? "[" + m.media_type + " sans texte]" : ""))}</div>
      <div class="actions">${long ? `<button class="petit" data-tout="${m.id}">afficher tout</button>` : ""}<button class="petit" data-ctx="${m.id}">Copier le contexte</button></div></div>`;
    }).join("") + nav;
  montrer("fil", false);
  if (cible) setTimeout(() => { const e = $("#m" + cible); if (e) e.scrollIntoView({ block: "center" }); }, 50);
  else window.scrollTo(0, 0);
}
function contexte(mid, avant = 3, apres = 3) {
  const m = q1("SELECT conv, ordre FROM messages WHERE id=?", [mid]); const c = q1("SELECT * FROM conversations WHERE id=?", [m.conv]);
  const ms = qa("SELECT auteur, role, ts_paris, raw_text FROM messages WHERE conv=? AND ordre BETWEEN ? AND ? ORDER BY ordre", [m.conv, m.ordre - avant, m.ordre + apres]);
  return `[Contexte tiré d'elephantAI — ${iaLabel(c.ia)} — « ${c.titre || c.conv_id} »${c.url ? " — " + c.url : ""}]\n\n` +
    ms.map((x) => `${x.auteur || x.role} (${dateFr(x.ts_paris)}) :\n${x.raw_text}`).join("\n\n---\n\n") + "\n\n[Fin du contexte]";
}

// ------------------------------------------------------------------ par IA
function vueIA() {
  const auj = Date.now();
  $("#iaConvs").innerHTML = "";
  $("#iaListe").innerHTML = IAS.map((i) => {
    const jours = i.derniere ? Math.floor((auj - new Date(i.derniere)) / 86400000) : null;
    return `<div class="carte iacarte" data-ia="${esc(i.id)}"><b>${esc(i.label)}</b><div class="meta">${i.nb_conversations} conversations · ${i.nb_messages.toLocaleString("fr-FR")} messages</div>
    <div class="meta">du ${esc(dateFr(i.premiere))}<br>au ${esc(dateFr(i.derniere))}</div>${jours !== null && jours > 7 && i.id !== "documents" ? `<div class="alerte">⚠ rien de nouveau depuis ${jours} jours : refais un export de cette IA puis « Créer ou compléter ma base »</div>` : ""}</div>`;
  }).join("");
}
function listeConvs(ia, filtre = "", page = 0) {
  const T = 100, p = [ia];
  let w = "c.ia = ?";
  if (filtre) { w += " AND t.titre_norm LIKE ?"; p.push("%" + normQ(filtre) + "%"); }
  const n = q1(`SELECT COUNT(*) n FROM conversations c JOIN titres t ON t.conv=c.id WHERE ${w}`, p).n;
  const rows = qa(`SELECT c.id, c.titre, c.date_debut, c.date_fin, c.nb_messages, c.collecteur FROM conversations c JOIN titres t ON t.conv=c.id WHERE ${w}
    ORDER BY coalesce(c.date_fin, c.date_debut) DESC LIMIT ${T} OFFSET ${page * T}`, p);
  $("#iaListe").innerHTML = "";
  $("#iaConvs").innerHTML = `<div class="carte"><button class="petit" id="iaRetour">◀ toutes les IA</button> <b>${esc(iaLabel(ia))}</b> — ${n} conversation(s)
    <div class="ligne"><input id="iaFiltre" type="search" placeholder="Filtrer par titre…" value="${esc(filtre)}" data-ia="${esc(ia)}"></div></div>` +
    rows.map((r) => `<div class="conv" data-fil="${r.id}"><b>${esc(r.titre || "(sans titre)")}</b><div class="meta">${esc(dateFr(r.date_fin || r.date_debut))} · ${r.nb_messages} messages · ${esc(r.collecteur || "")}</div></div>`).join("") +
    `<div class="ligne">${page > 0 ? `<button class="petit" data-iapage="${esc(ia)}:${page - 1}">◀</button>` : ""}<span class="meta">page ${page + 1}/${Math.max(1, Math.ceil(n / T))}</span>${(page + 1) * T < n ? `<button class="petit" data-iapage="${esc(ia)}:${page + 1}">▶</button>` : ""}</div>`;
}

// ------------------------------------------------------------------ ce jour-là
function vueJour(j) {
  j = j || jourParis(); $("#jDate").value = j;
  const rows = qa("SELECT m.id, m.conv, m.role, m.auteur, m.ts_paris, substr(m.raw_text,1,1200) raw_text, c.ia, c.titre FROM messages m JOIN conversations c ON c.id=m.conv WHERE m.jour = ? ORDER BY m.ts_paris LIMIT 2000", [j]);
  const autres = qa("SELECT substr(jour,1,4) an, COUNT(*) n FROM messages WHERE substr(jour,6) = ? AND jour != ? GROUP BY an ORDER BY an DESC", [j.slice(5), j]);
  $("#jAutres").innerHTML = autres.length ? "Ce même jour, les autres années : " + autres.map((a) => `<button class="lien" data-jour="${a.an}${j.slice(4)}">${a.an} (${a.n})</button>`).join(" ") : "";
  const parConv = new Map(); rows.forEach((r) => { if (!parConv.has(r.conv)) parConv.set(r.conv, []); parConv.get(r.conv).push(r); });
  $("#jRes").innerHTML = `<p class="meta">${rows.length} message(s) le ${esc(new Date(j + "T12:00:00").toLocaleDateString("fr-FR", { dateStyle: "full" }))}, dans ${parConv.size} conversation(s).</p>` +
    [...parConv.values()].map((ms) => `<div class="res"><div class="t"><span class="badge" data-ia="${esc(ms[0].ia)}">${esc(iaLabel(ms[0].ia))}</span> <b>${esc(ms[0].titre || "")}</b> · ${ms.length} message(s)</div>` +
      ms.slice(0, 4).map((m) => `<div class="msg ${m.role === "user" ? "user" : ""}"><div class="qui">${esc(m.auteur || m.role)} · ${esc(dateFr(m.ts_paris))}</div><div class="texte">${esc(m.raw_text.slice(0, 500))}${m.raw_text.length > 500 ? "…" : ""}</div></div>`).join("") +
      `<div class="actions"><button class="petit" data-fil="${ms[0].conv}" data-cible="${ms[0].id}">Ouvrir le fil</button><button class="petit" data-ctx="${ms[0].id}">Copier le contexte</button></div></div>`).join("");
}
function jourVoisin(sens) {
  const j = $("#jDate").value || jourParis();
  const r = sens < 0 ? q1("SELECT MAX(jour) j FROM messages WHERE jour < ?", [j]) : q1("SELECT MIN(jour) j FROM messages WHERE jour > ?", [j]);
  if (r && r.j) vueJour(r.j); else toast("Aucun autre jour actif dans ce sens");
}

// ------------------------------------------------------------------ médias
function vueMedias(f = "") {
  const rows = qa("SELECT * FROM medias WHERE ? = '' OR lower(nom || ' ' || coalesce(chemin_drive,'')) LIKE ? ORDER BY date_modif DESC LIMIT 300", [f, "%" + f.toLowerCase() + "%"]);
  $("#mRes").innerHTML = `<p class="meta">${rows.length} média(s) catalogués (fichiers sur ton Drive ; la lecture demande d'être connecté à ton compte Google).</p>` +
    rows.map((m) => `<div class="res"><b>${esc(m.nom)}</b><div class="meta">${esc(m.chemin_drive || "")} · ${esc(m.mime || "")} · ${m.taille ? Math.round(m.taille / 1048576) + " Mo" : ""}</div>
    <div class="actions">${m.drive_id && /^(video|image|audio)\//.test(m.mime || "") ? `<button class="petit" data-lire="${esc(m.drive_id)}">▶ Lire ici</button>` : ""}
    ${m.lien ? `<button class="petit" data-url="${esc(m.lien)}">Ouvrir sur Drive</button>` : ""}${m.lien_dossier ? `<button class="petit" data-url="${esc(m.lien_dossier)}">Dossier</button>` : ""}</div></div>`).join("");
}

// ------------------------------------------------------------------ réglages + collecte
async function vueReglages() {
  const r = reglages();
  $$("input[name=rCnx]").forEach((x) => (x.checked = x.value === r.connexion));
  $("#rLien").value = r.lien_manifeste || "";
  $("#rConference").checked = conferenceActive(); $("#rHistorique").checked = !!r.historique;
  $("#rVerrou").value = String(minutesVerrou());
  $("#rConfBloc").hidden = EAI_CONFIG.conferenceIncluse === false; $("#rConfAbsente").hidden = EAI_CONFIG.conferenceIncluse !== false;
  $("#rLienBloc").hidden = !!PC; $("#rQuitter").hidden = !PC;
  $("#rDrive").textContent = PC ? (PC.drive ? `Dossier de mise à jour indiqué : ${PC.drive}` : "Aucun dossier de mise à jour indiqué (import manuel).") : etatMajAndroid(r);
  const man = PC ? PC.cortex_local : await idbGet("manifeste");
  $("#rBase").textContent = base === "vierge" ? "Base active : ta base (fabriquée à partir de tes exports)." : `Base active : Cortex importée${man ? " · version " + (man.version || "?") : ""}.`;
  $("#rBascule").textContent = base === "vierge" ? "Passer à la Cortex importée" : "Passer à ma base (exports)";
}
async function enregistrerReglages() {
  const r = reglages();
  r.connexion = ($("input[name=rCnx]:checked") || {}).value || "sans";
  r.lien_manifeste = $("#rLien").value.trim();
  sauverReglages(r);
  localStorage.setItem("eai4-conference", $("#rConference").checked ? "1" : "0"); appliquerConference();
  $("#rOk").textContent = "Réglages enregistrés sur cet appareil."; journal("reglages", { connexion: r.connexion, conference: conferenceActive() });
}
// v4 : la conférence multi-IA est une fonction FACULTATIVE, coupée par défaut (config.js → fonctions.conference ; choix de l'utilisateur dans Réglages)
// 4.0.4 : les binaires officiels n'embarquent pas le module (outils/edition_sans_conference.py → conferenceIncluse: false)
function conferenceActive() { if (EAI_CONFIG.conferenceIncluse === false) return false; const v = localStorage.getItem("eai4-conference"); return v === null ? !!(EAI_CONFIG.fonctions && EAI_CONFIG.fonctions.conference) : v === "1"; }
function appliquerConference() {
  const oui = conferenceActive();
  $("#modeBascule").hidden = !oui; if (!oui) $("#blocConf").hidden = true;
  $$('#onglets [data-v="comptes"], #onglets [data-v="journal"]').forEach((b) => (b.hidden = !oui));
  if (!oui && Conference.mode() === "conference") Conference.setMode("recherche", true);
}
// v4.0.3 : base64 par morceaux (multiples de 3 octets) — plus de grande chaîne binaire intermédiaire avant btoa (moins de mémoire sur Android)
function base64De(u) { const parts = []; for (let i = 0; i < u.length; i += 0xC000) parts.push(btoa(String.fromCharCode.apply(null, u.subarray(i, i + 0xC000)))); return parts.join(""); }
// v4 : exporter la base chiffrée (sauvegarde sur Drive, clé USB, carte SD…) — le fichier reste chiffré, rien n'est envoyé
async function exporterBase() {
  const m = (x) => ($("#rExpMsg").textContent = x);
  if (enDemo) return m("La base de démonstration est fictive : il n'y a rien à exporter. Referme-la (🔒) puis crée ta base.");
  let buf = base === "vierge" ? await idbGet("vierge") : await cortexImportee();
  if (!buf) return m("Aucune base à exporter sur cet appareil.");
  const nom = "cortex-" + jourParis() + ".sqlite.gz.enc";
  const S = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.SelecteurDocument;
  if (S && S.enregistrer) {
    try { const r = await S.enregistrer({ nom, base64: base64De(new Uint8Array(buf)) }); return m(r && r.ok ? `Base enregistrée (${(r.taille / 1048576).toFixed(1)} Mo).` : "Annulé."); }
    catch (e) { return m("Enregistrement impossible : " + (e.message || e)); }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([buf], { type: "application/octet-stream" })); a.download = nom;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  m("Fichier " + nom + " proposé au téléchargement.");
}

// ------------------------------------------------------------------ navigation
function montrer(v, majOnglet = true) {
  $$(".vue").forEach((s) => (s.hidden = s.id !== "v-" + v));
  if (majOnglet) $$("#onglets button").forEach((b) => b.classList.toggle("actif", b.dataset.v === v));
  $("#sugg").hidden = true;
  const grand = v === "ouvrir" || (v === "recherche" && !aCherche);
  document.body.classList.toggle("grand", grand); document.body.classList.toggle("moyen", v === "ouvrir");
  document.body.classList.toggle("cortex-ouvert", !!db);
  // v4.0.3 : tant qu'aucune base n'est ouverte, on cache la barre de recherche, les filtres et les vues sans objet (premier lancement épuré)
  document.body.classList.toggle("sans-base", !db && !conferenceActive());
  // v4.0.3 : « mode Zen » — aucune base sur l'appareil : l'éléphant, sa bulle, « Créer ma base » et des liens discrets, rien d'autre
  const zen = !db && !aUneBaseAppareil && v === "ouvrir" && !conferenceActive();
  document.body.classList.toggle("zen", zen);
  $("#btnVierge").textContent = zen ? "Créer ma base" : "Créer ou compléter ma base";
  if (!db) $("#etatDetail").textContent = "";
  logoLire(grand);
}
let derniereVue = "recherche";
function onglet(v) {
  if (!db && ["recherche", "ia", "jour", "medias"].includes(v)) { montrer("ouvrir"); return; }
  if (v === "conference") return Conference.setMode("conference");
  if (Conference.mode() === "conference" && ["recherche", "ia", "jour", "medias", "reglages", "aide"].includes(v)) Conference.setMode("recherche", true);
  if (v === "ameliorations") Ameliorations.rendre(); if (v === "comptes") Comptes.rendre(); if (v === "journal") Conference.vueJournal();
  derniereVue = v;
  if (v === "ia") vueIA(); if (v === "jour") vueJour($("#jDate").value); if (v === "medias") vueMedias($("#mQ").value);
  if (v === "reglages") vueReglages(); if (v === "aide") ouvrirAide(); if (v === "guide") $("#guideContenu").innerHTML = GuideImport.rendre();
  montrer(v);
}

function ouvrirAide() { if (!ouvrirAide._f) { ouvrirAide._f = true; ElephantAide.rendre($("#aideSmart")); } $("#aide").innerHTML = AIDE; setTimeout(() => { const q = $("#aideQ"); if (q) q.focus({ preventScroll: true }); }, 50); }
// ------------------------------------------------------------------ v4.0.3 : visite guidée (c'est l'éléphant qui parle)
// Un message court par écran. On peut la passer (« Passer ») et la revoir (Aide › « Revoir la visite guidée »).
// Honnête : l'appli ne se connecte à aucun compte ; les liens ouvrent les pages OFFICIELLES d'export dans le navigateur, sur ton clic.
let aUneBaseAppareil = false, etapeTuto = 0;
const LIENS_EXPORT = [["Google Takeout (Gemini)", "https://takeout.google.com/"], ["ChatGPT", "https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data"],
  ["Claude", "https://support.claude.com/en/articles/9450526-export-your-claude-data"]];
const TUTO = [
  { dit: ["Salut, moi c'est l'éléphant !", "Ma trompe rassemble et fouille les conversations que tu me confies : tes exports de ChatGPT, Claude, Gemini, Grok, Le Chat… ou un simple copier-coller."] },
  { dit: ["Ton historique finit par s'effacer ou se perdre ?", "Moi, je n'oublie rien de ce que tu me donnes. Je garde tout, chiffré, chez toi. Pas de compte, pas de serveur."] },
  { android: true, dit: ["Android t'a prévenu en m'installant ?", "C'est normal : je ne viens pas du Play Store, alors Play Protect vérifie et te prévient. Tu as bien fait d'« installer quand même »."], liens: [["Comment vérifier que c'est bien moi", "aide:inst-inconnue"]] },
  { dit: ["D'abord, demande tes exports.", "Chaque IA te donne tes conversations dans un fichier. C'est toi qui le demandes, connecté à ton compte : moi, je ne me connecte nulle part."],
    liens: [...LIENS_EXPORT.map(([t, u]) => [t + " ↗", "url:" + u]), ["Guide pour toutes les IA", "guide"]] },
  { dit: ["Garde tes exports d'origine de côté.", "Sur une clé USB, hors ligne : ils sont en clair. C'est ton filet de sécurité. Moi, je suis ton coffre-fort chiffré de tous les jours."] },
  { dit: ["Tu as un bot ou un assistant ?", "Il peut t'aider à demander et ranger tes exports. Sur ordinateur, il peut même chercher dans ma mémoire, en lecture seule, si tu le branches toi-même. Ce qu'il lit part alors chez son fournisseur, sauf modèle local. Sur téléphone, pas encore."], liens: [["Ce qu'un assistant peut faire", "aide:assistant-ia"]] },
  { dit: ["On y va ?", "Choisis par où commencer. Je reste là, juste en dessous."], liens: [["Créer ma base", "creer"], ["J'ai une sauvegarde Cortex", "sauvegarde"], ["Importer mes exports", "creer"], ["Essayer la démo", "demo"]] },
];
// l'écran Play Protect ne concerne que l'APK Android
if (!(window.Capacitor && typeof Capacitor.getPlatform === "function" && Capacitor.getPlatform() === "android")) TUTO.splice(TUTO.findIndex((t) => t.android), 1);
function afficherTuto(i) {
  etapeTuto = Math.max(0, Math.min(TUTO.length - 1, i)); const t = TUTO[etapeTuto], el = $("#tuto"), fin = etapeTuto === TUTO.length - 1;
  el.innerHTML = `<div class="qui">🐘 L'éléphant · ${etapeTuto + 1}/${TUTO.length}</div>` + t.dit.map((x) => `<p class="dit">${esc(x)}</p>`).join("") +
    (t.liens ? `<div class="liens">${t.liens.map(([txt, act]) => `<button type="button" class="${act === "creer" && txt === "Créer ma base" ? "primaire" : "secondaire"}" data-tuto="${esc(act)}">${esc(txt)}</button>`).join("")}</div>` : "") +
    `<div class="nav"><button type="button" class="passer" data-tuto="passer">${fin ? "Fermer" : "Passer"}</button><span class="points" aria-hidden="true">${TUTO.map((_, k) => `<i class="${k === etapeTuto ? "on" : ""}"></i>`).join("")}</span>` +
    (etapeTuto > 0 ? `<button type="button" class="secondaire" data-tuto="prec">Précédent</button>` : "") + (fin ? "" : `<button type="button" class="primaire" data-tuto="suiv">Suivant</button>`) + `</div>`;
  el.hidden = false;
}
function fermerTuto() { $("#tuto").hidden = true; localStorage.setItem("eai4-tuto", "vu"); }
function actionTuto(a) {
  if (a === "suiv") return afficherTuto(etapeTuto + 1);
  if (a === "prec") return afficherTuto(etapeTuto - 1);
  if (a === "passer") return fermerTuto();
  if (a.startsWith("url:")) return ouvrirExterne(a.slice(4));
  if (a.startsWith("aide:")) { onglet("aide"); return setTimeout(() => { const x = (typeof EAI_AIDE_QR !== "undefined" ? EAI_AIDE_QR : []).find((f) => f.id === a.slice(5)), q = $("#aideQ");
    if (x && q) { q.value = x.q; q.form.requestSubmit(); setTimeout(() => { const f = document.querySelector(`[data-aide-id="${a.slice(5)}"]`); if (f) { f.open = true; f.scrollIntoView({ block: "center" }); } }, 100); } }, 150); }
  fermerTuto();
  if (a === "guide") return onglet("guide");
  if (a === "creer") return ouvrirImport();
  if (a === "demo") return ouvrirDemo();
  if (a === "sauvegarde") { const x = $("#btnDejaCortex"); if (x.getAttribute("aria-expanded") !== "true") x.click(); return x.scrollIntoView({ block: "center" }); }
}
// ------------------------------------------------------------------ v4.0.3 : progression visible (barre + halo qui pulse autour de l'éléphant)
function progression(frac, texte) {
  const p = $("#progression"), t = $("#progTexte"); document.body.classList.add("travail");
  p.hidden = false; p.classList.toggle("indetermine", frac == null);
  if (frac != null) { p.querySelector("i").style.width = Math.round(frac * 100) + "%"; p.setAttribute("aria-valuenow", String(Math.round(frac * 100))); } else p.removeAttribute("aria-valuenow");
  if (texte) { t.textContent = texte; t.hidden = false; }
}
function finProgression() { document.body.classList.remove("travail"); $("#progression").hidden = true; $("#progTexte").hidden = true; $("#progression i").style.width = "0"; }

const AIDE = `<h2>elephantAI v4 — mode d'emploi</h2>
<p><b>Ce que c'est :</b> ta mémoire de toutes tes IA (ChatGPT, Gemini, Claude, Grok, Le Chat, Perplexity, Copilot, DeepSeek…) dans un seul fichier chiffré, <code>cortex.sqlite.gz.enc</code>, sur ton appareil. Sans IA, sans abonnement, sans serveur, sans compte.</p>
<h3>Remplir</h3><p>« Guide d'import » : comment demander l'export officiel de chaque IA. « Créer ou compléter ma base » : dépose les fichiers reçus (.zip, .json, .html, .csv, .txt, .md) ou colle une conversation. On peut en rajouter à tout moment, sans doublon.</p>
<h3>Ouvrir</h3><p>Tape ta phrase de passe. Elle n'est jamais enregistrée ; les apostrophes courbes et les espaces en trop sont acceptés. Une mauvaise phrase est refusée sans rien abîmer.</p>
<h3>Chercher</h3><ul><li>Des suggestions apparaissent pendant la frappe : mots de ta base, titres de conversations, recherches déjà faites.</li>
<li>Case <b>Cortex</b> : cherche dans ta mémoire. Case <b>Google</b> (décochée par défaut) : ouvre aussi Google.</li>
<li><b>Filtres</b> : par IA, période, statut, qui parle, tri.</li></ul>
<h3>Chaque résultat</h3><p><b>Ouvrir le fil</b> : la conversation entière, à l'endroit trouvé. <b>Copier le contexte</b> : le passage avec les messages autour, prêt à coller dans une autre IA. <b>Ouvrir chez l'IA</b> : le lien d'origine quand il existe.</p>
<h3>Par IA · Ce jour-là</h3><p>L'historique complet de chaque IA ; tout ce qui s'est dit un jour donné, toutes IA confondues.</p>
<h3>Sauvegarde : ta Cortex</h3><p>Une Cortex, c'est la <b>sauvegarde chiffrée de ta base</b> : tout ton historique d'IA réuni dans un seul fichier, <code>cortex.sqlite.gz.enc</code>, protégé par ta phrase de passe. Tu n'en as pas au début : tu crées ta base avec « Créer ou compléter ma base », puis l'appli te fabrique ta Cortex quand tu touches « Exporter ma base chiffrée » dans Réglages. Elle sert à retrouver ta base sur un autre appareil ou après une réinstallation.</p><p>Réglages → « Exporter ma base chiffrée » : range le fichier où tu veux (Drive, clé USB, carte SD). Pour le rouvrir ailleurs : sur l'accueil, touche « J'ai déjà une sauvegarde Cortex », puis « Choisir depuis Drive / Fichiers », puis ta phrase.</p>
<h3>Conférence multi-IA (expérimental)</h3><p>Module expérimental, coupé par défaut (Réglages → Fonctions facultatives), proposé pour interpeller les développeurs de modèles de langage. Tu coches des IA, écris une question, et valides chaque envoi : rien ne part sans ton clic. Vérifie les conditions d'utilisation de chaque service avant d'activer. Sans extension : copier-coller assisté.</p>
<h3>Installer sur Android (APK) et Play Protect</h3><ol><li>Copie <code>elephantAI-v4.x.x-release.apk</code> sur le téléphone (câble, clé USB, Drive…) et touche-le dans l'appli Fichiers.</li>
<li>Android demande d'autoriser « Installer des applis inconnues » pour l'appli qui ouvre le fichier (Fichiers, Drive…) : autorise-la, tu pourras la retirer après.</li>
<li><b>Play Protect</b> peut proposer d'analyser l'appli ou afficher « Appli non reconnue / bloquée » : c'est normal pour une appli qui ne vient pas du Play Store. Laisse l'analyse se faire si elle est proposée, puis « Plus de détails » → « Installer quand même ».</li>
<li>Pour vérifier que c'est le vrai fichier : compare son empreinte SHA-256 avec celle du README, ou <code>apksigner verify --print-certs</code> (certificat CN=Teddy Guelorget).</li>
<li>Mise à jour : installe la nouvelle version <b>par-dessus</b> (même signature) ; ta base est gardée. Exporte-la quand même avant, par prudence.</li></ol>
<h3>Responsabilité</h3><p>Chaque utilisateur reste responsable de son usage et du respect des conditions de chaque service d'IA. Hors module conférence (expérimental, coupé par défaut), l'appli n'automatise aucun site et ne contourne aucune protection.</p>
<p class="meta">elephantAI ${VERSION_APPLI} · aucune API payante · aucune connexion par défaut · heures en heure de Paris · licence AGPL-3.0 (ou licence commerciale).</p>`;

// ------------------------------------------------------------------ événements
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button, .conv, .iacarte, .sugg div"); if (!b) return;
  const d = b.dataset;
  if (d.tuto) return actionTuto(d.tuto);
  if (b.closest("#onglets")) return onglet(d.v);
  if (d.fil) return ouvrirFil(+d.fil, d.cible ? +d.cible : null);
  if (d.filpage) { const [c, p] = d.filpage.split(":"); return ouvrirFil(+c, null, +p); }
  if (d.ctx) return copier(contexte(+d.ctx));
  if (d.ctxconv) { const c = +d.ctxconv, n = q1("SELECT COUNT(*) n FROM messages WHERE conv=?", [c]).n; const first = q1("SELECT id FROM messages WHERE conv=? ORDER BY ordre LIMIT 1", [c]); return copier(contexte(first.id, 0, n)); }
  if (d.url) return ouvrirExterne(d.url);
  if (d.tout) { const m = q1("SELECT raw_text FROM messages WHERE id=?", [+d.tout]); b.closest(".msg").querySelector(".texte").textContent = m.raw_text; b.remove(); return; }
  if (d.ia && b.classList.contains("iacarte")) return listeConvs(d.ia);
  if (d.iapage) { const [ia, p] = d.iapage.split(":"); return listeConvs(ia, $("#iaFiltre") ? $("#iaFiltre").value : "", +p); }
  if (d.chip) { $("#q").value = d.chip; return chercher(d.chip); }
  if (d.jour) return vueJour(d.jour);
  if (d.lire) { $("#mLecteur").innerHTML = `<iframe src="https://drive.google.com/file/d/${encodeURIComponent(d.lire)}/preview" allow="autoplay; fullscreen" allowfullscreen></iframe>`; window.scrollTo(0, 0); return; }
  if (d.per !== undefined) { $$("[data-per]").forEach((x) => x.classList.toggle("on", x === b)); const n = +d.per; $("#fAu").value = n ? jourParis() : ""; $("#fDu").value = n ? jourParis(new Date(Date.now() - n * 86400000)) : ""; return resumeFiltres(); }
  if (b.parentElement && b.parentElement.id === "sugg") { $("#sugg").hidden = true; if (d.conv) return ouvrirFil(+d.conv); $("#q").value = d.txt; return chercher(d.txt); }
  switch (b.id) {
    case "filRetour": return onglet(derniereVue);
    case "iaRetour": return vueIA();
    case "btnFiltres": { const f = $("#filtres"); f.hidden = !f.hidden; b.setAttribute("aria-expanded", String(!f.hidden)); b.textContent = f.hidden ? "Filtres ▾" : "Filtres ▴"; return; }
    case "fIAtout": $$(".fIa").forEach((c) => (c.checked = true)); return resumeFiltres();
    case "fIArien": $$(".fIa").forEach((c) => (c.checked = false)); return resumeFiltres();
    case "jPrec": return jourVoisin(-1);
    case "jSuiv": return jourVoisin(1);
    case "jAuj": return vueJour(jourParis());
    case "rSauver": return enregistrerReglages();
    case "rQuitter": await fetch("/api/arret", { method: "POST" }).catch(() => {}); document.body.innerHTML = "<p style='padding:20px'>elephantAI est fermé. Tu peux fermer cet onglet.</p>"; return;
    case "btnAide": case "btnAide2": return onglet("aide");
    case "btnGuide": case "vGuide": case "aideGuide": return onglet("guide");
    case "gAllerImport": return ouvrirImport();
    case "vNouvelle": // v4.0.3 : confirmation ; l'ancienne base est gardée (Réglages › « Revenir à la base précédente »)
      if (!confirm("Créer une NOUVELLE base qui remplacera ta base actuelle sur cet appareil ?\n\nL'ancienne est gardée une fois (Réglages › « Revenir à la base précédente »). Pense à l'exporter avant.")) return;
      vModeAjout = false; vSourceAjout = null; return majVueImport(true);
    case "vAjouterCollage": return ajouterCollage();
    case "vChoisirNatif": return choisirExportsNatif();
    case "rExporter": return exporterBase();
    case "rEffacerHist": histMemoire = []; localStorage.removeItem("eai4-hist"); chips(); return toast("Recherches récentes effacées.");
    case "btnDemo": return ouvrirDemo();
    case "btnTuto": localStorage.removeItem("eai4-tuto"); if (!db) montrer("ouvrir"); else montrer("ouvrir"); afficherTuto(0); return window.scrollTo(0, 0);
    case "btnVerrou": return verrouiller();
    case "btnVierge": return ouvrirImport();
    case "vAnnuler": return montrer("ouvrir");
    case "vCreer": return creerVierge();
    case "rBascule": base = base === "vierge" ? "importee" : "vierge"; localStorage.setItem("eai4-base", base); if (db) db.close(); db = null;
      if (base === "vierge" && !(await idbGet("vierge"))) return montrer("vierge"); return demarrer();
    case "rRevenir": {
      if (PC) { const j = await (await fetch("/api/revenir", { method: "POST" })).json(); toast(j.ok ? "Cortex précédente remise" : (j.erreur || "rien à remettre")); return demarrer(); }
      if (base === "vierge") { // v4.0.3 : la copie « vierge-precedent » (écrite à chaque ajout ou remplacement) est enfin relisible
        const vp = await idbGet("vierge-precedent"); if (!vp) return toast("Pas de base précédente sur cet appareil");
        if (!confirm("Remettre la base précédente (avant le dernier ajout ou remplacement) ? L'actuelle devient à son tour « précédente ».")) return;
        const cur = await idbGet("vierge"); await idbPut("vierge", vp); await idbPut("vierge-precedent", cur);
        if (db) db.close(); db = null; toast("Base précédente remise"); return demarrer();
      }
      const p = await idbGet("cortex-precedent"); if (!p) return toast("Pas de Cortex précédente sur cet appareil");
      const cur = await idbGet("cortex"), curm = await idbGet("manifeste");
      await idbPut("cortex", p); await idbPut("manifeste", await idbGet("manifeste-precedent")); await idbPut("cortex-precedent", cur); await idbPut("manifeste-precedent", curm);
      toast("Cortex précédente remise"); return demarrer();
    }
  }
});
$("#barre").addEventListener("submit", (e) => { e.preventDefault(); $("#sugg").hidden = true; if (Conference.mode() === "conference") return Conference.preparer($("#q").value); chercher($("#q").value); });
$("#q").addEventListener("input", (e) => { clearTimeout(tSugg); tSugg = setTimeout(() => { if (Conference.mode() !== "conference") suggestions(e.target.value); }, 90); });
$("#q").addEventListener("keydown", (e) => {
  const its = $$("#sugg div"); if ($("#sugg").hidden || !its.length) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); selSugg = (selSugg + (e.key === "ArrowDown" ? 1 : -1) + its.length) % its.length; its.forEach((x, i) => x.classList.toggle("sel", i === selSugg)); }
  else if (e.key === "Enter" && selSugg >= 0) { e.preventDefault(); its[selSugg].click(); }
  else if (e.key === "Escape") $("#sugg").hidden = true;
});
document.addEventListener("click", (e) => { if (!e.target.closest(".champ")) $("#sugg").hidden = true; }, true);
$("#rHistorique").addEventListener("change", (e) => { const r = reglages(); r.historique = e.target.checked; sauverReglages(r); ecrireHist(histMemoire.length ? histMemoire : lireHist()); });
["cCortex", "cGoogle"].forEach((id) => $("#" + id).addEventListener("change", () => { const r = reglages(); r.cortex = $("#cCortex").checked; r.google = $("#cGoogle").checked; sauverReglages(r); }));
$$(".fSt, input[name=fQui], input[name=fTri]").forEach((x) => x.addEventListener("change", resumeFiltres));
["fDu", "fAu"].forEach((id) => $("#" + id).addEventListener("change", () => { $$("[data-per]").forEach((x) => x.classList.remove("on")); resumeFiltres(); }));
$("#voirPhrase").addEventListener("change", (e) => ($("#phrase").type = e.target.checked ? "text" : "password"));
$("#formPhrase").addEventListener("submit", async (e) => {
  e.preventDefault(); const p = $("#phrase").value; if (!p.trim()) return;
  const btn = e.submitter || $("#formPhrase button"); btn.disabled = true;
  try { await ouvrir(p); $("#phrase").value = ""; }
  catch (x) { $("#ouvrirErreur").textContent = x.message || String(x); $("#etat").textContent = "Cortex verrouillée."; journal("phrase_refusee"); Ameliorations.noter("gene", "phrase-refusee"); }
  finally { btn.disabled = false; }
});
$("#jDate").addEventListener("change", (e) => vueJour(e.target.value));
$("#mQ").addEventListener("input", (e) => vueMedias(e.target.value));
document.addEventListener("input", (e) => { if (e.target.id === "iaFiltre") { const v = e.target.value, ia = e.target.dataset.ia; clearTimeout(e.target._t); e.target._t = setTimeout(() => { listeConvs(ia, v); const f = $("#iaFiltre"); f.focus(); f.setSelectionRange(v.length, v.length); }, 250); } });
// (import de Cortex : web/import-cortex.js)

// ------------------------------------------------------------------ IMPORT (v4) : créer ou compléter ma base à partir d'exports / de collages
// L'import est une étape séparée de l'index : les fichiers sont lus, convertis en conversations, puis seulement écrits dans la base.
const vZone = $("#vZone"); let vFichiers = [], vCollages = [], vModeAjout = false;
function majPrets() {
  const p = []; if (vFichiers.length) p.push(vFichiers.length + " fichier(s) : " + vFichiers.map((f) => f.name).join(", ")); if (vCollages.length) p.push(vCollages.length + " collage(s)");
  $("#vPrets").textContent = p.length ? "Prêt : " + p.join(" · ") : "Rien de prêt pour l'instant.";
}
// v4.0.3 : « Créer ou compléter ma base » complète la base ACTIVE, y compris une sauvegarde Cortex restaurée (avant : seule la base
// fabriquée depuis des exports était complétée ; après une restauration, l'appli proposait de créer une base neuve, avec une autre
// phrase). La base complétée devient « ma base » ; la Cortex importée d'origine reste intacte.
let vSourceAjout = null; // "vierge" | "cortex" | null
async function cortexImportee() {
  if (PC) return await fetch("/api/cortex", { cache: "no-store" }).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  return await idbGet("cortex");
}
async function sourceAjout() {
  const v = !!(await idbGet("vierge"));
  if (base === "vierge" && v) return "vierge";
  if (await cortexImportee()) return "cortex";
  return v ? "vierge" : null;
}
async function majVueImport(forcerCreation = false) {
  if (!forcerCreation && vModeAjout && !vSourceAjout) vSourceAjout = await sourceAjout();
  if (!vSourceAjout) vModeAjout = false;
  $("#vSource").textContent = vSourceAjout === "cortex" ? "Les conversations seront ajoutées à ta sauvegarde Cortex restaurée (tape SA phrase). Le résultat devient ta base sur cet appareil ; le fichier Cortex d'origine n'est pas modifié."
    : vSourceAjout === "vierge" ? "Les conversations seront ajoutées à ta base." : "";
  $("#vModeCreer").hidden = vModeAjout; $("#vModeAjouter").hidden = !vModeAjout;
  $("#vCreer").textContent = vModeAjout ? "Ajouter à ma base" : "Créer ma base";
  $("#vChoisirNatif").hidden = !(window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.SelecteurDocument);
  majPrets();
}
async function ouvrirImport() { vSourceAjout = await sourceAjout(); vModeAjout = !!vSourceAjout; await majVueImport(); montrer("vierge"); }
vZone.addEventListener("dragover", (e) => { e.preventDefault(); vZone.classList.add("survol"); });
vZone.addEventListener("dragleave", () => vZone.classList.remove("survol"));
vZone.addEventListener("drop", (e) => { e.preventDefault(); vZone.classList.remove("survol"); vFichiers = vFichiers.concat(Array.from(e.dataTransfer.files)); majPrets(); });
$("#vFichiers").addEventListener("change", (e) => { vFichiers = vFichiers.concat(Array.from(e.target.files)); e.target.value = ""; majPrets(); });
async function choisirExportsNatif() {
  try {
    const r = await Capacitor.Plugins.SelecteurDocument.choisir({ multiple: true });
    for (const f of (r && r.fichiers) || []) {
      const rep = await fetch(Capacitor.convertFileSrc("file://" + f.chemin)); if (!rep.ok) throw new Error("HTTP " + rep.status);
      const buf = await rep.arrayBuffer(); vFichiers.push({ name: f.nom, arrayBuffer: async () => buf });
    }
    majPrets();
  } catch (e) { $("#vJournal").textContent = "Sélecteur Android indisponible : utilise le bouton « Choisir des fichiers ». (" + (e.message || e) + ")"; }
}
function ajouterCollage() {
  const txt = $("#vColle").value; if (!txt.trim()) return toast("Colle d'abord une conversation.");
  const c = ElephantVierge.coller(txt, $("#vIa").value, $("#vTitre").value);
  if (!c.length || !c[0].msgs.length) return toast("Rien de lisible dans ce texte.");
  vCollages.push(...c); $("#vColle").value = ""; $("#vTitre").value = "";
  toast(`Collage ajouté : ${c[0].msgs.length} message(s).`); majPrets();
}
// v4.0.3 : indication de robustesse de la phrase (estimation simple et locale : longueur, variété, nombre de mots). Ce n'est
// qu'une aide : la règle reste « au moins 8 caractères », et une phrase oubliée rend la base illisible pour toujours.
function robustesse(p) {
  p = normPhrase(p); if (!p) return { niveau: 0, texte: "" };
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9\s]/].filter((r) => r.test(p)).length, mots = p.split(/\s+/).filter((m) => m.length >= 3).length;
  const varie = Math.min(1, new Set(p).size / 6); // « aaaaaaaa » ne vaut presque rien
  const bits = varie * Math.min(p.length * Math.log2([0, 26, 52, 62, 90][classes] || 26), mots >= 4 ? 44 + 11 * (mots - 4) : 999);
  const niveau = p.length < 8 ? 0 : bits < 40 ? 1 : bits < 60 ? 2 : 3;
  return { niveau, texte: ["trop courte (8 caractères minimum)", "faible : allonge-la (plusieurs mots)", "moyenne", "bonne"][niveau] };
}
function majRobustesse() { const r = robustesse($("#vP1").value), e = $("#vForce"); if (!e) return; e.textContent = r.texte ? "Robustesse : " + r.texte : ""; e.dataset.niveau = r.niveau; }
async function creerVierge() {
  const J = (t) => ($("#vJournal").textContent += "\n" + t);
  if ($("#vColle").value.trim()) ajouterCollage();
  if (!vFichiers.length && !vCollages.length) return ($("#vJournal").textContent = "Dépose au moins un export, ou colle une conversation.");
  let phrase;
  if (vModeAjout) { phrase = $("#vPA").value; if (!normPhrase(phrase)) return ($("#vJournal").textContent = "Tape la phrase de ta base."); }
  else {
    const p1 = $("#vP1").value, p2 = $("#vP2").value;
    if (normPhrase(p1).length < 8) return ($("#vJournal").textContent = "Choisis une phrase d'au moins 8 caractères.");
    if (normPhrase(p1) !== normPhrase(p2)) return ($("#vJournal").textContent = "Les deux phrases ne sont pas identiques.");
    phrase = p1;
  }
  $("#vJournal").textContent = "Lecture des exports…"; $("#vCreer").disabled = true;
  try {
    if (!SQL) SQL = await initSqlJs({ locateFile: (f) => f });
    let lus = 0; const nf = vFichiers.length || 1;
    progression(0.03, "Je lis tes exports…");
    const convs = (await ElephantVierge.lireFichiers(vFichiers, (t) => { J(t); if (/^[^›]+ : (\d+ conversation|illisible)/.test(t)) progression(0.03 + 0.6 * Math.min(1, ++lus / nf), `Je lis tes exports… (${Math.min(lus, nf)}/${nf})`); })).concat(vCollages);
    if (!convs.length) throw new Error("aucune conversation reconnue (ouvre le guide d'import, ou colle la conversation à la main)");
    let d;
    if (vModeAjout) {
      const ancien = vSourceAjout === "cortex" ? await cortexImportee() : await idbGet("vierge");
      if (!ancien) throw new Error("base introuvable sur cet appareil : rien n'a été modifié");
      let clair; try { clair = await dechiffrer(ancien, phrase); } catch (e) { throw new Error("phrase incorrecte : ta base n'a pas été modifiée"); }
      try { d = new SQL.Database(new Uint8Array(clair)); } finally { effacer(clair); }
      if (vSourceAjout === "cortex") { try { await Delta.appliquerEnAttente(d, phrase); } catch (e) {} J("Base de départ : ta sauvegarde Cortex restaurée."); }
    } else d = ElephantVierge.baseNeuve(SQL);
    progression(0.7, "Je range tes conversations…"); await new Promise((r) => setTimeout(r, 30));
    const r = ElephantVierge.ajouter(d, convs, J);
    J("Chiffrement…"); progression(0.85, "Je chiffre ta base…");
    const exporte = d.export(); let blob; try { blob = await chiffrer(exporte, phrase); } finally { effacer(exporte); } d.close();
    const avant = await idbGet("vierge"); if (avant) await idbPut("vierge-precedent", avant); // v4.0.3 : aussi avant un REMPLACEMENT
    await idbPut("vierge", blob); aUneBaseAppareil = true; base = "vierge"; localStorage.setItem("eai4-base", base);
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {} // demande au navigateur de ne pas effacer la base pour faire de la place
    journal("import_exports", { fichiers: vFichiers.length, collages: vCollages.length, conversations: r.conversations, messages: r.messages, ajout: vModeAjout });
    J((vModeAjout ? "Base complétée" : "Base créée") + ", chiffrée et enregistrée sur cet appareil. Ouverture…");
    if (!vModeAjout) J("Conseil : fais tout de suite une sauvegarde hors de l'appli — Réglages › « Exporter ma base chiffrée » (si l'appli ou le navigateur est effacé, la base part avec).");
    $("#vP1").value = $("#vP2").value = $("#vPA").value = ""; vFichiers = []; vCollages = [];
    await ouvrir(phrase);
    if (!vModeAjout) toast("Base créée. Conseil : fais tout de suite une sauvegarde — Réglages › « Exporter ma base chiffrée ».", 9000);
  } catch (x) { J("Erreur : " + (x.message || x)); }
  finally {
    $("#vCreer").disabled = false; majPrets(); finProgression();
    // v4.0.3 : Android — les copies des exports (en clair) faites par le sélecteur sont effacées dès la fin de l'import
    try { const S = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.SelecteurDocument; if (S && S.vider) await S.vider(); } catch (e) {}
  }
}

$("#vP1").addEventListener("input", majRobustesse);
nettoyerTracesClaires();
demarrer().catch((e) => { $("#etat").textContent = "Erreur au démarrage : " + e.message; montrer("ouvrir"); });

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v3.0 — FAUSSES pages d'IA pour les tests (aucune connexion à un vrai site). Marquées « DÉMO » à l'écran.
// ia1 : textarea + bouton (activé après saisie) · ia2 : contenteditable façon ProseMirror + bouton · ia3 : textarea, envoi par Entrée (pas de bouton)
// Pilotage : /__connecter?ia=ia2&v=0|1 (session) · /__mode?ia=ia3&m=normal|limite · /__recus (tout ce que les fausses IA ont reçu) · /__reset
import http from "node:http";
import https from "node:https";
import fs from "node:fs";
export const REP = {
  ia1: "Il est recommandé d'emporter 2 litres d'eau pour une randonnée en forêt au printemps, avec une carte et des chaussures adaptées.\nPrévoir aussi une veste imperméable.",
  ia2: "Il n'est pas recommandé d'emporter plus d'1 litre d'eau pour une randonnée en forêt au printemps : le sac devient trop lourd.\nAttention aux tiques.",
  ia3: "Prévoir de l'eau, une carte et des chaussures adaptées pour la randonnée en forêt au printemps. Attention aux tiques.",
};
const NOMS = { ia1: "Démo IA 1", ia2: "Démo IA 2", ia3: "Démo IA 3" };
const etat = { connecte: { ia1: true, ia2: true, ia3: true }, mode: { ia1: "normal", ia2: "normal", ia3: "normal" }, recus: [], lent: 1200 };
function page(ia) {
  const co = etat.connecte[ia], lim = etat.mode[ia] === "limite";
  const saisie = ia === "ia1" ? '<textarea id="entree" placeholder="Pose ta question"></textarea><button id="envoyer" disabled>Envoyer</button>'
    : ia === "ia2" ? '<div id="editor" class="ProseMirror" contenteditable="true" role="textbox"></div><button id="envoyer" aria-label="Send message" disabled>Envoyer</button>'
      : '<textarea id="entree" placeholder="Entrée pour envoyer"></textarea>';
  return `<!doctype html><html><head><meta charset="utf-8"><title>${NOMS[ia]} (DÉMO)</title><style>body{font:15px system-ui;margin:20px}.user-msg{background:#eef}.assistant-msg{background:#efe;white-space:pre-wrap}.demo{background:#fde68a;padding:4px 8px}</style></head><body>
<div class="demo">FAUSSE IA DE DÉMONSTRATION — ${NOMS[ia]} — aucune vraie IA</div><div id="fil"></div>
${lim ? '<div class="banner">You have reached your message limit. Come back later.</div>' : ""}
${co ? `<div id="zone">${saisie}<button class="stop" style="display:none">Stop</button></div>` : '<div id="zone"><a class="login" href="/login">Se connecter</a></div>'}
<script>
const IA=${JSON.stringify(ia)}; const REP=${JSON.stringify(REP[ia])}; const LENT=${etat.lent}; const NOM=${JSON.stringify(NOMS[ia])};
const champ=document.querySelector('#entree')||document.querySelector('#editor'); const btn=document.querySelector('#envoyer'); const stop=document.querySelector('.stop');
const lire=()=>champ.tagName==='TEXTAREA'?champ.value:champ.innerText;
if(champ){ champ.addEventListener('input',()=>{ if(btn) btn.disabled=!lire().trim(); });
  champ.addEventListener('keydown',e=>{ if(!btn&&e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); envoyer(); } });
  if(btn) btn.addEventListener('click',envoyer); }
async function envoyer(){ const t=lire().trim(); if(!t) return;
  await fetch('/__recu?ia='+IA,{method:'POST',body:t});
  const u=document.createElement('div'); u.className='user-msg'; u.textContent=t; document.querySelector('#fil').appendChild(u);
  if(champ.tagName==='TEXTAREA') champ.value=''; else champ.innerText=''; if(btn) btn.disabled=true;
  const a=document.createElement('div'); a.className='assistant-msg'; document.querySelector('#fil').appendChild(a); stop.style.display='inline-block';
  const rep=t.includes('Contexte : l\\'utilisateur mène une conférence')?('Réaction de '+NOM+' : j\\'ai lu les avis des autres IA ('+t.length+' caractères reçus).'):REP;
  const mots=rep.split(/(\\s+)/); let i=0; const pas=Math.max(1,Math.ceil(mots.length/8));
  const iv=setInterval(()=>{ i+=pas; a.textContent=mots.slice(0,i).join(''); if(i>=mots.length){ clearInterval(iv); stop.style.display='none'; } },LENT/8); }
// la session peut tomber en pleine conférence
setInterval(async()=>{ const r=await fetch('/__session?ia='+IA).then(x=>x.json()).catch(()=>null); if(r&&!r.connecte&&document.querySelector('#entree,#editor')){ document.querySelector('#zone').innerHTML='<a class="login" href="/login">Se connecter</a>'; } },400);
</script></body></html>`;
}
export function demarrer(port = 0) {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, "http://x"), ia = u.searchParams.get("ia");
    const j = (o) => { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
    const m = u.pathname.match(/^\/(ia[123])\/?$/);
    if (m) { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); return res.end(page(m[1])); }
    if (u.pathname === "/__session") return j({ connecte: !!etat.connecte[ia] });
    if (u.pathname === "/__connecter") { etat.connecte[ia] = u.searchParams.get("v") === "1"; return j({ ok: true }); }
    if (u.pathname === "/__mode") { etat.mode[ia] = u.searchParams.get("m"); return j({ ok: true }); }
    if (u.pathname === "/__lent") { etat.lent = +u.searchParams.get("ms"); return j({ ok: true }); }
    if (u.pathname === "/__recu") { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => { etat.recus.push({ ia, texte: b }); j({ ok: true }); }); return; }
    if (u.pathname === "/__recus") return j(etat.recus);
    if (u.pathname === "/__reset") { etat.recus.length = 0; for (const k of Object.keys(etat.connecte)) { etat.connecte[k] = true; etat.mode[k] = "normal"; } etat.lent = 1200; return j({ ok: true }); }
    if (u.pathname === "/login") { res.writeHead(200, { "Content-Type": "text/html" }); return res.end("<h1>Fausse page de connexion (DÉMO)</h1>"); }
    res.writeHead(404); res.end("404");
  });
  return new Promise((ok) => srv.listen(port, "127.0.0.1", () => ok({ srv, port: srv.address().port, etat })));
}
if (process.argv[1] && process.argv[1].endsWith("serveur-fakes.mjs")) { const r = await demarrer(+process.argv[2] || 8790); console.log("fausses IA sur http://localhost:" + r.port + "/ia1/ ia2/ ia3/"); }

// Fausse page « grok.com » (DOM façon Grok : data-testid) servie en HTTPS auto-signé : sert à tester l'injection STATIQUE du content script (manifest)
// avec la configuration INTÉGRÉE de Grok (sans « Ajouter une IA »). Chrome est lancé avec --host-resolver-rules pour que grok.com pointe ici.
export const REP_GROK = "Réponse de la fausse page Grok (démo) : prévoir de l'eau et une carte.";
const PAGE_GROK = `<!doctype html><html><head><meta charset="utf-8"><title>grok.com (DÉMO)</title></head><body><div style="background:#fde68a">FAUSSE PAGE GROK — DÉMO</div><div id="fil"></div>
<div data-testid="chat-input"><textarea aria-label="Ask Grok anything"></textarea></div><button data-testid="chat-submit" type="submit" disabled>Submit</button><button data-testid="chat-stop" style="display:none">Stop</button>
<script>const t=document.querySelector('textarea'),b=document.querySelector('[data-testid=chat-submit]'),s=document.querySelector('[data-testid=chat-stop]');
t.addEventListener('input',()=>b.disabled=!t.value.trim());
b.addEventListener('click',async()=>{const q=t.value; await fetch('/__recu?ia=grok',{method:'POST',body:q}); t.value=''; b.disabled=true;
 const a=document.createElement('div'); a.setAttribute('data-testid','assistant-message'); document.querySelector('#fil').appendChild(a); s.style.display='inline';
 const rep=${JSON.stringify(REP_GROK)}; let i=0; const iv=setInterval(()=>{i+=8;a.textContent=rep.slice(0,i); if(i>=rep.length){clearInterval(iv);s.style.display='none';}},120);});</script></body></html>`;
export function demarrerHttps(port, dossierCert, recus) {
  const srv = https.createServer({ key: fs.readFileSync(dossierCert + "/key.pem"), cert: fs.readFileSync(dossierCert + "/cert.pem") }, (req, res) => {
    const u = new URL(req.url, "https://grok.com");
    if (u.pathname === "/__recu") { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => { recus.push({ ia: "grok", texte: b }); res.writeHead(200); res.end("{}"); }); return; }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(PAGE_GROK);
  });
  return new Promise((ok) => srv.listen(port, "127.0.0.1", () => ok({ srv, port: srv.address().port })));
}

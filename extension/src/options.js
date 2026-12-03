// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
const api = globalThis.browser || globalThis.chrome;
async function rendre() {
  const { sites_perso = [] } = await api.storage.local.get("sites_perso");
  const ul = document.getElementById("liste"); ul.textContent = "";
  document.getElementById("vide").hidden = sites_perso.length > 0;
  for (const s of sites_perso) {
    let origin; try { origin = new URL(s.url).origin + "/*"; } catch (e) { continue; }
    const ok = await api.permissions.contains({ origins: [origin] });
    const li = document.createElement("li"); li.textContent = s.label + " — " + origin + " : " + (ok ? "autorisée " : "pas encore autorisée ");
    if (!ok) { const b = document.createElement("button"); b.textContent = "Autoriser"; b.onclick = async () => { await api.permissions.request({ origins: [origin] }); rendre(); }; li.appendChild(b); }
    ul.appendChild(li);
  }
}
rendre();

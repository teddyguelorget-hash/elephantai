// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
const api = globalThis.browser || globalThis.chrome;
document.getElementById("v").textContent = "· " + api.runtime.getManifest().version + " (MV" + api.runtime.getManifest().manifest_version + ")";
document.getElementById("app").onclick = () => { api.tabs.create({ url: api.runtime.getURL("app/index.html") }); window.close(); };
document.getElementById("opt").onclick = () => { api.runtime.openOptionsPage(); window.close(); };

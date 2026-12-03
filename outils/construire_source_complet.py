#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""Génère SOURCE-COMPLET-V<version>.md : tout le code lisible de elephantAI en un seul fichier (version = fichier VERSION).
Exclus : node_modules, binaires (wasm, mp4, jpg, png, jar), sql-wasm.js (bibliothèque minifiée), package-lock, copies générées
(extension/paquet-*/ = copie de web/ + extension/src/, regénérées par extension/construire.mjs ; android/**/assets/public, android/source/www = copies de web/)."""
import hashlib, os, sys
RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V = open(os.path.join(RACINE, "VERSION")).read().split()[0]
EXT_TXT = {".js", ".mjs", ".css", ".html", ".json", ".py", ".md", ".txt", ".sh", ".gradle", ".xml", ".java", ".properties", ".svg", ".jsonl", ".bat", ".pro"}
EXC_DIRS = {"livraison", "node_modules", "paquet-firefox-mv2", "paquet-chromium-mv3", "www", "public", "captures", "__pycache__", ".gradle", "build", "wrapper"}
EXC_FILES = {"scanner_secrets.py", "sql-wasm.js", "argon2-wasm.js", "package-lock.json", "gradlew", "gradlew.bat", "local.properties"}
fichiers = []
for d, ds, fs in os.walk(RACINE):
    ds[:] = sorted(x for x in ds if x not in EXC_DIRS)
    for f in sorted(fs):
        p = os.path.join(d, f); rel = os.path.relpath(p, RACINE)
        if f in EXC_FILES or f.startswith("SOURCE-COMPLET-") or (f.startswith("patch-") and f.endswith(".json")) or os.path.splitext(f)[1].lower() not in EXT_TXT: continue
        if rel.startswith("android/source/android/app/src/main/res/") and f.endswith(".svg"): continue
        fichiers.append(rel)
fichiers.sort(key=lambda r: (r.count("/") > 0, r))
out = [f"# elephantAI v{V} — SOURCE COMPLET\n",
       f"Généré par `outils/construire_source_complet.py`. Heure de Paris : voir DESCRIPTIF-V{V}.md. **Version locale de test, non publiée.**\n",
       "Exclus (voir l'en-tête du script) : binaires, `sql-wasm.js` (bibliothèque sql.js MIT, minifiée), `node_modules`, et les copies générées `extension/paquet-*/`, `android/source/www`, `android/**/assets/public` (= `web/` + `extension/src/`, régénérées par `node extension/construire.mjs`).\n",
       "## Index (fichier — octets — sha256 abrégé)\n"]
corps = []
for rel in fichiers:
    b = open(os.path.join(RACINE, rel), "rb").read()
    try: t = b.decode("utf-8")
    except UnicodeDecodeError: continue
    out.append(f"- `{rel}` — {len(b)} — {hashlib.sha256(b).hexdigest()[:12]}")
    ext = os.path.splitext(rel)[1][1:] or "text"; fence = "````"
    corps.append(f"\n\n---\n## `{rel}`\n\n{fence}{ext}\n{t.rstrip()}\n{fence}\n")
open(os.path.join(RACINE, f"SOURCE-COMPLET-V{V}.md"), "w", encoding="utf-8").write("\n".join(out) + "".join(corps))
print(len(fichiers), "fichiers")

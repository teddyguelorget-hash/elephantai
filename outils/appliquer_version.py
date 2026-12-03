#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""Source unique de la version : fichier VERSION (ligne 1 = versionName, ligne 2 = versionCode). Propage dans tous les fichiers concernés.
  python3 outils/appliquer_version.py          (applique)      python3 outils/appliquer_version.py --verifier  (échoue si un fichier est en retard)"""
import re, sys
from pathlib import Path
R = Path(__file__).resolve().parent.parent
nom, code = (R / "VERSION").read_text().split()[:2]
CIBLES = [  # (fichier, motif -> remplacement)
    ("web/config.js", r'version: "[\d.]+"', f'version: "{nom}"'),
    ("web/index.html", r'(<meta name="elephantai-app" content=")[\d.]+(")', rf'\g<1>{nom}\g<2>'),
    ("extension/construire.mjs", r'const VERSION = "[\d.]+";', f'const VERSION = "{nom}";'),
    ("extension/src/bg-core.js", r'const VERSION = "[\d.]+";', f'const VERSION = "{nom}";'),
    ("windows/src/elephantai_pc.py", r'^VERSION = "[\d.]+"', f'VERSION = "{nom}"'),
    ("android/source/android/app/build.gradle", r'versionName "[^"]+"', f'versionName "{nom}"'),
    ("android/source/android/app/build.gradle", r'versionCode \d+', f'versionCode {code}'),
]
ko = []
for f, motif, rep in CIBLES:
    p = R / f
    if not p.exists():
        continue
    t = p.read_text(encoding="utf-8")
    n = re.sub(motif, rep, t, flags=re.M)
    if n != t:
        if "--verifier" in sys.argv:
            ko.append(f)
        else:
            p.write_text(n, encoding="utf-8"); print("version appliquée :", f)
if ko:
    print("EN RETARD :", *ko); sys.exit(1)

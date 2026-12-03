#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""4.0.4 — retire le module EXPÉRIMENTAL « Conférence multi-IA » d'une COPIE du dossier web/ (binaires officiels).

    python3 outils/edition_sans_conference.py DOSSIER_WEB_COPIE

Pourquoi : les relecteurs ont demandé que ce module (qui ouvre les sites des IA) ne soit pas dans les binaires par défaut.
Il reste dans le dépôt, isolé et coupé par défaut ; pour le garder dans un binaire que tu construis toi-même : EAI_AVEC_CONFERENCE=1.
Ce que fait l'outil, dans la copie seulement (jamais dans web/ du dépôt : il refuse) :
  - supprime les fichiers du module (conference.js/.css, comptes, journal, pont, sites, trompe, uia-adapter) ;
  - ajoute sans-conference.js : des remplaçants vides (Pont, Comptes, Conference) pour que l'appli démarre à l'identique ;
  - met à jour index.html et config.js (liste des modules, conferenceIncluse: false) ; le serveur PC répond 404 aux routes du module.
"""
import re
import sys
from pathlib import Path

R = Path(__file__).resolve().parent.parent
MODULES = ["sites", "pont", "journal", "uia-adapter", "comptes", "trompe", "conference"]
FICHIERS = [m + ".js" for m in MODULES] + ["conference.css"]
REMPLACANT = """// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI 4.0.4 — édition SANS le module expérimental « Conférence multi-IA » (binaires officiels ; outils/edition_sans_conference.py).
// Remplaçants vides : l'appli démarre à l'identique ; aucun site d'IA n'est ouvert, aucune extension n'est contactée.
"use strict";
const Pont = { init: async () => {}, mode: () => "aucun", actif: () => false, info: () => ({ mode: "aucun" }) };
const Comptes = { init: () => {}, rendre: () => {} };
const Conference = { absente: true, init: () => {}, mode: () => "recherche", setMode: () => {}, vueJournal: () => {} };
"""


def appliquer(web: Path) -> list[str]:
    web = web.resolve()
    if web == (R / "web").resolve():
        raise SystemExit("refus : cet outil travaille sur une COPIE de web/, jamais sur le dépôt")
    if not (web / "index.html").exists() or not (web / "config.js").exists():
        raise SystemExit(f"pas un dossier web elephantAI : {web}")
    retires = []
    for f in FICHIERS:
        p = web / f
        if p.exists():
            p.unlink(); retires.append(f)
    (web / "sans-conference.js").write_text(REMPLACANT, encoding="utf-8")
    html = (web / "index.html").read_text(encoding="utf-8")
    html = html.replace('<link rel="stylesheet" href="conference.css">\n', "")
    for m in MODULES:
        rempl = '<script src="sans-conference.js"></script>\n' if m == "conference" else ""
        html = html.replace(f'<script src="{m}.js"></script>\n', rempl)
    (web / "index.html").write_text(html, encoding="utf-8")
    cfg = (web / "config.js").read_text(encoding="utf-8")
    m = re.search(r"modules: \[([^\]]*)\]", cfg)
    mods = [x.strip().strip('"') for x in m.group(1).split(",")]
    mods = ["sans-conference" if x == "conference" else x for x in mods if x not in MODULES or x == "conference"]
    cfg = cfg[:m.start()] + "modules: [" + ", ".join(f'"{x}"' for x in mods) + "]" + cfg[m.end():]
    cfg = cfg.replace("const EAI_CONFIG = {\n", "const EAI_CONFIG = {\n  conferenceIncluse: false, // édition sans le module conférence (outils/edition_sans_conference.py)\n", 1)
    (web / "config.js").write_text(cfg, encoding="utf-8")
    return retires


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    r = appliquer(Path(sys.argv[1]))
    print(f"édition sans conférence : {len(r)} fichier(s) retiré(s) ({', '.join(r)}) ; sans-conference.js ajouté")

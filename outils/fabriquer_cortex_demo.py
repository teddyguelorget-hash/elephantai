#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""Fabrique une Cortex de DÉMONSTRATION 100 % fictive (4 conversations d'exemple étiquetées [EXEMPLE FICTIF]) pour tester l'appli sans données réelles.

  python3 outils/fabriquer_cortex_demo.py [DOSSIER_SORTIE]      (défaut : DEMO/cortex-demo/ du dépôt)
Sortie : cortex.sqlite.gz.enc + manifeste.json + PHRASE-DEMO.txt (la phrase de démo est PUBLIQUE et sans valeur : ne jamais la réutiliser pour une vraie Cortex).
Nécessite le module Python « cryptography » (pip install cryptography). Rien n'est envoyé sur le réseau."""
import json, os, shutil, subprocess, sys, tempfile
from pathlib import Path
R = Path(__file__).resolve().parent.parent
PHRASE_DEMO = "phrase-de-demo-elephantai-publique"
IA = {"exemple-fictif--13d8215854a0.jsonl": "claude", "exemple-fictif--5b38145a8ab4.jsonl": "grok", "exemple-fictif--f9bad813bf9b.jsonl": "gemini", "exemple-fictif--d4120df28351.jsonl": "uia"}
sortie = Path(sys.argv[1]) if len(sys.argv) > 1 else R / "DEMO" / "cortex-demo"
with tempfile.TemporaryDirectory(prefix="eai-demo-") as t:
    d = Path(t)
    for f, ia in IA.items():
        (d / "source" / ia).mkdir(parents=True, exist_ok=True)
        shutil.copy2(R / "tests" / "data" / f, d / "source" / ia / f)
    env = dict(os.environ, ELEPHANTAI_V2_DONNEES=str(d), ELEPHANTAI_PHRASE=PHRASE_DEMO, PYTHONDONTWRITEBYTECODE="1")
    r = subprocess.run([sys.executable, str(R / "compiler.py")], env=env, capture_output=True, text=True)
    if r.returncode:
        sys.exit("échec du compilateur : " + r.stderr[-500:])
    sortie.mkdir(parents=True, exist_ok=True)
    for f in ("cortex.sqlite.gz.enc", "manifeste.json"):
        shutil.copy2(d / "publie" / f, sortie / f)
(sortie / "PHRASE-DEMO.txt").write_text(PHRASE_DEMO + "\n", encoding="utf-8")
# v4.0.3 : la même démo est livrée DANS l'appli (web/DEMO/) pour le bouton « Essayer avec une base de démonstration » de l'accueil
if sortie.resolve() == (R / "DEMO" / "cortex-demo").resolve():
    w = R / "web" / "DEMO"; w.mkdir(exist_ok=True)
    shutil.copy2(sortie / "cortex.sqlite.gz.enc", w / "cortex.sqlite.gz.enc")
    (w / "PHRASE-DEMO.txt").write_text(PHRASE_DEMO + "\n", encoding="utf-8")
m = json.loads((sortie / "manifeste.json").read_text(encoding="utf-8"))
print(f"Cortex de démo : {sortie} ({m.get('nb_messages')} messages, {m.get('nb_conversations')} conversations) ; phrase de démo dans PHRASE-DEMO.txt")

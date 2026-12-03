#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""Importe un ou plusieurs journaux de conférence (.jsonl, exportés par elephantAI v3.0) dans le dossier source de Cortex.

Copie seule : si la conférence existe déjà, seules les lignes nouvelles sont AJOUTÉES (eai2.ecrire_pivot, append-only).
Ne compile rien et n'écrit pas sur le Drive. Ensuite, lancer `python3 compiler.py` comme d'habitude.
  python3 outils/importer_journal_conference.py ~/Téléchargements/conference-conf-2026….jsonl
Dossier source : $ELEPHANTAI_V2_DONNEES/source (par défaut ~/elephantai-donnees/source).
"""
import json
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "core"))
import eai2  # noqa: E402


def importer(f: Path) -> str:
    entete, msgs = None, []
    for ligne in f.read_text(encoding="utf-8").splitlines():
        if not ligne.strip():
            continue
        o = json.loads(ligne)
        if o.get("type") == "entete":
            entete = o
        elif o.get("type") == "message":
            o.pop("type"), o.pop("ordre", None), o.pop("sha256", None)
            msgs.append(o)
    if not entete or entete.get("source_ai") != "conference":
        return f"IGNORÉ  {f.name} : pas un journal de conférence elephantAI v3"
    entete.pop("type", None)
    p = eai2.ecrire_pivot(entete, msgs)
    return f"{'OK     ' if p else 'DÉJÀ   '} {f.name} → {p if p else 'rien de nouveau'}"


if __name__ == "__main__":
    cibles = [Path(a) for a in sys.argv[1:]]
    if not cibles:
        raise SystemExit(__doc__)
    for c in cibles:
        for f in (sorted(c.glob("*.jsonl")) if c.is_dir() else [c]):
            print(importer(f))

#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""Anonymise un export JSON d'IA (ChatGPT, Claude, Grok, DeepSeek…) pour en faire un corpus de test partageable.

Garde la STRUCTURE (clés, listes, arbres mapping/parent/children/current_node), les identifiants, les dates, les rôles et
les types ; remplace tout autre texte par un texte de même longueur (lettres → x/X, chiffres → 0, ponctuation et espaces
gardés), de façon déterministe. Les comptes attendus (conversations, messages, branches) restent donc identiques.

Usage : python3 outils/anonymiser_export.py conversations.json > anonyme.json
Relis toujours le résultat avant de le publier : un nom propre peut se cacher dans une clé ou un identifiant.
"""
from __future__ import annotations
import json, re, sys

CLES_GARDEES = {"id", "uuid", "conversation_id", "current_node", "parent", "children", "role", "sender", "content_type",
                "create_time", "update_time", "created_at", "updated_at", "inserted_at", "timestamp", "time", "type",
                "status", "model", "model_slug", "recipient", "end_turn", "weight", "_id", "conversationId", "responseId"}
RE_ID = re.compile(r"^[0-9a-fA-F-]{8,}$|^\d{4}-\d\d-\d\d[T ][0-9:.]+(Z|[+-]\d\d:?\d\d)?$|^\d+(\.\d+)?$")


def masquer(t: str) -> str:
    return "".join("X" if c.isupper() else "x" if c.isalpha() else "0" if c.isdigit() else c for c in t)


def anonymiser(v, cle=None):
    if isinstance(v, dict):
        return {k: (x if k in CLES_GARDEES and not isinstance(x, (dict, list)) else anonymiser(x, k)) for k, x in v.items()}
    if isinstance(v, list):
        return [anonymiser(x, cle) for x in v]
    if isinstance(v, str):
        return v if (cle in CLES_GARDEES or cle == "mapping" or RE_ID.match(v)) else masquer(v)
    return v


def main(argv=None) -> int:
    a = argv if argv is not None else sys.argv[1:]
    if len(a) != 1:
        print(__doc__, file=sys.stderr); return 2
    with open(a[0], encoding="utf-8") as f:
        d = json.load(f)
    json.dump(anonymiser(d), sys.stdout, ensure_ascii=False, indent=1)
    print()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

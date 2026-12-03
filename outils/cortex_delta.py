#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""elephantAI 3.0.1 — fabrique un CORRECTIF DE CORTEX (.eaid) : seulement les nouveautés depuis une Cortex existante.

Pourquoi : recompiler et retélécharger ~57 Mo pour quelques messages est inutile. Le correctif est petit, chiffré avec la MÊME phrase
(AES-256-GCM, PBKDF2 600 000, gzip ; en-tête ELEAID2 ; ELEAID1 toujours lu), et l'appli (web/delta.js) l'applique à la Cortex ouverte, puis ré-enregistre sa Cortex.

Principe : on lit la Cortex actuelle (phrase dans $ELEPHANTAI_PHRASE, jamais affichée), on lit le dossier pivot (sources append-only),
et on ne garde que : (a) les conversations absentes de la Cortex, (b) les messages d'une conversation connue dont l'`ordre` dépasse le dernier ordre
déjà présent. Rien n'est supprimé ni modifié : appliquer deux fois le même correctif ne change rien.

Usage :
  ELEPHANTAI_PHRASE=… outils/cortex_delta.py --ancienne cortex.sqlite.gz.enc --source <dossier-pivot> --sortie correctif-AAAAMMJJ.eaid [--version V]
Sortie : le .eaid + un petit manifeste JSON à côté (sha256, nombre de messages/conversations). Si rien de nouveau : aucun fichier, code 3.
Limite : un message déjà présent qui serait CORRIGÉ dans la source n'est repris que s'il s'agit d'une ligne `correction` d'un ordre nouveau ;
pour toute autre réécriture, faire une compilation complète (compiler.py).
"""
from __future__ import annotations

import argparse
import gzip
import json
import sqlite3
import sys
import tempfile
import contextlib
from datetime import datetime
from pathlib import Path

sys.dont_write_bytecode = True
RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE / "core"))
import eai2  # noqa: E402

MAGIC_DELTA = eai2.magic("D", 2)   # en-tête écrit ; ELEAID1 (anciens correctifs) reste lisible


@contextlib.contextmanager
def ouvrir_en_memoire(brut: bytes):
    """4.0.4 : la base DÉCHIFFRÉE ne touche jamais le disque. Python ≥ 3.11 : sqlite3 deserialize (mémoire du processus) ;
    sinon /dev/shm (mémoire vive) ; sinon REFUS (avant : repli silencieux sur le dossier temporaire, donc sur le disque)."""
    con = sqlite3.connect(":memory:")
    if hasattr(con, "deserialize"):
        con.deserialize(brut)
        try:
            yield con
        finally:
            con.close()
        return
    con.close()
    if not Path("/dev/shm").is_dir():
        raise SystemExit("refus : ni sqlite3.deserialize (Python ≥ 3.11) ni /dev/shm : la base déchiffrée finirait sur le disque")
    with tempfile.NamedTemporaryFile(dir="/dev/shm", suffix=".sqlite") as t:
        t.write(brut)
        t.flush()
        con = sqlite3.connect(f"file:{t.name}?mode=ro", uri=True)
        try:
            yield con
        finally:
            con.close()


def lire_cortex(chemin: Path, phrase: str):
    """Renvoie ({(ia, conv_id): dernier_ordre}, version_connue) depuis la Cortex chiffrée."""
    brut = eai2.dechiffrer(chemin.read_bytes(), phrase, "M")
    with ouvrir_en_memoire(brut) as con:
        d = {(ia, cid): (mo if mo is not None else -1) for ia, cid, mo in con.execute(
            "SELECT c.ia, c.conv_id, MAX(m.ordre) FROM conversations c LEFT JOIN messages m ON m.conv=c.id GROUP BY c.id")}
        try:
            fab = con.execute("SELECT valeur FROM info WHERE cle='fabrique_le'").fetchone()
        except sqlite3.Error:
            fab = None
    return d, (fab[0] if fab else None)


def fabriquer(ancienne: Path, source: Path, phrase: str, version: str | None = None):
    connu, de_version = lire_cortex(ancienne, phrase)
    lignes, nb_conv, nb_msg = [], 0, 0
    for f in sorted(p for p in source.glob("*/*.jsonl") if not p.parent.name.startswith("_")):
        ent, msgs = eai2.lire_pivot(f)
        ia = ent.get("source_ai") or f.parent.name
        cle = (ia, str(ent.get("conv_id")))
        dernier = connu.get(cle)
        neufs = [m for m in msgs if (m.get("raw_text") or "").strip() and (dernier is None or int(m.get("ordre", -1)) > dernier)]
        if not neufs:
            continue
        if dernier is None:
            nb_conv += 1
        ent = dict(ent)
        ent["label_ia"] = eai2.IA_LABELS.get(ia, ia)
        lignes.append(json.dumps(ent, ensure_ascii=False))
        lignes.extend(json.dumps(m, ensure_ascii=False) for m in neufs)
        nb_msg += len(neufs)
    if not nb_msg:
        return None
    vers = version or datetime.now(eai2.PARIS).strftime("%Y%m%dT%H%M%S")
    tete = {"type": "delta", "format": "ELEAID2", "de_version": de_version, "vers_version": vers, "fabrique_le": eai2.maintenant(),
            "nb_messages": nb_msg, "nb_conversations_nouvelles": nb_conv}
    charge = ("\n".join([json.dumps(tete, ensure_ascii=False)] + lignes) + "\n").encode("utf-8")
    blob = eai2.chiffrer(gzip.compress(charge, mtime=0), phrase, "D")
    return blob, {"application": "elephantAI correctif de Cortex", "format": "ELEAID2 (kdf1|iter32|sel16|nonce12|AES-256-GCM+AAD, PBKDF2-SHA256 600000) + gzip + JSONL pivot",
                  "vers_version": vers, "de_version": de_version, "nb_messages": nb_msg, "nb_conversations_nouvelles": nb_conv,
                  "taille": len(blob), "sha256": eai2.sha256(blob)}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ancienne", type=Path, required=True, help="Cortex actuelle (cortex.sqlite.gz.enc)")
    ap.add_argument("--source", type=Path, required=True, help="dossier pivot (une sous-dossier par IA)")
    ap.add_argument("--sortie", type=Path, required=True, help="fichier .eaid à écrire")
    ap.add_argument("--version", default=None)
    a = ap.parse_args(argv)
    r = fabriquer(a.ancienne, a.source, eai2.phrase_env(), a.version)
    if r is None:
        print("Rien de nouveau : aucun correctif fabriqué.")
        return 3
    blob, man = r
    eai2.ecrire_atomique(a.sortie, blob, 0o600)
    eai2.ecrire_atomique(a.sortie.with_suffix(".json"), json.dumps(man, ensure_ascii=False, indent=1).encode(), 0o644)
    print(json.dumps({k: man[k] for k in ("vers_version", "nb_messages", "nb_conversations_nouvelles", "taille", "sha256")}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""Compare un APK publié (signé) à un APK que TU as reconstruit depuis le même tag (non signé).

Usage : python3 outils/comparer_apk.py <publie.apk> <reconstruit.apk>
Compare le CONTENU de chaque entrée (octets décompressés), en ignorant seulement les fichiers de signature v1
(META-INF/*.SF, *.RSA, *.DSA, *.EC, META-INF/MANIFEST.MF). Les signatures v2/v3 vivent hors des entrées zip : elles ne
gênent pas la comparaison. Code de sortie 0 = même contenu ; 1 = différence (listée) ; 2 = usage.
Ce n'est pas une comparaison bit à bit de l'APK signé (la signature dépend de la clé privée, que toi tu n'as pas) :
c'est la preuve que l'APK publié contient exactement ce que le source produit.
"""
import re
import sys
import zipfile

SIGNATURE_V1 = re.compile(r"^META-INF/([^/]+\.(SF|RSA|DSA|EC)|MANIFEST\.MF)$", re.I)


def contenu(chemin):
    with zipfile.ZipFile(chemin) as z:
        return {n: z.read(n) for n in z.namelist() if not n.endswith("/") and not SIGNATURE_V1.match(n)}


def comparer(a, b):
    ca, cb = contenu(a), contenu(b)
    diffs = [f"seulement dans {a} : {n}" for n in sorted(ca.keys() - cb.keys())]
    diffs += [f"seulement dans {b} : {n}" for n in sorted(cb.keys() - ca.keys())]
    diffs += [f"contenu différent : {n}" for n in sorted(ca.keys() & cb.keys()) if ca[n] != cb[n]]
    return len(ca), diffs


def main(argv):
    if len(argv) != 3:
        print(__doc__)
        return 2
    n, diffs = comparer(argv[1], argv[2])
    if diffs:
        print("\n".join(diffs))
        print(f"DIFFÉRENT : {len(diffs)} écart(s)")
        return 1
    print(f"MÊME CONTENU : {n} entrées identiques (hors fichiers de signature v1)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))

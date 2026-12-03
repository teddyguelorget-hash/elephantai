#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""Construction REPRODUCTIBLE de l'archive web d'elephantAI (l'appli complète : web/ + LICENSE + NOTICE + VERSION).

Même commit → même archive, octet pour octet, sur n'importe quelle machine : fichiers pris dans git (pas le disque), triés,
dates fixées à SOURCE_DATE_EPOCH (par défaut : date du commit), propriétaire 0/0, droits normalisés, gzip sans date ni nom.
Un tiers peut donc reconstruire l'archive depuis le tag et comparer son SHA-256 à celui publié (voir docs/CONSTRUIRE-ET-VERIFIER.md).

  python3 outils/construire_web_reproductible.py [SORTIE.tar.gz] [--rev REV]   (défaut : HEAD, sortie dans /tmp)
  python3 outils/construire_web_reproductible.py --verifier                    (construit deux fois et compare : code 0 si identique)
Aucun réseau. Ne lit que des objets git (pas les fichiers non suivis : aucune donnée locale ne peut s'y glisser)."""
import gzip, hashlib, io, os, subprocess, sys, tarfile, tempfile
from pathlib import Path
R = Path(__file__).resolve().parent.parent
INCLUS = ("web/", "LICENSE", "NOTICE", "VERSION", "THIRD-PARTY-NOTICES.md")


def git(*a: str, binaire: bool = False):
    r = subprocess.run(["git", "-C", str(R), *a], capture_output=True, check=True)
    return r.stdout if binaire else r.stdout.decode().strip()


def construire(sortie: Path, rev: str = "HEAD") -> str:
    commit = git("rev-parse", rev + "^{commit}")
    epoch = int(os.environ.get("SOURCE_DATE_EPOCH") or git("log", "-1", "--format=%ct", commit))
    version = git("show", f"{commit}:VERSION").split()[0]
    lignes = git("ls-tree", "-r", "--full-tree", commit).splitlines()
    fichiers = sorted((l.split("\t", 1)[1], l.split()[0], l.split()[2]) for l in lignes
                      if any(l.split("\t", 1)[1] == x or l.split("\t", 1)[1].startswith(x) for x in INCLUS))
    brut = io.BytesIO()
    with tarfile.open(fileobj=brut, mode="w", format=tarfile.PAX_FORMAT) as t:
        for chemin, mode, objet in fichiers:
            data = git("cat-file", "blob", objet, binaire=True)
            ti = tarfile.TarInfo(f"elephantai-web-{version}/{chemin}")
            ti.size, ti.mtime, ti.uid, ti.gid, ti.uname, ti.gname = len(data), epoch, 0, 0, "", ""
            ti.mode = 0o755 if mode == "100755" else 0o644
            t.addfile(ti, io.BytesIO(data))
    with open(sortie, "wb") as f, gzip.GzipFile(filename="", mode="wb", fileobj=f, mtime=0, compresslevel=9) as gz:
        gz.write(brut.getvalue())
    # empreinte du .tar NON compressé aussi : elle ne dépend pas de la version de zlib (la compression peut varier d'une machine à l'autre)
    construire.tar = hashlib.sha256(brut.getvalue()).hexdigest()
    return hashlib.sha256(sortie.read_bytes()).hexdigest()


if __name__ == "__main__":
    a = [x for x in sys.argv[1:]]
    rev = a[a.index("--rev") + 1] if "--rev" in a else "HEAD"
    if "--verifier" in a:
        with tempfile.TemporaryDirectory() as t:
            h1 = construire(Path(t) / "a.tar.gz", rev); t1 = construire.tar; h2 = construire(Path(t) / "b.tar.gz", rev)
        ok = h1 == h2 and t1 == construire.tar
        print(f"archive web reproductible : {'OK' if ok else 'ÉCART'} (tar.gz {h1} ; tar {t1})"); sys.exit(0 if ok else 1)
    libres = [x for x in a if not x.startswith("--") and x != rev]
    version = git("show", f"{rev}:VERSION").split()[0]
    sortie = Path(libres[0]) if libres else Path(tempfile.gettempdir()) / f"elephantai-web-{version}.tar.gz"
    h = construire(sortie, rev)
    print(f"{h}  {sortie.name}\n{construire.tar}  (même archive, non compressée : {sortie.name[:-3]})")

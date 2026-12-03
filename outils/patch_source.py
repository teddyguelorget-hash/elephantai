#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""elephantAI — PATCH DE SOURCE léger : au lieu de renvoyer / reconstruire toute l'appli, on échange un petit fichier .json de différences.

  creer    : compare deux dossiers de source (ancienne / nouvelle) et écrit patch.json (diffs unifiés + sha256 avant/après de chaque fichier)
  appliquer: applique patch.json à une copie de l'ancienne source. TOUT est vérifié AVANT d'écrire : si un fichier ne correspond pas à la version
             attendue (sha256), rien n'est modifié. Après application, chaque fichier est revérifié (sha256 « après »).
  Exemples :
    python3 outils/patch_source.py creer --de ../elephantai-v3.0 --vers . --sortie patch.json
    python3 outils/patch_source.py appliquer --patch patch.json --dans /chemin/copie-de-3.0.0 [--a-blanc] [--avec-suppressions]
Seuls les fichiers TEXTE de la source sont concernés (pas node_modules, livraison/, copies générées, binaires, documents générés). Aucun réseau, aucun secret.
"""
from __future__ import annotations
import argparse, difflib, hashlib, json, os, re, sys
from datetime import datetime
from pathlib import Path

TEXTE = {".js", ".mjs", ".css", ".html", ".json", ".py", ".md", ".txt", ".sh", ".bat", ".go", ".xml", ".gradle", ".java", ".properties", ".svg", ".jsonl", ".pro", ".yml"}
EXC_DIRS = {"livraison", "node_modules", "paquet-firefox-mv2", "paquet-chromium-mv3", "www", "public", "captures", "__pycache__", ".gradle", "build", "wrapper", "rapports"}
EXC_FILES = {"sql-wasm.js", "package-lock.json", "gradlew", "gradlew.bat", "local.properties"}
EXC_RX = re.compile(r"^(SOURCE-COMPLET-.*\.md|patch-.*\.json|SOMMES-DE-CONTROLE.*)$")
MAX = 2_000_000  # octets : au-delà, ce n'est pas du code


def sha(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def lister(racine: Path) -> dict[str, bytes]:
    out = {}
    for d, ds, fs in os.walk(racine):
        ds[:] = sorted(x for x in ds if x not in EXC_DIRS)
        for f in sorted(fs):
            p = Path(d) / f
            if f in EXC_FILES or EXC_RX.match(f) or p.suffix.lower() not in TEXTE or p.is_symlink():
                continue
            b = p.read_bytes()
            if len(b) > MAX:
                continue
            try:
                b.decode("utf-8")
            except UnicodeDecodeError:
                continue
            out[str(p.relative_to(racine))] = b
    return out


def version_de(d: Path) -> str:
    """Version d'un dossier de source : fichier VERSION, sinon (versions ≤ 3.0.0) `VERSION_APPLI = "x"` dans web/app.js."""
    if (d / "VERSION").exists():
        return (d / "VERSION").read_text().split()[0]
    m = re.search(r'VERSION_APPLI = "([\d.]+)"', (d / "web/app.js").read_text(encoding="utf-8")) if (d / "web/app.js").exists() else None
    return m.group(1) if m else "?"


def creer(de: Path, vers: Path) -> dict:
    a, b = lister(de), lister(vers)
    fichiers = []
    for rel in sorted(set(a) | set(b)):
        if rel in a and rel in b:
            if a[rel] == b[rel]:
                continue
            diff = "".join(difflib.unified_diff(a[rel].decode().splitlines(True), b[rel].decode().splitlines(True), "a/" + rel, "b/" + rel, n=3))
            fichiers.append({"chemin": rel, "action": "modifie", "avant": sha(a[rel]), "apres": sha(b[rel]), "diff": diff})
        elif rel in b:
            fichiers.append({"chemin": rel, "action": "ajoute", "apres": sha(b[rel]), "contenu": b[rel].decode()})
        else:
            fichiers.append({"chemin": rel, "action": "supprime", "avant": sha(a[rel])})
    return {"format": "elephantai-patch-1", "cree_le": datetime.now().astimezone().isoformat(timespec="seconds"),
            "de": version_de(de), "vers": version_de(vers),
            "nb_fichiers": len(fichiers), "fichiers": fichiers}


def appliquer_diff(texte: str, diff: str, chemin: str) -> str:
    lignes = texte.splitlines(True)
    sortie, pos = [], 0
    hunks = re.split(r"(?m)^(?=@@ )", diff)
    for h in hunks:
        m = re.match(r"@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@", h)
        if not m:
            continue
        debut = int(m.group(1)) - (1 if int(m.group(2) if m.group(2) is not None else 1) > 0 else 0)
        sortie.extend(lignes[pos:debut]); pos = debut
        for l in h.splitlines(True)[1:]:
            if l.startswith("\\"):
                continue
            t, c = l[0], l[1:]
            if t == " ":
                if pos >= len(lignes) or lignes[pos] != c:
                    raise ValueError(f"{chemin} : le contexte ne correspond pas (ligne {pos + 1})")
                sortie.append(c); pos += 1
            elif t == "-":
                if pos >= len(lignes) or lignes[pos] != c:
                    raise ValueError(f"{chemin} : ligne à supprimer différente (ligne {pos + 1})")
                pos += 1
            elif t == "+":
                sortie.append(c)
    sortie.extend(lignes[pos:])
    return "".join(sortie)


def appliquer(patch: dict, dans: Path, a_blanc: bool, suppressions: bool) -> list[str]:
    if patch.get("format") != "elephantai-patch-1":
        raise SystemExit("format de patch inconnu")
    prevu, rapport = {}, []
    for f in patch["fichiers"]:
        rel, p = f["chemin"], dans / f["chemin"]
        if ".." in Path(rel).parts or Path(rel).is_absolute():
            raise SystemExit(f"chemin refusé : {rel}")
        if f["action"] == "ajoute":
            if p.exists():
                if sha(p.read_bytes()) == f["apres"]:
                    rapport.append(f"déjà là : {rel}"); continue
                raise SystemExit(f"{rel} existe déjà avec un autre contenu : patch non appliqué")
            prevu[rel] = f["contenu"].encode()
        elif f["action"] == "modifie":
            if not p.exists():
                raise SystemExit(f"{rel} absent : ce n'est pas la version attendue ({patch['de']})")
            b = p.read_bytes()
            if sha(b) == f["apres"]:
                rapport.append(f"déjà appliqué : {rel}"); continue
            if sha(b) != f["avant"]:
                raise SystemExit(f"{rel} ne correspond pas à la version {patch['de']} (sha256 différent) : patch non appliqué")
            n = appliquer_diff(b.decode(), f["diff"], rel).encode()
            if sha(n) != f["apres"]:
                raise SystemExit(f"{rel} : le résultat ne correspond pas à la version {patch['vers']} : patch non appliqué")
            prevu[rel] = n
        elif f["action"] == "supprime":
            if suppressions and p.exists() and sha(p.read_bytes()) == f["avant"]:
                prevu[rel] = None
            else:
                rapport.append(f"à supprimer à la main (ou --avec-suppressions) : {rel}")
    if a_blanc:
        return rapport + [f"(à blanc) {'supprimerait' if v is None else 'écrirait'} {k}" for k, v in prevu.items()]
    for rel, b in prevu.items():  # tout est vérifié : on écrit
        p = dans / rel
        if b is None:
            p.unlink(); rapport.append(f"supprimé : {rel}"); continue
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_name("." + p.name + ".tmp"); tmp.write_bytes(b); os.replace(tmp, p); rapport.append(f"écrit : {rel}")
    return rapport


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    c = sp.add_parser("creer"); c.add_argument("--de", type=Path, required=True); c.add_argument("--vers", type=Path, required=True); c.add_argument("--sortie", type=Path, required=True)
    a = sp.add_parser("appliquer"); a.add_argument("--patch", type=Path, required=True); a.add_argument("--dans", type=Path, required=True)
    a.add_argument("--a-blanc", action="store_true"); a.add_argument("--avec-suppressions", action="store_true")
    o = ap.parse_args(argv)
    if o.cmd == "creer":
        p = creer(o.de.resolve(), o.vers.resolve())
        o.sortie.write_text(json.dumps(p, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"patch {p['de']} → {p['vers']} : {p['nb_fichiers']} fichier(s), {o.sortie.stat().st_size // 1024} Ko")
        return 0
    for l in appliquer(json.loads(o.patch.read_text(encoding="utf-8")), o.dans.resolve(), o.a_blanc, o.avec_suppressions):
        print(l)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

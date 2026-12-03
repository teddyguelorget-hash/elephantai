#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""Scanner de secrets et de données personnelles pour elephantAI. À lancer avant tout partage (zip, dépôt, PR).

  python3 outils/scanner_secrets.py [DOSSIER ...] [--noms FICHIER_DE_NOMS] [--binaires]

Cherche : fichiers sensibles (Cortex .enc/.sqlite, clés, keystores, .env, local.properties…), motifs de secrets (clés privées, jetons, mots de passe,
ELEPHANTAI_PHRASE=valeur), identifiants Drive/webhooks, chemins personnels (/home/<user>, /workspace, gdrive:), adresses e-mail (sauf adresses de démonstration et adresse GitHub « noreply », publique par construction).
--noms : fichier texte (un nom ou motif par ligne, hors dépôt) de noms de personnes à ne jamais laisser dans le code. --binaires : cherche aussi ces noms dans les binaires.
Code de sortie 1 au moindre doute. Ne publie rien, n'envoie rien, n'affiche jamais le contenu d'un secret (seulement fichier + type)."""
import re, sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
SKIP_DIRS = {"node_modules", ".git", "__pycache__", ".banc", ".gradle"}
NOM_SUSPECT = re.compile(r"(\.key$|\.enc$|\.eaid$|\.pem$|\.p12$|\.jks$|\.keystore$|^debug\.keystore$|cle-cortex|phrase-mobile|cle-secours|\.sqlite|\.db$|id_rsa|^\.env|^local\.properties$|\.apk$|\.aab$|\.zip$|\.tar\.gz$)", re.I)
TXT_EXT = {".js", ".mjs", ".css", ".html", ".json", ".py", ".md", ".txt", ".sh", ".bat", ".svg", ".go", ".jsonl", ".xml", ".gradle", ".java", ".properties", ".pro", ".yml", ".yaml", ".toml", ".cfg"}
SECRETS = {
    "clé privée": r"-----BEGIN [A-Z ]*PRIVATE KEY",
    "jeton sk-": r"\bsk-[A-Za-z0-9]{20,}", "jeton GitHub": r"\bgh[pousr]_[A-Za-z0-9]{20,}", "clé Google": r"AIza[0-9A-Za-z_\-]{30,}",
    "jeton Slack": r"xox[abprs]-[0-9A-Za-z-]{10,}", "webhook": r"(hooks\.slack\.com/services|discord(app)?\.com/api/webhooks|/webhook[s]?/[A-Za-z0-9_-]{16,})",
    "phrase en clair": r"ELEPHANTAI_PHRASE=[\"']?(?!\$|<|\.\.\.|…|ta |votre |VOTRE|PHRASE_DEMO|\"|')[^\s\"'$)>]{3,}",
    "mot de passe en clair": r"(?i)\b(?:password|passwd|mot de passe|storePassword|keyPassword)\s*[:=]\s*[\"'][^\"']{4,}[\"']",
    "identifiant Drive": r"(?:drive\.google\.com/\S*|root-folder-id[ =]+|folders/|[?&]id=)[A-Za-z0-9_-]{25,}",
    "remote Drive": r"\bgdrive:", "chemin personnel": r"(?:/home/(?!user\b|<)[a-z][\w.-]*/|/Users/[A-Za-z][\w.-]*/|C:\\Users\\[A-Za-z][\w.-]*\\|/workspace/)",
    "e-mail": r"(?<![\w.-])[A-Za-z0-9._%+-]+@(?!(?:example\.(?:com|org)|\w+\.invalid|users\.noreply\.github\.com)\b)[A-Za-z0-9.-]+\.[a-z]{2,}\b",
}
SECRETS = {k: re.compile(v) for k, v in SECRETS.items()}


def demo_ok(p: Path) -> bool:
    """Un .enc n'est toléré que dans DEMO/ ET s'il s'ouvre avec la phrase de démo publique (donc ce n'est pas une vraie Cortex)."""
    try:
        sys.path.insert(0, str(RACINE / "core")); import eai2
        phrase = (p.parent / "PHRASE-DEMO.txt").read_text(encoding="utf-8").strip()
        eai2.dechiffrer(p.read_bytes(), phrase); return True
    except Exception:
        return False


def main():
    a = sys.argv[1:]; noms = []; binaires = "--binaires" in a
    if "--noms" in a:
        i = a.index("--noms"); noms = [l.strip() for l in Path(a[i + 1]).read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#")]; del a[i:i + 2]
    cibles = [Path(x) for x in a if not x.startswith("--")] or [RACINE]
    rx_noms = re.compile("|".join(noms), re.I) if noms else None
    hits = []; n = 0
    for base in cibles:
        for p in sorted(base.rglob("*")):
            if not p.is_file() or any(s in p.parts for s in SKIP_DIRS):
                continue
            n += 1; rel = str(p.relative_to(base))
            if NOM_SUSPECT.search(p.name) and p.name != "package-lock.json":
                if p.name.endswith(".enc") and "DEMO" in p.parts and demo_ok(p):
                    pass  # Cortex de démonstration : s'ouvre avec la phrase publique de DEMO/cortex-demo/PHRASE-DEMO.txt
                else:
                    hits.append(f"fichier sensible : {rel}")
            if p.suffix.lower() in TXT_EXT and p.name not in ("sql-wasm.js", "argon2-wasm.js"):
                t = p.read_text(encoding="utf-8", errors="replace")
                for k, rx in SECRETS.items():
                    if p.name == "scanner_secrets.py":
                        break
                    if rx.search(t):
                        hits.append(f"{k} : {rel}")
                if rx_noms and p.name != "scanner_secrets.py" and rx_noms.search(t):
                    hits.append(f"nom personnel : {rel}")
            elif binaires and rx_noms:
                if rx_noms.search(p.read_bytes().decode("latin-1")):
                    hits.append(f"nom personnel (binaire) : {rel}")
    if hits:
        print(f"SCAN ÉCHEC : {len(hits)} point(s) sur {n} fichiers"); [print("  -", h) for h in hits[:80]]; sys.exit(1)
    print(f"SCAN OK : {n} fichiers, aucun secret ni donnée personnelle détecté" + (" (noms contrôlés)" if noms else " (sans liste de noms)"))


main()

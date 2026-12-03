# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""elephantAI v2 — noyau commun (chemins, phrase, chiffrement, normalisation, format pivot).

Zéro IA, zéro token, zéro API payante. Ne lit ni n'écrit rien de la v1 (sauf lecture seule de sources).
Secrets : la phrase vient de la variable ELEPHANTAI_PHRASE ; elle n'est JAMAIS affichée ni écrite.
"""
from __future__ import annotations

import gzip
import hashlib
import json
import os
import re
import secrets
import unicodedata
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

PARIS = ZoneInfo("Europe/Paris")
CODE = Path(__file__).resolve().parent.parent
DONNEES = Path(os.environ.get("ELEPHANTAI_V2_DONNEES", str(Path.home() / "elephantai-donnees")))
SOURCE = DONNEES / "source"
COMPILATION = DONNEES / "compilation"
PUBLIE = DONNEES / "publie"
SAUVEGARDES = DONNEES / "sauvegardes"
INBOX = DONNEES / "inbox-collecteur"
JOURNAL = DONNEES / "journal"

NOM_CORTEX = "cortex.sqlite.gz.enc"      # nom FIXE (PC, Android, Drive)
NOM_MANIFESTE = "manifeste.json"
MAGIC = b"ELEAIM1"                        # même format que la v1 téléphone : MAGIC | sel 16 | nonce 12 | AES-256-GCM
ITERATIONS = 600_000

IA_LABELS = {
    "gemini": "Gemini", "claude": "Claude", "chatgpt": "ChatGPT", "grok": "Grok (grok.com)",
    "grok_imagine": "Grok Imagine",
    "copilot": "Copilot", "mistral": "Le Chat (Mistral)", "deepseek": "DeepSeek", "perplexity": "Perplexity",
    "euria": "Euria", "documents": "Documents",
    "conference": "Conférence multi-IA (v3)",
}


def maintenant() -> str:
    return datetime.now(PARIS).isoformat(timespec="seconds")


# ------------------------------------------------------------------ phrase
def normaliser_phrase(p: str) -> str:
    """trim + NFC + apostrophes courbes -> droite (identique dans les applis)."""
    p = unicodedata.normalize("NFC", p.strip())
    return p.replace("\u2019", "'").replace("\u2018", "'").replace("\u02bc", "'")


def phrase_env(var: str = "ELEPHANTAI_PHRASE") -> str:
    p = os.environ.get(var, "")
    if not p.strip():
        raise SystemExit(f"variable {var} absente : impossible de chiffrer (la phrase n'est jamais demandée en clair ici)")
    return normaliser_phrase(p)


# ------------------------------------------------------------------ chiffrement
def _cle(phrase: str, sel: bytes) -> bytes:
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
    return PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=sel, iterations=ITERATIONS).derive(
        normaliser_phrase(phrase).encode("utf-8"))


def chiffrer(data: bytes, phrase: str) -> bytes:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    sel, n = secrets.token_bytes(16), secrets.token_bytes(12)
    return MAGIC + sel + n + AESGCM(_cle(phrase, sel)).encrypt(n, data, None)


def dechiffrer(blob: bytes, phrase: str) -> bytes:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    if not blob.startswith(MAGIC):
        raise ValueError("ce fichier n'est pas un Cortex elephantAI")
    o = len(MAGIC)
    try:
        data = AESGCM(_cle(phrase, blob[o:o + 16])).decrypt(blob[o + 16:o + 28], blob[o + 28:], None)
    except Exception as exc:
        raise ValueError("phrase incorrecte ou fichier abîmé") from exc
    return gzip.decompress(data) if data[:2] == b"\x1f\x8b" else data


def ecrire_atomique(dest: Path, data: bytes, mode: int = 0o600) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(f".{dest.name}.{secrets.token_hex(4)}.tmp")
    with open(tmp, "wb") as h:
        h.write(data)
        h.flush()
        os.fsync(h.fileno())
    os.chmod(tmp, mode)
    os.replace(tmp, dest)


def sha256(data: bytes | str) -> str:
    if isinstance(data, str):
        data = data.encode("utf-8")
    return hashlib.sha256(data).hexdigest()


# ------------------------------------------------------------------ normalisation + dictionnaire ASR
ASR_PERSO = [  # (liste vide dans l'édition vierge : tes corrections de dictée sont dans ta propre Cortex)
]


def sans_accents(s: str) -> str:
    s = unicodedata.normalize("NFKD", s)
    return "".join(c for c in s if not unicodedata.combining(c))


def norm_base(s: str) -> str:
    s = sans_accents((s or "").lower()).replace("\u2019", "'").replace("\u2018", "'")
    return re.sub(r"\s+", " ", s)


class Normaliseur:
    def __init__(self, paires: list[tuple[str, str]]):
        self.paires = []
        vus = set()
        for v, c in paires:
            v2, c2 = norm_base(v).strip(), norm_base(c).strip()
            if len(v2) < 3 or not c2 or (v2, c2) in vus or v2 == c2:
                continue
            vus.add((v2, c2))
            self.paires.append((re.compile(r"(?<![\w])" + re.escape(v2) + r"(?![\w])"), c2))

    def __call__(self, texte: str) -> str:
        n = norm_base(texte)
        ajouts = {c for rx, c in self.paires if rx.search(n)}
        return n + (" " + " ".join(sorted(ajouts)) if ajouts else "")


# ------------------------------------------------------------------ format pivot (dossier source)
ECRITS: dict = {}
PIVOT_ENTETE = ("conv_id", "source_ai", "titre", "date_debut", "date_fin", "statut_horodatage", "collecteur")


def slug(s: str, n: int = 60) -> str:
    s = re.sub(r"[^a-zA-Z0-9]+", "-", sans_accents(s or "")).strip("-").lower()
    return s[:n] or "sans-titre"


def chemin_pivot(ia: str, conv_id: str, titre: str = "") -> Path:
    h = sha256(f"{ia}|{conv_id}")[:12]
    return SOURCE / ia / f"{slug(titre, 50)}--{h}.jsonl"


def _cle_msg(m: dict) -> str:
    return m.get("message_id") or sha256(f"{m.get('ts_paris')}|{m.get('raw_text') or ''}")


def ecrire_pivot(entete: dict, messages: list[dict], ecraser: bool = False) -> Path | None:
    """Crée un fichier pivot. Jamais d'écrasement : si le fichier existe, les lignes déjà écrites restent intactes et
    seuls les messages nouveaux sont AJOUTÉS à la fin (append-only). Renvoie None si rien n'a été écrit."""
    for k in PIVOT_ENTETE:
        entete.setdefault(k, None)
    p = chemin_pivot(entete["source_ai"], entete["conv_id"], entete.get("titre") or "")
    if p.exists() and not ecraser:
        _, deja = lire_pivot(p)
        cles = {_cle_msg(m) for m in deja}
        nouveaux = [m for m in messages if _cle_msg(m) not in cles]
        if not nouveaux:
            return None
        n0 = max((m.get("ordre", -1) for m in deja), default=-1) + 1
        with open(p, "a", encoding="utf-8") as f:
            for i, m in enumerate(nouveaux):
                m = {"type": "message", "ordre": n0 + i, **m, "ajoute_le": maintenant()}
                m["sha256"] = sha256(m.get("raw_text") or "")
                f.write(json.dumps(m, ensure_ascii=False) + "\n")
        ECRITS["ajouts"] = ECRITS.get("ajouts", 0) + len(nouveaux)
        return p
    p.parent.mkdir(parents=True, exist_ok=True)
    lignes = [json.dumps({"type": "entete", **entete}, ensure_ascii=False)]
    for i, m in enumerate(messages):
        m = {"type": "message", "ordre": i, **m}
        m["sha256"] = sha256(m.get("raw_text") or "")
        lignes.append(json.dumps(m, ensure_ascii=False))
    ecrire_atomique(p, ("\n".join(lignes) + "\n").encode("utf-8"), 0o600)
    return p


def lire_pivot(p: Path) -> tuple[dict, list[dict]]:
    entete, msgs = {}, []
    with open(p, encoding="utf-8") as f:
        for ligne in f:
            if not ligne.strip():
                continue
            o = json.loads(ligne)
            if o.get("type") == "entete":
                entete = o
            elif o.get("type") == "message":
                msgs.append(o)
            elif o.get("type") == "correction":  # append-only : une correction est ajoutée, jamais substituée
                msgs.append(o)
    return entete, msgs


def interdit(chemin: str) -> bool:
    """Contenus privés jamais recopiés dans le dossier source v2."""
    c = sans_accents(chemin.lower())
    return "prive_" in c

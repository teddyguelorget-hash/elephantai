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
# Formats chiffrés (voir docs/ARCHITECTURE.md, « Format de Cortex ») :
#   v1 (lecture seule, anciens fichiers) : "ELEAIM1" | sel 16 | nonce 12 | AES-256-GCM(données)          — KDF implicite PBKDF2-SHA256 600 000
#   v2 (écrit depuis la 4.0.0)          : "ELEAIM2" | kdf 1 o | itérations u32 BE | sel 16 | nonce 12 | AES-256-GCM(données, AAD = les 40 octets d'en-tête)
#   kdf 1 = PBKDF2-HMAC-SHA256 (paramètres = itérations u32 BE). kdf 2 = Argon2id, RFC 9106 (4.0.4) : paramètres = t (1 o) | p (1 o) | mémoire Mio (u16 BE).
#   L'appli écrit kdf 2 depuis la 4.0.4 ; ce module écrit kdf 1 par défaut (lisible partout) et kdf 2 sur demande (cryptography >= 44).
#   Le même schéma sert aux correctifs de Cortex (type "D" : ELEAID1 / ELEAID2). Sel et nonce sont tirés au hasard À CHAQUE chiffrement.
MAGIC = b"ELEAIM2"                        # en-tête écrit (v2)
MAGIC_V1 = b"ELEAIM1"                     # en-tête historique, toujours lu
ITERATIONS = 600_000
KDF_PBKDF2_SHA256 = 1
KDF_ARGON2ID = 2
ARGON2 = {"t": 3, "p": 1, "m_mio": 64}                 # identique à web/app.js
A2_BORNES = {"t": (2, 10), "p": (1, 4), "m_mio": (19, 1024)}
ITERATIONS_MIN, ITERATIONS_MAX = 600_000, 10_000_000   # refus d'un en-tête affaibli ou démesuré
TAILLE_ENTETE_V2 = 7 + 1 + 4 + 16 + 12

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
def _cle(phrase: str, sel: bytes, iterations: int = ITERATIONS, argon2: dict | None = None) -> bytes:
    secret = normaliser_phrase(phrase).encode("utf-8")
    if argon2:
        try:
            from cryptography.hazmat.primitives.kdf.argon2 import Argon2id
        except ImportError as exc:  # cryptography < 44
            raise ValueError("ce fichier utilise Argon2id (elephantAI 4.0.4+) : installe cryptography 44 ou plus "
                             "(pip install -r requirements.txt)") from exc
        return Argon2id(salt=sel, length=32, iterations=argon2["t"], lanes=argon2["p"],
                        memory_cost=argon2["m_mio"] * 1024).derive(secret)
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
    return PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=sel, iterations=iterations).derive(secret)


def magic(type_: str = "M", version: int = 2) -> bytes:
    """En-tête de 7 octets : b"ELEAI" + type ("M" = Cortex, "D" = correctif) + numéro de format."""
    return b"ELEAI" + type_.encode("ascii") + str(version).encode("ascii")


def lire_entete(blob: bytes) -> dict:
    """Analyse l'en-tête d'un fichier chiffré elephantAI (v1 ou v2) sans rien déchiffrer."""
    if len(blob) < 7 + 16 + 12 + 16 or blob[:5] != b"ELEAI" or blob[5:6] not in (b"M", b"D"):
        raise ValueError("ce fichier n'est pas un Cortex elephantAI")
    type_, version = blob[5:6].decode(), blob[6:7]
    if version == b"1":
        return {"type": type_, "version": 1, "kdf": KDF_PBKDF2_SHA256, "iterations": ITERATIONS,
                "sel": blob[7:23], "nonce": blob[23:35], "aad": None, "debut": 35}
    if version == b"2":
        if len(blob) < TAILLE_ENTETE_V2 + 16:
            raise ValueError("fichier elephantAI tronqué")
        kdf = blob[7]
        e = {"type": type_, "version": 2, "kdf": kdf, "iterations": None, "argon2": None,
             "sel": blob[12:28], "nonce": blob[28:40], "aad": blob[:TAILLE_ENTETE_V2], "debut": TAILLE_ENTETE_V2}
        if kdf == KDF_PBKDF2_SHA256:
            e["iterations"] = int.from_bytes(blob[8:12], "big")
            if not ITERATIONS_MIN <= e["iterations"] <= ITERATIONS_MAX:
                raise ValueError("en-tête refusé (nombre d'itérations hors limites)")
            return e
        if kdf == KDF_ARGON2ID:
            a = {"t": blob[8], "p": blob[9], "m_mio": int.from_bytes(blob[10:12], "big")}
            if not all(A2_BORNES[k][0] <= a[k] <= A2_BORNES[k][1] for k in a):
                raise ValueError("en-tête refusé (paramètres Argon2id hors limites)")
            e["argon2"] = a
            return e
        raise ValueError("format de clé inconnu : mets à jour elephantAI pour ouvrir ce fichier")
    raise ValueError("format elephantAI plus récent que cette version : mets à jour elephantAI")


def chiffrer(data: bytes, phrase: str, type_: str = "M", kdf: int = KDF_PBKDF2_SHA256) -> bytes:
    """Format v2 : sel et nonce neufs à chaque appel ; l'en-tête complet est authentifié (AAD).
    kdf=KDF_ARGON2ID (4.0.4) : Argon2id t=3, p=1, 64 Mio ; défaut PBKDF2 pour rester lisible par les versions ≤ 4.0.3."""
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    sel, n = secrets.token_bytes(16), secrets.token_bytes(12)
    if kdf == KDF_ARGON2ID:
        params = bytes([ARGON2["t"], ARGON2["p"]]) + ARGON2["m_mio"].to_bytes(2, "big")
        cle = _cle(phrase, sel, argon2=ARGON2)
    else:
        params, cle = ITERATIONS.to_bytes(4, "big"), None
    entete = magic(type_, 2) + bytes([kdf]) + params + sel + n
    return entete + AESGCM(cle or _cle(phrase, sel, ITERATIONS)).encrypt(n, data, entete)


def dechiffrer(blob: bytes, phrase: str, type_: str | None = None) -> bytes:
    """Lit les formats v1 (historique) et v2. `type_` ("M" ou "D") restreint le type attendu."""
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    e = lire_entete(blob)
    if type_ and e["type"] != type_:
        raise ValueError("ce fichier n'est pas un Cortex elephantAI" if type_ == "M" else "ce fichier n'est pas un correctif de Cortex elephantAI")
    try:
        data = AESGCM(_cle(phrase, e["sel"], e["iterations"] or ITERATIONS, e.get("argon2"))).decrypt(e["nonce"], blob[e["debut"]:], e["aad"])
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

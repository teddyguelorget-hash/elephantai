#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""Génère les VECTEURS DE TEST PUBLICS du format chiffré elephantAI (docs/FORMAT-CORTEX.md) : tests/data/vecteurs-format/vecteurs.json.

Sel et nonce FIXES (et phrase publique) : c'est voulu, ces fichiers servent seulement à vérifier qu'une autre implémentation
(Rust, Go, Swift…) lit et écrit exactement le même format. Ne jamais utiliser un sel ou un nonce fixe pour de vraies données.
    python3 outils/vecteurs_format.py            (réécrit le fichier ; le contenu est déterministe)
    python3 outils/vecteurs_format.py --verifier (vérifie que le fichier versionné correspond, et que core/eai2.py le lit)"""
import json, sys
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
R = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(R / "core")); import eai2  # noqa: E402
SORTIE = R / "tests" / "data" / "vecteurs-format" / "vecteurs.json"
PHRASE = "vecteur public elephantAI — à ne jamais réutiliser"
SEL, NONCE = bytes(range(16)), bytes(range(16, 28))
CLAIR = "elephantAI — vecteur de test du format chiffré (données fictives) ✓".encode("utf-8")


def v2(type_: str, it: int = eai2.ITERATIONS) -> dict:
    entete = eai2.magic(type_, 2) + bytes([eai2.KDF_PBKDF2_SHA256]) + it.to_bytes(4, "big") + SEL + NONCE
    cle = eai2._cle(PHRASE, SEL, it)
    return {"type": type_, "version": 2, "iterations": it, "cle_hex": cle.hex(), "entete_hex": entete.hex(),
            "fichier_hex": (entete + AESGCM(cle).encrypt(NONCE, CLAIR, entete)).hex()}


def v2_argon2(type_: str, a: dict = eai2.ARGON2) -> dict:
    """4.0.4 : kdf 2 = Argon2id (RFC 9106). Paramètres de l'en-tête : t | p | mémoire en Mio (u16 BE)."""
    entete = eai2.magic(type_, 2) + bytes([eai2.KDF_ARGON2ID, a["t"], a["p"]]) + a["m_mio"].to_bytes(2, "big") + SEL + NONCE
    cle = eai2._cle(PHRASE, SEL, argon2=a)
    return {"type": type_, "version": 2, "kdf": 2, "argon2": a, "cle_hex": cle.hex(), "entete_hex": entete.hex(),
            "fichier_hex": (entete + AESGCM(cle).encrypt(NONCE, CLAIR, entete)).hex()}


def argon2_refuse() -> dict:
    """En-tête Argon2id AFFAIBLI (8 Mio < 19) : la clé n'est pas calculée, le fichier n'est même pas chiffré pour de vrai."""
    a = {"t": 3, "p": 1, "m_mio": 8}
    entete = eai2.magic("M", 2) + bytes([eai2.KDF_ARGON2ID, a["t"], a["p"]]) + a["m_mio"].to_bytes(2, "big") + SEL + NONCE
    return {"type": "M", "version": 2, "kdf": 2, "argon2": a, "fichier_hex": (entete + bytes(32)).hex(),
            "raison": "mémoire Argon2id < 19 Mio : en-tête refusé AVANT tout calcul de clé"}


def vecteurs() -> dict:
    cle = eai2._cle(PHRASE, SEL)
    v1 = eai2.magic("M", 1) + SEL + NONCE + AESGCM(cle).encrypt(NONCE, CLAIR, None)
    refuse = v2("M", 599_999)
    return {"format": "ELEAIM2 / ELEAID2 (+ lecture ELEAIM1)", "spec": "docs/FORMAT-CORTEX.md",
            "phrase": PHRASE, "phrase_normalisee_utf8_hex": eai2.normaliser_phrase(PHRASE).encode("utf-8").hex(),
            "kdf": "PBKDF2-HMAC-SHA256, 32 octets", "sel_hex": SEL.hex(), "nonce_hex": NONCE.hex(), "clair_hex": CLAIR.hex(),
            "kdf_argon2id": "Argon2id v0x13 (RFC 9106), 32 octets, sans secret ni données associées ; mémoire = m_mio × 1024 Kio",
            "reference_argon2id": {"source": "phc-winner-argon2, test.c (Argon2id v0x13)", "mot_de_passe": "password", "sel": "somesalt",
                                   "t": 2, "m_kio": 65536, "p": 1, "hash_hex": "09316115d5cf24ed5a15a31a3ba326e5cf32edc24702987c02b6566f61913cf7"},
            "valides": {"cortex_v2": v2("M"), "correctif_v2": v2("D"), "cortex_v1": {"type": "M", "version": 1, "iterations": eai2.ITERATIONS, "fichier_hex": v1.hex()},
                        "cortex_v2_argon2id": v2_argon2("M"), "correctif_v2_argon2id": v2_argon2("D")},
            "a_refuser": {"iterations_trop_basses": {**refuse, "raison": "itérations < 600 000 : en-tête refusé AVANT tout calcul de clé"},
                          "argon2id_memoire_trop_basse": argon2_refuse()}}


if __name__ == "__main__":
    v = vecteurs(); texte = json.dumps(v, ensure_ascii=False, indent=1) + "\n"
    if "--verifier" in sys.argv:
        ok = SORTIE.read_text(encoding="utf-8") == texte
        for k, x in v["valides"].items():
            ok &= eai2.dechiffrer(bytes.fromhex(x["fichier_hex"]), PHRASE, x["type"]) == CLAIR
        for x in v["a_refuser"].values():
            try:
                eai2.dechiffrer(bytes.fromhex(x["fichier_hex"]), PHRASE); ok = False
            except ValueError as exc:
                ok &= "refusé" in str(exc)
        ref = v["reference_argon2id"]
        from cryptography.hazmat.primitives.kdf.argon2 import Argon2id
        ok &= Argon2id(salt=ref["sel"].encode(), length=32, iterations=ref["t"], lanes=ref["p"], memory_cost=ref["m_kio"]).derive(ref["mot_de_passe"].encode()).hex() == ref["hash_hex"]
        print("vecteurs du format : OK" if ok else "vecteurs du format : ÉCART"); sys.exit(0 if ok else 1)
    SORTIE.write_text(texte, encoding="utf-8"); print(f"écrit : {SORTIE.relative_to(R)}")

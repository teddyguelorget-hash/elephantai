#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""elephantAI v2 — compilateur Cortex DÉTERMINISTE (zéro IA, zéro token, zéro API).

dossier source (pivot) -> reconstruction COMPLÈTE de cortex.sqlite (en mémoire vive /dev/shm)
-> vérification -> gzip -> AES-256-GCM (PBKDF2-SHA256 600 000, phrase $ELEPHANTAI_PHRASE, jamais affichée)
-> sauvegarde tournante de la version publiée -> promotion atomique sous un NOM FIXE + manifeste JSON.

Compatibilité : la base doit s'ouvrir avec sql.js-fts5 (SQLite 3.33) dans les applis -> pas de STRICT, pas de JSON1.
"""
from __future__ import annotations

import argparse
import gzip
import json
import os
import shutil
import sqlite3
import sys
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent / "core"))
import eai2  # noqa: E402
from eai2 import PARIS  # noqa: E402

VERSION_SCHEMA = "2.0"
GARDER_SAUVEGARDES = 8

SCHEMA = """
CREATE TABLE info (cle TEXT PRIMARY KEY, valeur TEXT);
CREATE TABLE ia (id TEXT PRIMARY KEY, label TEXT, nb_conversations INTEGER, nb_messages INTEGER, premiere TEXT, derniere TEXT);
CREATE TABLE conversations (
  id INTEGER PRIMARY KEY, conv_id TEXT NOT NULL, ia TEXT NOT NULL, titre TEXT, url TEXT,
  date_debut TEXT, date_fin TEXT, statut_horodatage TEXT, collecteur TEXT, origine TEXT, nb_messages INTEGER,
  fichier_source TEXT, UNIQUE (ia, conv_id));
CREATE TABLE messages (
  id INTEGER PRIMARY KEY, conv INTEGER NOT NULL REFERENCES conversations(id), ordre INTEGER, role TEXT, auteur TEXT,
  ts_paris TEXT, jour TEXT, raw_text TEXT NOT NULL, sha256 TEXT, statut TEXT, version INTEGER NOT NULL DEFAULT 1,
  remplace INTEGER, media_type TEXT, extra TEXT);
CREATE INDEX messages_conv ON messages(conv, ordre);
CREATE INDEX messages_jour ON messages(jour);
CREATE INDEX conv_ia ON conversations(ia, date_fin);
CREATE VIRTUAL TABLE msg_fts USING fts5(norm, content='', tokenize='unicode61 remove_diacritics 2');
CREATE TABLE asr (variante TEXT, canonique TEXT, statut TEXT);
CREATE TABLE medias (id INTEGER PRIMARY KEY, nom TEXT, chemin_drive TEXT, mime TEXT, taille INTEGER, date_modif TEXT,
  lien TEXT, lien_dossier TEXT, drive_id TEXT);
CREATE TABLE termes (terme TEXT PRIMARY KEY, freq INTEGER) WITHOUT ROWID;
CREATE TABLE titres (conv INTEGER, titre_norm TEXT);
"""


def jour_de(ts: str | None) -> str | None:
    return ts[:10] if ts and len(ts) >= 10 and ts[4] == "-" else None


def compiler(dest: Path) -> dict:
    if dest.exists():
        dest.unlink()
    con = sqlite3.connect(dest)
    con.executescript("PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; PRAGMA page_size=4096;" + SCHEMA)
    asr = []
    f_asr = eai2.SOURCE / "_dictionnaire" / "asr.jsonl"
    paires = list(eai2.ASR_PERSO)
    if f_asr.exists():
        for l in open(f_asr, encoding="utf-8"):
            o = json.loads(l)
            asr.append((o["variante"], o["canonique"], o["statut"]))
            if o["statut"] in ("validee_gemini", "precisee_gemini", "regle_utilisateur"):
                paires.append((o["variante"], o["canonique"]))
    con.executemany("INSERT INTO asr VALUES (?,?,?)", asr)
    norm = eai2.Normaliseur(paires)
    f_med = eai2.SOURCE / "_medias" / "medias.jsonl"
    if f_med.exists():
        for l in open(f_med, encoding="utf-8"):
            if l.strip():
                o = json.loads(l)
                con.execute("INSERT INTO medias (nom, chemin_drive, mime, taille, date_modif, lien, lien_dossier, drive_id)"
                            " VALUES (?,?,?,?,?,?,?,?)", (o.get("nom"), o.get("chemin_drive"), o.get("mime"), o.get("taille"),
                                                          o.get("date_modif"), o.get("lien"), o.get("lien_dossier"), o.get("drive_id")))
    stats = defaultdict(lambda: {"conv": 0, "msg": 0, "min": None, "max": None})
    fichiers = sorted(p for p in eai2.SOURCE.glob("*/*.jsonl") if not p.parent.name.startswith("_"))
    mid = 0
    for f in fichiers:
        ent, msgs = eai2.lire_pivot(f)
        ia = ent.get("source_ai") or f.parent.name
        cur = con.execute(
            "INSERT OR IGNORE INTO conversations (conv_id, ia, titre, url, date_debut, date_fin, statut_horodatage, collecteur,"
            " origine, nb_messages, fichier_source) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (ent.get("conv_id"), ia, ent.get("titre"), ent.get("url"), ent.get("date_debut"), ent.get("date_fin"),
             ent.get("statut_horodatage"), ent.get("collecteur"), ent.get("origine"), 0, str(f.relative_to(eai2.SOURCE))))
        if not cur.rowcount:
            continue
        cid = cur.lastrowid
        con.execute("INSERT INTO titres VALUES (?,?)", (cid, eai2.norm_base(ent.get("titre") or "")))
        n = 0
        par_ordre = {}
        for m in msgs:
            mid += 1
            raw = m.get("raw_text") or ""
            extra = {k: v for k, v in m.items() if k not in ("type", "ordre", "role", "auteur", "ts_paris", "raw_text", "sha256",
                                                             "statut", "media_type")}
            remplace = None
            version = 1
            if m.get("type") == "correction":  # append-only : nouvelle version, l'ancienne reste
                remplace = par_ordre.get(m.get("corrige_ordre"))
                version = 2
            con.execute("INSERT INTO messages (id, conv, ordre, role, auteur, ts_paris, jour, raw_text, sha256, statut, version,"
                        " remplace, media_type, extra) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        (mid, cid, m.get("ordre"), m.get("role"), m.get("auteur"), m.get("ts_paris"), jour_de(m.get("ts_paris")),
                         raw, m.get("sha256"), m.get("statut"), version, remplace, m.get("media_type"),
                         json.dumps(extra, ensure_ascii=False) if extra else None))
            par_ordre[m.get("ordre")] = mid
            if raw.strip():
                con.execute("INSERT INTO msg_fts (rowid, norm) VALUES (?,?)", (mid, norm(raw)))
            n += 1
            ts = m.get("ts_paris")
            s = stats[ia]
            if ts:
                s["min"] = ts if not s["min"] or ts < s["min"] else s["min"]
                s["max"] = ts if not s["max"] or ts > s["max"] else s["max"]
        tss = [m.get("ts_paris") for m in msgs if m.get("ts_paris")]
        con.execute("UPDATE conversations SET nb_messages=?, date_debut=coalesce(min(coalesce(date_debut, ?), ?), ?),"
                    " date_fin=max(coalesce(date_fin, ''), ?) WHERE id=?",
                    (n, min(tss) if tss else None, min(tss) if tss else "9", min(tss) if tss else None, max(tss) if tss else "", cid))
        stats[ia]["conv"] += 1
        stats[ia]["msg"] += n
    for ia, s in stats.items():
        con.execute("INSERT INTO ia VALUES (?,?,?,?,?,?)", (ia, eai2.IA_LABELS.get(ia, ia), s["conv"], s["msg"], s["min"], s["max"]))
    # suggestions : vocabulaire de l'index (fts5vocab) + mots des titres
    con.execute("CREATE VIRTUAL TABLE temp.vocab USING fts5vocab(main, msg_fts, 'row')")
    con.execute("INSERT INTO termes SELECT term, doc FROM vocab WHERE length(term) >= 4 AND term NOT GLOB '*[0-9]*'"
                " ORDER BY doc DESC LIMIT 40000")
    con.execute("INSERT INTO msg_fts(msg_fts) VALUES ('optimize')")
    fabrique = eai2.maintenant()
    for k, v in {"version_schema": VERSION_SCHEMA, "fabrique_le": fabrique, "nb_messages": str(mid),
                 "nb_conversations": str(sum(s["conv"] for s in stats.values())), "fuseau": "Europe/Paris",
                 "application": "elephantAI v2"}.items():
        con.execute("INSERT INTO info VALUES (?,?)", (k, v))
    con.commit()
    con.execute("VACUUM")
    con.close()
    return {"fabrique_le": fabrique, "par_ia": {ia: {"label": eai2.IA_LABELS.get(ia, ia), "conversations": s["conv"],
                                                     "messages": s["msg"], "premiere": s["min"], "derniere": s["max"]}
                                                for ia, s in sorted(stats.items())},
            "nb_messages": mid, "nb_conversations": sum(s["conv"] for s in stats.values())}


def verifier(db: Path, attendu: int) -> None:
    con = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    n = con.execute("SELECT COUNT(*) FROM messages").fetchone()[0]
    if n != attendu:
        raise SystemExit(f"vérification : {n} messages au lieu de {attendu}")
    if con.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
        raise SystemExit("vérification : intégrité SQLite KO")
    # la recherche plein texte doit retrouver un mot réellement présent (premier mot de 4 lettres ou plus du premier message)
    import re
    mots = re.findall(r"[A-Za-z]{4,}", (con.execute("SELECT raw_text FROM messages ORDER BY id LIMIT 1").fetchone() or [""])[0])
    if mots and not con.execute("SELECT COUNT(*) FROM msg_fts WHERE msg_fts MATCH ?", ('"' + mots[0] + '"',)).fetchone()[0]:
        raise SystemExit("vérification : la recherche ne trouve rien")
    con.close()


def sauvegarder_publie() -> str | None:
    cur = eai2.PUBLIE / eai2.NOM_CORTEX
    if not cur.exists():
        return None
    eai2.SAUVEGARDES.mkdir(parents=True, exist_ok=True)
    try:
        ancien = json.loads((eai2.PUBLIE / eai2.NOM_MANIFESTE).read_text())["version"]
    except Exception:
        ancien = datetime.fromtimestamp(cur.stat().st_mtime, PARIS).strftime("%Y%m%dT%H%M%S")
    d = eai2.SAUVEGARDES / f"cortex-{ancien}.sqlite.gz.enc"
    if not d.exists():
        shutil.copy2(cur, d)
        m = eai2.PUBLIE / eai2.NOM_MANIFESTE
        if m.exists():
            shutil.copy2(m, eai2.SAUVEGARDES / f"manifeste-{ancien}.json")
    olds = sorted(eai2.SAUVEGARDES.glob("cortex-*.sqlite.gz.enc"))
    for o in olds[:-GARDER_SAUVEGARDES]:  # rotation : on garde les 8 dernières
        o.unlink()
        (eai2.SAUVEGARDES / o.name.replace("cortex-", "manifeste-").replace(".sqlite.gz.enc", ".json")).unlink(missing_ok=True)
    return str(d)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sans-chiffrer", action="store_true", help="tests : compile seulement")
    ap.add_argument("--travail", type=Path, default=Path("/dev/shm/eai2/compil"))
    a = ap.parse_args(argv)
    phrase = None if a.sans_chiffrer else eai2.phrase_env()
    a.travail.mkdir(parents=True, exist_ok=True)
    os.chmod(a.travail, 0o700)
    db = a.travail / "cortex.sqlite"
    t0 = datetime.now()
    r = compiler(db)
    verifier(db, r["nb_messages"])
    brut = db.read_bytes()
    r["taille_sqlite"] = len(brut)
    if a.sans_chiffrer:
        print(json.dumps(r, ensure_ascii=False, indent=1))
        return 0
    blob = eai2.chiffrer(gzip.compress(brut, compresslevel=6, mtime=0), phrase)
    del brut
    # contrôle : on rouvre ce qu'on va publier avec la même phrase
    if eai2.dechiffrer(blob, phrase)[:16] != b"SQLite format 3\x00":
        raise SystemExit("contrôle de déchiffrement KO")
    version = datetime.now(PARIS).strftime("%Y%m%dT%H%M%S")
    manifeste = {"application": "elephantAI v2", "version": version, "fabrique_le": r["fabrique_le"], "fuseau": "Europe/Paris",
                 "fichier": eai2.NOM_CORTEX, "taille": len(blob), "sha256": eai2.sha256(blob),
                 "format": "ELEAIM2 (kdf1|iter32|sel16|nonce12|AES-256-GCM+AAD, PBKDF2-SHA256 600000) + gzip + SQLite FTS5",
                 "nb_messages": r["nb_messages"], "nb_conversations": r["nb_conversations"], "par_ia": r["par_ia"],
                 "duree_compilation_s": round((datetime.now() - t0).total_seconds(), 1)}
    r["sauvegarde"] = sauvegarder_publie()
    eai2.ecrire_atomique(eai2.PUBLIE / eai2.NOM_CORTEX, blob, 0o600)
    eai2.ecrire_atomique(eai2.PUBLIE / eai2.NOM_MANIFESTE, json.dumps(manifeste, ensure_ascii=False, indent=1).encode(), 0o644)
    db.unlink()  # la base en clair ne reste pas
    eai2.JOURNAL.mkdir(parents=True, exist_ok=True)
    (eai2.JOURNAL / f"compilation-{version}.json").write_text(json.dumps({**manifeste, "sauvegarde": r["sauvegarde"]},
                                                                         ensure_ascii=False, indent=1))
    print(json.dumps({k: v for k, v in manifeste.items()}, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

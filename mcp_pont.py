#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""elephantAI v2 — PONT MCP LOCAL en LECTURE SEULE (pour UIA ou tout client MCP).

Transport : stdio (JSON-RPC 2.0, une ligne par message). Outils : search_cortex, get_thread, list_recent_topics.
Cortex est déchiffrée EN MÉMOIRE au démarrage avec la phrase lue dans la variable ELEPHANTAI_PHRASE
(posée par l'utilisateur dans la configuration du client MCP) : le client (UIA) ne reçoit jamais la phrase,
n'a aucun outil d'écriture, et la base est ouverte en lecture seule (query_only).
Fichier : variable ELEPHANTAI_CORTEX, sinon cortex.sqlite.gz.enc du dossier de l'appli PC, sinon $ELEPHANTAI_V2_DONNEES/publie.
"""
from __future__ import annotations

import json
import os
import sqlite3
import sys
import unicodedata
from pathlib import Path

sys.dont_write_bytecode = True
ici = Path(__file__).resolve().parent
for d in (ici / "core", ici, ici.parent / "core"):
    if (d / "eai2.py").exists():
        sys.path.insert(0, str(d))
        break
import eai2  # noqa: E402

PROTO = "2024-11-05"


def trouver_cortex() -> Path:
    # v4 : seulement la Cortex indiquée (ELEPHANTAI_CORTEX) ou celle du dossier de la v4 ; jamais celle d'une ancienne version
    cands = [os.environ.get("ELEPHANTAI_CORTEX")]
    if sys.platform == "win32":
        cands.append(str(Path(os.environ.get("LOCALAPPDATA", "")) / "elephantAI-v4" / eai2.NOM_CORTEX))
    cands += [str(Path.home() / ".local/share/elephantai-v4" / eai2.NOM_CORTEX)]
    for c in cands:
        if c and Path(c).is_file():
            return Path(c)
    raise SystemExit("Cortex introuvable (ELEPHANTAI_CORTEX)")


def ouvrir() -> sqlite3.Connection:
    data = eai2.dechiffrer(trouver_cortex().read_bytes(), eai2.phrase_env())
    con = sqlite3.connect(":memory:", check_same_thread=False)
    con.deserialize(data)
    con.execute("PRAGMA query_only = ON")
    con.row_factory = sqlite3.Row
    return con


def fts(q: str) -> str | None:
    t = [x for x in "".join(c if c.isalnum() else " " for c in eai2.norm_base(q)).split() if x]
    if not t:
        return None
    return " ".join(f'"{x}"' for x in t[:-1]) + (" " if len(t) > 1 else "") + f'"{t[-1]}"*'


def search_cortex(con, query: str, ia: list | None = None, du: str | None = None, au: str | None = None, limite: int = 20) -> dict:
    q = fts(query)
    if not q:
        return {"resultats": []}
    w, p = ["msg_fts MATCH ?"], [q]
    if ia:
        w.append(f"c.ia IN ({','.join('?' * len(ia))})")
        p += ia
    if du:
        w.append("m.jour >= ?"); p.append(du)
    if au:
        w.append("m.jour <= ?"); p.append(au)
    rows = con.execute(f"SELECT m.id, m.conv, c.conv_id, c.ia, c.titre, m.auteur, m.role, m.ts_paris, substr(m.raw_text,1,1500) t, m.sha256"
                       f" FROM msg_fts JOIN messages m ON m.id=msg_fts.rowid JOIN conversations c ON c.id=m.conv WHERE {' AND '.join(w)}"
                       f" ORDER BY msg_fts.rank LIMIT ?", p + [min(int(limite or 20), 100) * 2]).fetchall()
    vus, out = set(), []
    for r in rows:
        if r["sha256"] in vus:
            continue
        vus.add(r["sha256"])
        out.append({"message_id": r["id"], "thread_id": r["conv"], "ia": r["ia"], "titre": r["titre"], "auteur": r["auteur"],
                    "date_paris": r["ts_paris"], "texte": r["t"]})
        if len(out) >= min(int(limite or 20), 100):
            break
    return {"requete": query, "nb": len(out), "resultats": out}


def get_thread(con, thread_id: int, debut: int = 0, nombre: int = 200) -> dict:
    c = con.execute("SELECT * FROM conversations WHERE id=?", (int(thread_id),)).fetchone()
    if not c:
        return {"erreur": "fil inconnu"}
    ms = con.execute("SELECT ordre, auteur, role, ts_paris, raw_text FROM messages WHERE conv=? ORDER BY ordre LIMIT ? OFFSET ?",
                     (int(thread_id), min(int(nombre), 500), int(debut))).fetchall()
    return {"thread_id": c["id"], "ia": c["ia"], "titre": c["titre"], "url": c["url"], "nb_messages": c["nb_messages"],
            "messages": [{"ordre": m["ordre"], "auteur": m["auteur"], "role": m["role"], "date_paris": m["ts_paris"], "texte": m["raw_text"]} for m in ms]}


def list_recent_topics(con, jours: int = 14, limite: int = 30) -> dict:
    rows = con.execute("SELECT id, ia, titre, date_fin, nb_messages FROM conversations WHERE date_fin >= date('now', ?) AND ia != 'documents'"
                       " ORDER BY date_fin DESC LIMIT ?", (f"-{int(jours)} days", min(int(limite), 200))).fetchall()
    return {"jours": jours, "sujets": [dict(r) | {"thread_id": r["id"]} for r in rows]}


OUTILS = [
    {"name": "search_cortex", "description": "Recherche plein texte (accents et erreurs de dictée tolérés) dans la mémoire Cortex de l'utilisateur. Lecture seule.",
     "inputSchema": {"type": "object", "properties": {"query": {"type": "string"}, "ia": {"type": "array", "items": {"type": "string"}},
                                                      "du": {"type": "string", "description": "AAAA-MM-JJ"}, "au": {"type": "string"},
                                                      "limite": {"type": "integer", "default": 20}}, "required": ["query"]}},
    {"name": "get_thread", "description": "Lit un fil complet (conversation) par son thread_id. Lecture seule.",
     "inputSchema": {"type": "object", "properties": {"thread_id": {"type": "integer"}, "debut": {"type": "integer", "default": 0},
                                                      "nombre": {"type": "integer", "default": 200}}, "required": ["thread_id"]}},
    {"name": "list_recent_topics", "description": "Liste les conversations récentes (toutes IA). Lecture seule.",
     "inputSchema": {"type": "object", "properties": {"jours": {"type": "integer", "default": 14}, "limite": {"type": "integer", "default": 30}}}},
]


def traiter(con, req: dict) -> dict | None:
    mid, meth, par = req.get("id"), req.get("method"), req.get("params") or {}
    if meth == "initialize":
        res = {"protocolVersion": PROTO, "capabilities": {"tools": {}}, "serverInfo": {"name": "elephantai-cortex", "version": "2.0.0"}}
    elif meth == "tools/list":
        res = {"tools": OUTILS}
    elif meth == "tools/call":
        nom, args = par.get("name"), par.get("arguments") or {}
        f = {"search_cortex": search_cortex, "get_thread": get_thread, "list_recent_topics": list_recent_topics}.get(nom)
        if not f:
            return {"jsonrpc": "2.0", "id": mid, "error": {"code": -32601, "message": "outil inconnu (pont en lecture seule)"}}
        try:
            out = f(con, **args)
            res = {"content": [{"type": "text", "text": json.dumps(out, ensure_ascii=False)}], "isError": False}
        except Exception as exc:
            res = {"content": [{"type": "text", "text": f"erreur : {exc}"}], "isError": True}
    elif meth == "ping":
        res = {}
    elif mid is None:
        return None  # notification
    else:
        return {"jsonrpc": "2.0", "id": mid, "error": {"code": -32601, "message": "méthode inconnue"}}
    return {"jsonrpc": "2.0", "id": mid, "result": res}


def main() -> int:
    for f in (sys.stdin, sys.stdout):  # MCP = UTF-8, même sous Windows (cp1252 par défaut)
        try:
            f.reconfigure(encoding="utf-8", newline="\n") if f is sys.stdout else f.reconfigure(encoding="utf-8")
        except (AttributeError, ValueError):
            pass
    con = ouvrir()
    for ligne in sys.stdin:
        if not ligne.strip():
            continue
        try:
            rep = traiter(con, json.loads(ligne))
        except ValueError:
            rep = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "JSON invalide"}}
        if rep is not None:
            sys.stdout.write(json.dumps(rep, ensure_ascii=False) + "\n")
            sys.stdout.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

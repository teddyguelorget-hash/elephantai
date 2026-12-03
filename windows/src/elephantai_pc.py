#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""elephantAI V4 / 4.0.2 pour PC (base : v2.1 + conférence multi-IA : journal et relais de fichiers).

Ajouts v3 : POST /api/journal (journal de conférence, append-only, format pivot v2), POST /api/relais/demande + GET /api/relais/reponse
(relais manuel de Agent par fichiers), contrôle Host/Origin (anti-rebinding). Le reste est la v2.1.

elephantAI v2 pour PC (Windows ; marche aussi sous Linux/Mac pour les tests).

Petit serveur local 127.0.0.1 : sert l'interface (web/), trouve le dossier Google Drive synchronisé,
compare le manifeste du Drive à la copie locale et récupère la nouvelle Cortex à l'ouverture (copie, jamais
d'écriture dans le fichier du Drive). Le déchiffrement se fait dans le navigateur avec ta phrase : la phrase
ne passe jamais par ce serveur. Aucune API payante. Bibliothèque standard Python uniquement.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import socket
import sys
import threading
import time
import webbrowser
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

NOM_CORTEX = "cortex.sqlite.gz.enc"
NOM_MANIFESTE = "manifeste.json"
MAGIC = (b"ELEAIM2", b"ELEAIM1")  # en-têtes de Cortex acceptés : v2 (écrit depuis la 4.0.0) et v1 (anciens fichiers)
VERSION = "4.0.4"
ID_SUR = re.compile(r"^[A-Za-z0-9._-]{1,120}$")
MAX_CORPS = 8 * 1024 * 1024
MAX_CORTEX = 700 * 1024 * 1024  # seule la route /api/importer peut recevoir un fichier Cortex (57 Mo aujourd'hui)
VERROU_ECRITURE = threading.Lock()  # le serveur traite plusieurs requêtes à la fois : un journal ne s'écrit qu'une ligne à la fois


def racine_paquet() -> Path:
    ici = Path(__file__).resolve().parent
    for c in (ici, ici.parent, ici.parent.parent):
        if (c / "web" / "index.html").exists():
            return c
    return ici.parent


def est_vierge() -> bool:
    """v4 : une seule édition publique, VIERGE (aucune Cortex dans le paquet, aucun dossier cherché tout seul)."""
    return True


VIERGE = est_vierge()


def conference_incluse() -> bool:
    """4.0.4 : les binaires officiels n'embarquent pas le module expérimental de conférence (outils/edition_sans_conference.py).
    Sans lui, les routes qui ne servent qu'à lui (/api/journal, /api/relais/*) répondent 404."""
    return (racine_paquet() / "web" / "conference.js").exists()


CONFERENCE = conference_incluse()
ROUTES_CONFERENCE = ("/api/journal", "/api/relais/")


def dossier_donnees() -> Path:
    """v4 : dossier de données PROPRE à la v4 (jamais celui d'une v2/v3 ; aucune reprise ni migration d'anciennes données)."""
    if os.environ.get("ELEPHANTAI_V4_PC"):
        d = Path(os.environ["ELEPHANTAI_V4_PC"])
    elif sys.platform == "win32":
        d = Path(os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local") / "elephantAI-v4"
    else:
        d = Path.home() / ".local" / "share" / "elephantai-v4"
    d.mkdir(parents=True, exist_ok=True)
    return d


DONNEES = dossier_donnees()


def lire_json(p: Path) -> dict | None:
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def config() -> dict:
    return lire_json(DONNEES / "config.json") or {}


def ecrire_config(c: dict) -> None:
    tmp = DONNEES / "config.json.tmp"
    tmp.write_text(json.dumps(c, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(DONNEES / "config.json")


# ------------------------------------------------------------------ dossier de mise à jour (facultatif, indiqué EXPLICITEMENT par l'utilisateur)
def detecter_drive() -> Path | None:
    """v4 : aucune recherche automatique (ni Google Drive, ni ancien dossier). Seulement un dossier que l'utilisateur indique lui-même :
    config.json → "dossier_maj", ou variable ELEPHANTAI_DOSSIER_MAJ. Ce dossier doit contenir mobile/cortex.sqlite.gz.enc + mobile/manifeste.json."""
    c = config().get("dossier_maj") or os.environ.get("ELEPHANTAI_DOSSIER_MAJ")
    if c and Path(c).is_dir():
        return Path(c)
    return None


def local_cortex() -> Path:
    return DONNEES / NOM_CORTEX


def etat() -> dict:
    drive = detecter_drive()
    man_local = lire_json(DONNEES / NOM_MANIFESTE) if local_cortex().exists() else None
    man_drive = None
    if drive:
        man_drive = lire_json(drive / "mobile" / NOM_MANIFESTE)
        if man_drive and not (drive / "mobile" / NOM_CORTEX).exists():
            man_drive = None
    maj = bool(man_drive and (not man_local or man_local.get("sha256") != man_drive.get("sha256")))
    return {"plateforme": "pc", "version_appli": VERSION, "drive": str(drive) if drive else None, "cortex_local": man_local, "cortex_drive": man_drive,
            "maj_disponible": maj, "donnees": str(DONNEES), "edition": "vierge" if VIERGE else "complete"}


def garder_precedent() -> None:
    if local_cortex().exists():
        shutil.copy2(local_cortex(), DONNEES / ("precedent-" + NOM_CORTEX))
        m = DONNEES / NOM_MANIFESTE
        if m.exists():
            shutil.copy2(m, DONNEES / ("precedent-" + NOM_MANIFESTE))


def installer(blob: bytes, man: dict) -> None:
    import hashlib
    if not blob.startswith(MAGIC):
        raise ValueError("ce fichier n'est pas une Cortex elephantAI")
    if man.get("sha256") and hashlib.sha256(blob).hexdigest() != man["sha256"]:
        raise ValueError("fichier différent du manifeste (copie Drive pas finie ?) : ancienne Cortex gardée")
    garder_precedent()
    tmp = DONNEES / (NOM_CORTEX + ".tmp")
    tmp.write_bytes(blob)
    tmp.replace(local_cortex())
    (DONNEES / NOM_MANIFESTE).write_text(json.dumps(man, ensure_ascii=False, indent=1), encoding="utf-8")


def maj_depuis_drive() -> dict:
    e = etat()
    if not e["drive"] or not e["cortex_drive"]:
        return {"ok": False, "erreur": "pas de Cortex v2 dans le Drive synchronisé"}
    d = Path(e["drive"]) / "mobile"
    installer((d / NOM_CORTEX).read_bytes(), e["cortex_drive"])
    return {"ok": True, "version": e["cortex_drive"].get("version")}


class Gestion(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(racine_paquet() / "web"), **k)

    def log_message(self, fmt, *args):
        pass

    def _json(self, o, code=200):
        b = json.dumps(o, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def _local(self) -> bool:
        """Machine locale ET en-têtes Host/Origin de cette appli : une autre page web ne peut pas parler à ce serveur."""
        if self.client_address[0] not in ("127.0.0.1", "::1"):
            return False
        host = (self.headers.get("Host") or "").split(":")[0]
        if host not in ("127.0.0.1", "localhost", "[::1]"):
            return False
        org = self.headers.get("Origin")
        # v4.0.3 : l'Origin doit être CETTE appli (même port), pas n'importe quelle page servie en local sur un autre port
        port = self.server.server_address[1]
        if org and not re.match(r"^http://(127\.0\.0\.1|localhost):%d$" % port, org):
            return False
        return True

    # v4.0.3 : sur PC, aucun script injecté par une coque (pas de Capacitor) : la page reçoit en plus une CSP STRICTE par en-tête
    # (sans 'unsafe-inline' ni 'unsafe-eval'). Le navigateur applique les deux politiques (balise + en-tête) : la plus stricte gagne.
    CSP_PC = "script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"

    def end_headers(self):
        if self.path.endswith(".wasm"):
            self.send_header("Cache-Control", "no-cache")
        chemin = self.path.split("?")[0]
        if chemin == "/" or chemin.endswith((".html", ".htm")):
            self.send_header("Content-Security-Policy", self.CSP_PC)
            self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def guess_type(self, path):
        return "application/wasm" if str(path).endswith(".wasm") else super().guess_type(path)

    def do_GET(self):
        if not self._local():
            return self.send_error(403)
        if self.path.startswith("/api/etat"):
            return self._json(etat())
        if self.path.startswith("/api/cortex"):
            f = local_cortex()
            if not f.exists():
                return self._json({"erreur": "aucune Cortex"}, 404)
            b = f.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(b)))
            self.end_headers()
            self.wfile.write(b)
            return
        if not CONFERENCE and self.path.startswith(ROUTES_CONFERENCE):
            return self._json({"ok": False, "erreur": "module conférence absent de cette édition"}, 404)
        if self.path.startswith("/api/relais/reponse"):
            from urllib.parse import parse_qs, urlparse
            rid = (parse_qs(urlparse(self.path).query).get("id") or [""])[0]
            if not ID_SUR.match(rid):
                return self._json({"ok": False, "erreur": "identifiant invalide"}, 400)
            f = DONNEES / "relais" / "reponses" / (rid + ".json")
            o = lire_json(f) if f.exists() else None
            return self._json({"ok": True, **o} if o and "texte" in o else {"ok": False, "en_attente": True})
        return super().do_GET()

    def do_POST(self):
        if not self._local():
            return self.send_error(403)
        n = int(self.headers.get("Content-Length") or 0)
        if n > (MAX_CORTEX if self.path == "/api/importer" else MAX_CORPS):
            return self.send_error(413)
        corps = self.rfile.read(n) if n else b""
        if not CONFERENCE and self.path.startswith(ROUTES_CONFERENCE):
            return self._json({"ok": False, "erreur": "module conférence absent de cette édition"}, 404)
        try:
            if self.path == "/api/arret":
                threading.Timer(0.3, lambda: os._exit(0)).start()
                return self._json({"ok": True})
            if self.path == "/api/journal":  # journal de conférence : une ligne ajoutée à la fin d'un .jsonl, jamais de réécriture
                o = json.loads(corps or b"{}")
                cid = str(o.get("conv_id") or "")
                if not ID_SUR.match(cid) or not isinstance(o.get("ligne"), dict):
                    return self._json({"ok": False, "erreur": "journal invalide"}, 400)
                f = DONNEES / "journal-conference" / (cid + ".jsonl")
                f.parent.mkdir(parents=True, exist_ok=True)
                with VERROU_ECRITURE:
                    neuf = not f.exists() or f.stat().st_size == 0
                    with open(f, "a", encoding="utf-8") as fh:
                        if neuf and isinstance(o.get("entete"), dict):
                            fh.write(json.dumps(o["entete"], ensure_ascii=False) + "\n")
                        fh.write(json.dumps(o["ligne"], ensure_ascii=False) + "\n")
                return self._json({"ok": True})
            if self.path == "/api/relais/demande":  # relais manuel de Agent : demande déposée en fichier, jamais écrasée
                o = json.loads(corps or b"{}")
                rid = str(o.get("id") or "")
                if not ID_SUR.match(rid) or not o.get("texte"):
                    return self._json({"ok": False, "erreur": "demande invalide"}, 400)
                d = DONNEES / "relais" / "demandes"
                d.mkdir(parents=True, exist_ok=True)
                f = d / (rid + ".json")
                if f.exists():
                    return self._json({"ok": True, "deja": True})
                f.write_text(json.dumps(o, ensure_ascii=False, indent=1), encoding="utf-8")
                (DONNEES / "relais" / "reponses").mkdir(parents=True, exist_ok=True)
                return self._json({"ok": True, "fichier": str(f)})
            if self.path == "/api/maj":
                return self._json(maj_depuis_drive())
            if self.path == "/api/importer":
                man = {"version": "import-" + datetime.now().strftime("%Y%m%dT%H%M%S"), "importe_le": datetime.now().isoformat(timespec="seconds"),
                       "sha256": __import__("hashlib").sha256(corps).hexdigest()}
                try:  # manifeste.json choisi avec la Cortex (3.0.1) : vérifié par installer() contre le sha256 du fichier
                    from urllib.parse import unquote
                    mh = self.headers.get("X-EAI-Manifeste")
                    if mh:
                        m2 = json.loads(unquote(mh))
                        if isinstance(m2, dict) and m2.get("sha256"):
                            man = {**m2, "importe_le": man["importe_le"]}
                except ValueError:
                    pass
                installer(corps, man)
                return self._json({"ok": True})
            if self.path == "/api/ameliorations":  # observations locales + propositions validées (3.0.1) : fichiers sur disque, jamais envoyés ailleurs
                o = json.loads(corps or b"{}")
                d = DONNEES / "ameliorations"
                d.mkdir(parents=True, exist_ok=True)
                with VERROU_ECRITURE:
                    for cle, nom in (("observations", "observations.json"), ("propositions_validees", "propositions-validees.json")):
                        if isinstance(o.get(cle), (dict, list)):
                            tmp = d / (nom + ".tmp")
                            tmp.write_text(json.dumps(o[cle], ensure_ascii=False, indent=1), encoding="utf-8")
                            tmp.replace(d / nom)
                return self._json({"ok": True, "dossier": str(d)})
            if self.path == "/api/revenir":
                p = DONNEES / ("precedent-" + NOM_CORTEX)
                if not p.exists():
                    return self._json({"ok": False, "erreur": "pas de Cortex précédente"})
                cur, curm = local_cortex().read_bytes(), lire_json(DONNEES / NOM_MANIFESTE) or {}
                pm = lire_json(DONNEES / ("precedent-" + NOM_MANIFESTE)) or {}
                local_cortex().write_bytes(p.read_bytes())
                (DONNEES / NOM_MANIFESTE).write_text(json.dumps(pm, ensure_ascii=False), encoding="utf-8")
                p.write_bytes(cur)
                (DONNEES / ("precedent-" + NOM_MANIFESTE)).write_text(json.dumps(curm, ensure_ascii=False), encoding="utf-8")
                return self._json({"ok": True})
        except Exception as exc:  # message simple, jamais de secret dedans
            return self._json({"ok": False, "erreur": str(exc)}, 200)
        return self.send_error(404)


def port_libre(pref: int = 8766) -> int:
    for p in range(pref, pref + 30):
        with socket.socket() as s:
            try:
                s.bind(("127.0.0.1", p))
                return p
            except OSError:
                continue
    return 0


def main(argv=None) -> int:
    import argparse
    ap = argparse.ArgumentParser(description="elephantAI V4 / 4.0.2 (PC)")
    ap.add_argument("--port", type=int, default=0)
    ap.add_argument("--sans-navigateur", action="store_true")
    ap.add_argument("--etat", action="store_true", help="affiche l'état (Drive, versions) et quitte")
    a = ap.parse_args(argv)
    if a.etat:
        print(json.dumps(etat(), ensure_ascii=False, indent=1))
        return 0
    ancienne = DONNEES / "derniere-adresse.txt"
    if not a.port and ancienne.exists():  # déjà lancé : on rouvre simplement la page
        try:
            import urllib.request
            u = ancienne.read_text(encoding="utf-8").strip()
            if not re.fullmatch(r"http://127\.0\.0\.1:\d{1,5}/", u):  # seule adresse admise : ce PC (jamais une adresse externe)
                raise ValueError("adresse non locale ignorée")
            with urllib.request.urlopen(u + "api/etat", timeout=2) as r:
                if json.loads(r.read()).get("plateforme") == "pc":
                    if not a.sans_navigateur:
                        webbrowser.open(u)
                    return 0
        except Exception:
            pass
    port = a.port or port_libre()
    srv = ThreadingHTTPServer(("127.0.0.1", port), Gestion)
    url = f"http://127.0.0.1:{port}/"
    print(f"elephantAI V4 / {VERSION} : {url}  (fermer cette fenêtre arrête l'appli)", flush=True)
    (DONNEES / "derniere-adresse.txt").write_text(url, encoding="utf-8")
    if not a.sans_navigateur:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

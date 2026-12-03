#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
"""Serveur d'EXEMPLE pour l'adaptateur UIA d'elephantAI v3.0 (bibliothèque standard seulement, aucune API payante).

C'est un modèle pour un tiers : il montre le contrat, il ne contient AUCUNE vraie IA (il répond « [EXEMPLE] … »).
Remplacer la fonction repondre() par l'appel à UIA. Lancer :  python3 uia_exemple_serveur.py --port 8780
Sécurité : n'écoute que sur 127.0.0.1 ; n'accepte que les pages venant de 127.0.0.1/localhost (CORS) ; jeton Bearer facultatif (--jeton).
"""
import argparse
import json
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ORIGINE_OK = re.compile(r"^(http://(127\.0\.0\.1|localhost)(:\d+)?|moz-extension://[0-9a-f-]+|chrome-extension://[a-z]+)$")
JETON = None


def repondre(texte: str, contexte: dict) -> str:
    """À REMPLACER par l'appel à UIA. Doit renvoyer le texte de la réponse, tel quel."""
    return f"[EXEMPLE] UIA a bien reçu {len(texte)} caractères (tour {contexte.get('tour')})."


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _cors(self):
        o = self.headers.get("Origin")
        if o and ORIGINE_OK.match(o):
            self.send_header("Access-Control-Allow-Origin", o)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")

    def _json(self, o, code=200):
        b = json.dumps(o, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self._cors()
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def _autorise(self):
        return JETON is None or self.headers.get("Authorization") == "Bearer " + JETON

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        if self.path.rstrip("/") == "/v1/etat":
            return self._json({"ok": True, "nom": "UIA (exemple)", "version": "0.0-exemple"}) if self._autorise() else self._json({"ok": False, "code": "NON_AUTORISE", "message": "Jeton refusé."}, 401)
        self._json({"ok": False, "code": "INCONNU", "message": "route inconnue"}, 404)

    def do_POST(self):
        if self.path.rstrip("/") != "/v1/message":
            return self._json({"ok": False, "code": "INCONNU", "message": "route inconnue"}, 404)
        if not self._autorise():
            return self._json({"ok": False, "code": "NON_AUTORISE", "message": "Jeton refusé."}, 401)
        n = int(self.headers.get("Content-Length") or 0)
        try:
            o = json.loads(self.rfile.read(n) or b"{}")
        except ValueError:
            return self._json({"ok": False, "code": "JSON", "message": "corps illisible"}, 400)
        t = str(o.get("texte") or "")
        if not t:
            return self._json({"ok": False, "code": "VIDE", "message": "texte vide"}, 400)
        self._json({"ok": True, "reponse": repondre(t, o.get("conference") or {}), "id": o.get("id")})


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8780)
    ap.add_argument("--jeton", default=None)
    a = ap.parse_args()
    JETON = a.jeton
    print(f"UIA (exemple) sur http://127.0.0.1:{a.port}/v1/ (Ctrl+C pour arrêter)")
    ThreadingHTTPServer(("127.0.0.1", a.port), H).serve_forever()

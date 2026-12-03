#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
# Lance elephantAI dans le navigateur (serveur local 127.0.0.1, Python 3.10+, aucune dépendance). Usage : ./lancer.sh [--port N] [--sans-navigateur] [--etat]
# Données locales (journal de conférence…) : $ELEPHANTAI_V4_PC (défaut : ./donnees-locales, ignoré par git/zip).
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"; export PYTHONDONTWRITEBYTECODE=1
export ELEPHANTAI_EDITION="${ELEPHANTAI_EDITION:-vierge}"   # base de travail : aucune Cortex, aucun Drive cherché tout seul
export ELEPHANTAI_V4_PC="${ELEPHANTAI_V4_PC:-$ICI/donnees-locales}"
exec python3 "$ICI/windows/src/elephantai_pc.py" "$@"

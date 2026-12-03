#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
# elephantAI — UN SEUL script pour construire, tester et contrôler. Usage : ./construire.sh <commande> [...]
#   rapide              contrôle de version + syntaxe de chaque module web + reconstruction des paquets d'extension (quelques secondes)
#   tests [nom]         toute la suite (tests/lancer-tous-les-tests.sh) ou un seul fichier : ./construire.sh tests test-v301
#   demo [DOSSIER]      fabrique une Cortex de DÉMONSTRATION fictive (défaut : DEMO/cortex-demo/) — phrase de démo dans DEMO/cortex-demo/PHRASE-DEMO.txt
#   apk                 APK (édition vierge) dans $EAI_APK_DIR (défaut /tmp/eai-apk) : RELEASE signé si EAI_KEYSTORE + EAI_KEYSTORE_MDP_FICHIER, sinon debug (clé locale) ; EAI_APPID=… pour un identifiant à toi
#   scan                scanne ce dossier : secrets, Cortex, clés, identifiants Drive, chemins personnels (arrêt au moindre doute)
#   source-complet      régénère SOURCE-COMPLET-V<version>.md (tout le code en un fichier, pour relecture par une IA)
#   version X.Y.Z CODE  change la version PARTOUT (fichier VERSION → config, manifestes, gradle, serveur)
#   patch-creer ANCIEN [SORTIE]   patch léger ANCIEN → ce dossier        patch-appliquer PATCH DOSSIER [--a-blanc]   applique un patch
#   delta ANCIENNE.enc SOURCE SORTIE.eaid   correctif de Cortex (phrase dans ELEPHANTAI_PHRASE)
#   tout                rapide + scan + tests
# Rien ne part sur le réseau (sauf outils/installer_banc_tests.sh et npm/gradle) ; aucun Drive, aucun partage.
set -euo pipefail
R="$(cd "$(dirname "$0")" && pwd)"; cd "$R"; V="$(head -1 VERSION)"
cmd="${1:-aide}"; shift || true
rapide() {
  python3 outils/appliquer_version.py --verifier
  for f in web/*.js; do [ "$(basename "$f")" = sql-wasm.js ] || node --check "$f"; done
  ( cd extension && node construire.mjs >/dev/null ) && echo "extension : paquets reconstruits dans extension/paquet-*/ (générés, non versionnés)"
  echo "rapide OK (version $V)"
}
case "$cmd" in
  rapide) rapide ;;
  tests) if [ $# -ge 1 ]; then ( cd tests/v3 && MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1 node "$1.mjs" ); else tests/lancer-tous-les-tests.sh; fi ;;
  demo) python3 outils/fabriquer_cortex_demo.py "$@" ;;
  apk) D="${EAI_APK_DIR:-/tmp/eai-apk}"; mkdir -p "$D"; if [ -n "${EAI_KEYSTORE:-}" ]; then T=release; else T=debug; fi; android/construire-apk.sh web "$D/elephantAI-v$V-$T.apk" vierge ;;
  scan) python3 outils/scanner_secrets.py "$@" ;;
  source-complet) python3 outils/construire_source_complet.py ;;
  version) [ $# -eq 2 ] || { echo "usage : version X.Y.Z CODE"; exit 2; }; printf '%s\n%s\n' "$1" "$2" > VERSION; python3 outils/appliquer_version.py ;;
  patch-creer) python3 outils/patch_source.py creer --de "$1" --vers "$R" --sortie "${2:-patch-vers-$V.json}" ;;
  patch-appliquer) p="$1"; d="$2"; shift 2; python3 outils/patch_source.py appliquer --patch "$p" --dans "$d" "$@" ;;
  delta) python3 outils/cortex_delta.py --ancienne "$1" --source "$2" --sortie "$3" ;;
  tout) rapide; python3 outils/scanner_secrets.py; tests/lancer-tous-les-tests.sh ;;
  *) sed -n '2,16p' "$0" ;;
esac

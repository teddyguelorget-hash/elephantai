#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
# elephantAI v4 — lance tous les tests automatiques.
#   1) tests/v4/test-import-aide.mjs, test-securite.mjs, test-v403.mjs et test-v404.mjs : SANS navigateur (Node + python3 ; cryptography ≥ 44 pour Argon2id) — importateur, base, chiffrement JS↔Python,
#      aide hors ligne ; sel/nonce/en-tête versionné, journaux sans phrase, inventaire réseau exact, CSP, permissions Android.
#   2) tests/v3/*.mjs : dans de vrais navigateurs. Prérequis : outils/installer_banc_tests.sh (puppeteer-core + Chrome 158 + Firefox 161 dans .banc/),
#      ou EAI_BANC=/chemin/vers/navigateurs. Sans banc, seuls les tests (1) tournent.
# Aucune vraie IA, aucun site réel, aucun Drive, aucun envoi. Rapports : ${EAI_RAPPORTS:-/tmp/eai4-rapports}/*.json
set -u
ICI="$(cd "$(dirname "$0")" && pwd)"; RACINE="$(cd "$ICI/.." && pwd)"; OUT="${EAI_RAPPORTS:-/tmp/eai4-rapports}"; mkdir -p "$OUT"
KO=0
EAI_RAPPORT="$OUT/test-import-aide.json" node "$ICI/v4/test-import-aide.mjs" > "$OUT/test-import-aide.log" 2>&1 || KO=1
tail -n 1 "$OUT/test-import-aide.log"
EAI_RAPPORT="$OUT/test-securite.json" node "$ICI/v4/test-securite.mjs" > "$OUT/test-securite.log" 2>&1 || KO=1
tail -n 1 "$OUT/test-securite.log"
EAI_RAPPORT="$OUT/test-v403.json" node "$ICI/v4/test-v403.mjs" > "$OUT/test-v403.log" 2>&1 || KO=1
tail -n 1 "$OUT/test-v403.log"
EAI_RAPPORT="$OUT/test-v404.json" node "$ICI/v4/test-v404.mjs" > "$OUT/test-v404.log" 2>&1 || KO=1
tail -n 1 "$OUT/test-v404.log"
if [ ! -d "$ICI/v3/node_modules/puppeteer-core" ] || { [ -z "${EAI_BANC:-}" ] && [ ! -d "$RACINE/.banc/navigateurs" ]; }; then
  echo "banc navigateurs absent : tests navigateur sautés (outils/installer_banc_tests.sh, ou EAI_BANC=…)"; exit $KO
fi
( cd "$RACINE/extension" && node construire.mjs )
cd "$ICI/v3"
for t in test-unitaires test-serveur test-v301 test-v4-ui test-v403-ui test-v404-ui test-chromium-mv3 test-firefox-mv2; do
  MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1 EAI_RAPPORT="$OUT/$t.json" EAI_CAPTURES="${EAI_CAPTURES:-/tmp/eai4-captures}" node "$t.mjs" > "$OUT/$t.log" 2>&1 || KO=1
  tail -n 1 "$OUT/$t.log"
done
exit $KO

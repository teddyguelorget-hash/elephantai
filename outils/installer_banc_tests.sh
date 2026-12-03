#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
# Installe le banc de tests : puppeteer-core (npm) + Chrome 158 + Firefox 161 dans CODE/.banc/ (≈ 600 Mo, réseau nécessaire, rien de personnel).
# Alternative : pointer EAI_BANC vers un dossier qui contient chrome/linux-*/chrome-linux64/chrome et ff161/firefox/firefox.
set -euo pipefail
R="$(cd "$(dirname "$0")/.." && pwd)"
( cd "$R/tests/v3" && npm install --no-audit --no-fund )
mkdir -p "$R/.banc/navigateurs" && cd "$R/.banc/navigateurs"
npx --yes @puppeteer/browsers install chrome@158.0.8127.91 --path chrome
npx --yes @puppeteer/browsers install firefox@161.0 --path firefox
echo "banc installé dans $R/.banc/navigateurs"

#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
# Construit un zip Windows (lanceur Go + Python embarqué + interface web). N'embarque AUCUNE clé, AUCUNE Cortex (elle s'insère dans l'appli).
# Prérequis : Go (cross-compilation, rien à installer côté Windows) et le zip « Python embeddable package (64-bit) » 3.12 téléchargé sur python.org :
#   EAI_PYEMBED=/chemin/python-3.12.x-embed-amd64.zip  windows/build.sh [sortie.zip]
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"; APP="$(cd "$ICI/.." && pwd)"; V="$(head -1 "$APP/VERSION")"
: "${EAI_PYEMBED:?définis EAI_PYEMBED (zip Python embarqué Windows 64 bits)}"
NOM="elephantAI-v$V-windows"; CACHE="${TMPDIR:-/tmp}/eai-win-build"; PACK="$CACHE/$NOM"; OUT="$(realpath -m "${1:-$CACHE/$NOM.zip}")"
rm -rf "$CACHE"; mkdir -p "$PACK/python" "$PACK/lib" "$PACK/web"
( cd "$ICI/src" && GOOS=windows GOARCH=amd64 go build -trimpath -ldflags="-s -w -H windowsgui" -o "$PACK/elephantAI-v4.exe" lanceur.go )
python3 -c "import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])" "$EAI_PYEMBED" "$PACK/python"
PTH="$(ls "$PACK"/python/python3*._pth | head -1)"; printf 'python312.zip\n.\nLib\\site-packages\n..\\lib\nimport site\n' > "$PTH"
cp "$ICI/src/elephantai_pc.py" "$PACK/lib/"; cp -a "$APP/web/." "$PACK/web/"; printf '{"edition":"vierge"}\n' > "$PACK/web/edition.json"
# 4.0.4 : module expérimental « Conférence multi-IA » retiré du paquet par défaut (EAI_AVEC_CONFERENCE=1 pour le garder)
[ "${EAI_AVEC_CONFERENCE:-0}" = 1 ] || python3 "$APP/outils/edition_sans_conference.py" "$PACK/web"
printf '@echo off\r\nchcp 65001 >nul\r\ncd /d "%%~dp0"\r\n"python\\python.exe" "lib\\elephantai_pc.py" %%*\r\n' > "$PACK/elephantAI-v4.bat"
# web/DEMO = base de démonstration FICTIVE à phrase publique (4.0.3) : seule exception admise
if find "$PACK" -path "$PACK/web/DEMO" -prune -o \( -iname '*.key' -o -iname '*.enc' -o -iname '*cle-cortex*' -o -iname '*phrase*' \) -print | grep -q .; then echo "ERREUR : secret dans le paquet" >&2; exit 1; fi
( cd "$CACHE" && python3 -c "
import zipfile,pathlib
z=zipfile.ZipFile('$OUT','w',zipfile.ZIP_DEFLATED,compresslevel=6)
[z.write(p,p) for p in sorted(pathlib.Path('$NOM').rglob('*')) if p.is_file()]; z.close()" )
echo "OK $OUT $(du -h "$OUT" | cut -f1)"

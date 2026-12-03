#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
# Construit un APK DEBUG (signé avec la clé debug Android de TA machine, ~/.android/debug.keystore, créée automatiquement par Gradle).
# Aucune clé de publication n'est fournie ni attendue dans ce dépôt. Pour publier un jour : génère TA clé (voir DOCS/ANDROID-CLE-DE-SIGNATURE.md), hors dépôt.
# Usage : android/construire-apk.sh <dossier-web> <sortie.apk> [complete|vierge]
#   <dossier-web> : web/ ; JAVA_HOME (JDK 17 ou 21) et ANDROID_HOME (SDK Android, platform + build-tools) doivent être définis.
#   EAI_APPID=fr.exemple.monappli : identifiant d'appli à toi (recommandé : pour ne pas écraser une appli installée d'un autre développeur).
# Travaille dans une copie jetable ($TMPDIR/eai-apk-<edition>) ; ne modifie pas ce dossier.
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"; WEB="$(cd "$1" && pwd)"; OUT="$(realpath -m "$2")"; ED="${3:-vierge}"
: "${JAVA_HOME:?définis JAVA_HOME (JDK 17 ou 21)}"; : "${ANDROID_HOME:?définis ANDROID_HOME (SDK Android)}"
export ANDROID_SDK_ROOT="$ANDROID_HOME" PATH="$JAVA_HOME/bin:$PATH"
T="${TMPDIR:-/tmp}/eai-apk-$ED"
rm -rf "$T"; mkdir -p "$T"
( cd "$ICI/source" && tar --exclude=node_modules --exclude=www --exclude='*/build' --exclude=.gradle --exclude='android/app/src/main/assets/public' -cf - . ) | tar -xf - -C "$T"
mkdir -p "$T/www"; cp -a "$WEB/." "$T/www/"
echo "sdk.dir=$ANDROID_HOME" > "$T/android/local.properties"   # fichier local à ta machine, jamais copié dans le dépôt
# v4 : une seule édition publique, VIERGE (aucune donnée incluse) ; identifiant org.elephantai.v4 (s'installe à côté d'une v3 sans la toucher)
APPID="${EAI_APPID:-org.elephantai.v4}"; NOM="elephantAI v4"; VN="$(head -1 "$ICI/../VERSION")"
printf '{"edition":"vierge"}\n' > "$T/www/edition.json"
if [ "$APPID" != "org.elephantai.v4" ]; then
  sed -i "s/\"appId\": \"org.elephantai.v4\"/\"appId\": \"$APPID\"/" "$T/capacitor.config.json"
  sed -i "s/applicationId \"org.elephantai.v4\"/applicationId \"$APPID\"/" "$T/android/app/build.gradle"
  sed -i "s#>org.elephantai.v4<#>$APPID<#g" "$T/android/app/src/main/res/values/strings.xml"
fi
sed -i "s/versionName \"[^\"]*\"/versionName \"$VN\"/" "$T/android/app/build.gradle"
cd "$T" && npm install --no-audit --no-fund --silent && npx cap sync android >/dev/null
cd "$T/android" && ./gradlew assembleDebug --no-daemon -q
cp "$T/android/app/build/outputs/apk/debug/app-debug.apk" "$OUT"
echo "APK : $OUT $(du -h "$OUT" | cut -f1)"

#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2025-2026 Teddy Guelorget
# Construit un APK Android.
#   - RELEASE signé (publication) si EAI_KEYSTORE est défini : EAI_KEYSTORE=/chemin/hors-depot/ma-cle.jks EAI_KEYSTORE_MDP_FICHIER=/chemin/mot-de-passe.txt
#     [EAI_KEY_ALIAS=elephantai] (keystore PKCS12 : mot de passe de la clé = celui du keystore). Build release (non débogable), zipalign puis apksigner (schémas v2+v3), puis apksigner verify.
#   - EAI_APK_NON_SIGNE=1 : release NON signé, pour comparer son contenu à l'APK publié (outils/comparer_apk.py, docs/CONSTRUIRE-ET-VERIFIER.md).
#   - sinon DEBUG (clé debug Android de TA machine, ~/.android/debug.keystore) : pour tester seulement.
# Aucune clé n'est fournie ni attendue dans ce dépôt ; le mot de passe est lu depuis un fichier, jamais affiché (voir docs/ANDROID-CLE-DE-SIGNATURE.md).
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
# 4.0.4 : module expérimental « Conférence multi-IA » retiré de l'APK par défaut (EAI_AVEC_CONFERENCE=1 pour le garder)
[ "${EAI_AVEC_CONFERENCE:-0}" = 1 ] || python3 "$ICI/../outils/edition_sans_conference.py" "$T/www"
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
if [ -n "${EAI_KEYSTORE:-}" ]; then
  : "${EAI_KEYSTORE_MDP_FICHIER:?définis EAI_KEYSTORE_MDP_FICHIER (fichier contenant le mot de passe du keystore)}"
  BT="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
  cd "$T/android" && ./gradlew assembleRelease --no-daemon -q
  NS="$T/android/app/build/outputs/apk/release/app-release-unsigned.apk"
  "$BT/zipalign" -f -p 4 "$NS" "$T/aligne.apk"
  "$BT/apksigner" sign --ks "$EAI_KEYSTORE" --ks-key-alias "${EAI_KEY_ALIAS:-elephantai}" --ks-pass "file:$EAI_KEYSTORE_MDP_FICHIER" \
    --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --out "$OUT" "$T/aligne.apk"
  "$BT/apksigner" verify --verbose "$OUT" | grep -E "^Verifies|Verified using v[123]" || true
  "$BT/apksigner" verify "$OUT"
  rm -f "$OUT.idsig"
elif [ "${EAI_APK_NON_SIGNE:-0}" = 1 ]; then
  # 4.0.4 : release NON signé, pour vérifier un APK publié : python3 outils/comparer_apk.py <publié.apk> <ce fichier>
  cd "$T/android" && ./gradlew assembleRelease --no-daemon -q
  cp "$T/android/app/build/outputs/apk/release/app-release-unsigned.apk" "$OUT"
else
  cd "$T/android" && ./gradlew assembleDebug --no-daemon -q
  cp "$T/android/app/build/outputs/apk/debug/app-debug.apk" "$OUT"
fi
echo "APK : $OUT $(du -h "$OUT" | cut -f1)"

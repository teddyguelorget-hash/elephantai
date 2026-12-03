# APK Android : clé de signature

**Ce dépôt ne contient aucune clé de signature** (ni `*.jks`, ni `*.keystore`, ni mot de passe de clé).

## Build de développement (APK « debug »)
`./construire.sh apk` (ou `android/construire-apk.sh web sortie.apk`) construit un APK **debug** signé automatiquement par Gradle avec la clé debug **de ta machine** (`~/.android/debug.keystore`, créée au premier build). Conséquences :
- Un APK debug construit chez toi **ne s'installe pas par-dessus** un APK signé avec la clé debug d'une autre machine (Android refuse : signatures différentes). C'est voulu : tes données ne se mélangent pas.
- Définis un identifiant d'appli à toi pour ne pas entrer en conflit avec l'appli d'origine : `EAI_APPID=fr.exemple.tonappli ./construire.sh apk`.
- Prérequis : `JAVA_HOME` (JDK 17 ou 21), `ANDROID_HOME` (SDK Android avec une plateforme et des build-tools), Node/npm (Capacitor).

## Générer SA clé de publication (plus tard, hors dépôt)
```bash
keytool -genkeypair -v -keystore ~/cles/elephantai-release.jks -alias elephantai -keyalg RSA -keysize 4096 -validity 10000
```
Garde le fichier et ses mots de passe **hors de ce dossier** (gestionnaire de mots de passe, sauvegarde chiffrée). Pour signer : ajoute une configuration `signingConfigs.release` dans ton `build.gradle` **locale** qui lit le chemin et les mots de passe depuis des variables d'environnement ou un `~/.gradle/gradle.properties` personnel — jamais depuis un fichier du dépôt. Puis `./gradlew assembleRelease` (ou `bundleRelease`). **Perdre cette clé = ne plus pouvoir mettre à jour l'appli publiée.**

## Rappels
- `android/source/android/local.properties` est généré à chaque build dans la copie jetable ; il n'est jamais copié dans le dépôt.
- `android/source/www/` et `android/source/android/app/src/main/assets/public/` sont des copies générées de `web/` : ne pas les versionner.

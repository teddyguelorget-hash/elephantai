# APK Android : clé de signature

**Ce dépôt ne contient aucune clé de signature** (ni `*.jks`, ni `*.keystore`, ni mot de passe de clé).

## Build de développement (APK « debug », pour tester seulement)
`./construire.sh apk` (ou `android/construire-apk.sh web sortie.apk`) construit un APK **debug** signé automatiquement par Gradle avec la clé debug **de ta machine** (`~/.android/debug.keystore`, créée au premier build). Conséquences :
- Un APK debug construit chez toi **ne s'installe pas par-dessus** un APK signé avec la clé debug d'une autre machine (Android refuse : signatures différentes). C'est voulu : tes données ne se mélangent pas.
- Définis un identifiant d'appli à toi pour ne pas entrer en conflit avec l'appli d'origine : `EAI_APPID=fr.exemple.tonappli ./construire.sh apk`.
- Prérequis : `JAVA_HOME` (JDK 17 ou 21), `ANDROID_HOME` (SDK Android avec une plateforme et des build-tools), Node/npm (Capacitor).

## APK « release » signé (publication)
Les APK publiés dans les [Releases GitHub](https://github.com/teddyguelorget-hash/elephantai/releases) sont des builds **release** (non débogables), signés avec la clé de l'auteur (schémas APK v1, v2 et v3).

Empreinte SHA-256 du certificat de signature officiel (CN=Teddy Guelorget, RSA 4096, valable jusqu'au 3 décembre 2056) :

```
A4:EB:DF:45:78:61:DF:3B:14:77:BF:51:81:82:11:58:49:F4:35:E3:F1:FD:4F:BC:91:FB:19:4E:6F:D3:97:4C
```

Vérifier un APK téléchargé (build-tools Android) :
```bash
apksigner verify --print-certs elephantAI-v4.0.0-release.apk
# → « Signer #1 certificate SHA-256 digest: a4ebdf457861df3b1477bf5181821158 49f435e3f1fd4fbc91fb194e6fd3974c » (sans les espaces)
```
Si l'empreinte diffère, **n'installe pas** : ce n'est pas un APK officiel.

Construire TON APK release avec TA clé (gardée hors du dépôt) :
```bash
keytool -genkeypair -keystore ~/cles/ma-cle.jks -storetype PKCS12 -alias elephantai -keyalg RSA -keysize 4096 -validity 10958 -dname "CN=Ton Nom"
EAI_KEYSTORE=~/cles/ma-cle.jks EAI_KEYSTORE_MDP_FICHIER=~/cles/mot-de-passe.txt EAI_APPID=fr.exemple.tonappli ./construire.sh apk
```
Le mot de passe est lu depuis un fichier (jamais en argument visible, jamais dans le dépôt). **Perdre cette clé = ne plus pouvoir mettre à jour l'appli installée.** Garde une sauvegarde chiffrée hors de la machine.

## Rappels
- `android/source/android/local.properties` est généré à chaque build dans la copie jetable ; il n'est jamais copié dans le dépôt.
- `android/source/www/` et `android/source/android/app/src/main/assets/public/` sont des copies générées de `web/` : ne pas les versionner.

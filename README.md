# elephantAI v4

*English: [README.en.md](README.en.md).*

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24766175.svg)](https://doi.org/10.5281/zenodo.24766175)

**Ta mémoire de conversations avec les IA, sur ton appareil, hors ligne et chiffrée.**

elephantAI rassemble dans une seule base locale (« Cortex ») les conversations que tu as eues avec différentes IA (Gemini, ChatGPT, Claude, Grok, Mistral, Perplexity, Copilot, DeepSeek…), à partir des **exports officiels** que chaque service te donne, ou d'un simple **copier-coller**. Tu peux ensuite tout rechercher en quelques millisecondes, sans connexion.

La version 4.0.0 est la **première base publique** du projet : elle est livrée **vide**, sans aucune donnée, et se remplit avec TES exports. Dernière version : **4.0.4** (chiffrement Argon2id, verrouillage automatique, mémoire effacée au verrouillage, module conférence retiré des binaires officiels ; APK Android d'abord) : voir [`CHANGELOG.md`](CHANGELOG.md).

## Ce que fait la v4

- **Aide intégrée hors ligne** : bouton « ? » disponible dès l'installation, avant toute base ou connexion. Barre de recherche intelligente (plus de 90 fiches en français : installation, premier lancement, Google Takeout, export de chaque IA, stockage, confidentialité, dépannage…), tolérante aux fautes de frappe et à la dictée vocale du clavier. Aucun serveur, aucune API.
- **Guide d'export pas à pas** pour chaque IA, avec ce qu'il faut faire quand un service ne propose pas d'export (copier-coller).
- **Importateur local** : fichiers `.zip`, `.json`, `.html`, `.csv`, `.txt`/`.md`, ou texte collé. Formats reconnus : Google Takeout « Mon activité » Gemini (JSON et HTML), ChatGPT, Claude, Grok, DeepSeek, Perplexity, Mistral, Copilot (CSV), plus un lecteur générique pour les JSON inconnus.
- **Base chiffrée** : SQLite + recherche plein texte FTS5, compressée puis chiffrée en AES-256-GCM (clé dérivée de ta phrase secrète par **Argon2id** — 64 Mio, 3 passes, RFC 9106 — depuis la 4.0.4 ; les fichiers plus anciens, en PBKDF2-SHA256 600 000 itérations, restent lisibles ; sel et nonce aléatoires neufs à chaque enregistrement ; en-tête versionné `ELEAIM2` authentifié ; les bases `ELEAIM1` existantes restent lisibles). **Verrouillage automatique** après 15 min sans activité (réglable). La phrase n'est jamais enregistrée ni journalisée.
- **Ajout sans doublon** : tu peux réimporter un export plus récent, seuls les nouveaux messages sont ajoutés (comparaison exacte, aucune empreinte courte).
- **Démo intégrée** : « Essayer avec la base de démo » ouvre des conversations inventées (phrase publique), en mémoire seulement, pour voir l'appli avant d'importer quoi que ce soit.
- **Sauvegarde** : « Exporter ma base chiffrée » (Réglages) produit un fichier chiffré que tu ranges où tu veux (carte SD, clé USB, ton propre cloud).
- **Zéro connexion sortante par défaut, vérifiable** : le cœur de l'appli (import, index, recherche, aide) ne contient aucun code réseau. Les seules connexions possibles sont listées et justifiées une par une dans `tests/v4/test-securite.mjs` (le test échoue si une nouvelle apparaît) et bornées par la CSP de `web/index.html` : l'appli elle-même, `127.0.0.1` (serveur local PC) et, **seulement si tu colles un lien Google Drive**, le téléchargement de TON fichier chiffré. Sur Android, la permission INTERNET sert uniquement à ce téléchargement à la demande. Ce ne sont pas des appels réseau, mais des **pages que tu ouvres toi-même** : la case « Google » de la recherche (décochée par défaut) ouvre `google.com` avec ta recherche, le lecteur Drive s'affiche si tu colles un lien Drive, et le module conférence (coupé par défaut) ouvre les sites des IA.
- **Module « conférence multi-IA » (expérimental)** : **absent des binaires officiels depuis la 4.0.4** (APK, Linux, Windows). Il reste dans le code source, isolé et désactivé par défaut, pour qui le construit soi-même (`EAI_AVEC_CONFERENCE=1`). Il n'envoie jamais rien sans un clic de validation de ta part. Voir ci-dessous.

## Ce que la v4 ne fait PAS (volontairement)

- Pas de compte, pas d'inscription, pas de serveur elephantAI.
- Pas de récupération automatique de tes conversations : pas d'automatisation de navigateur, pas de lecture de cookies, pas de contournement de captcha ou de protection. Si un service refuse (erreur 403/429…), on s'arrête : utilise son export officiel ou le copier-coller.
- Pas d'API payante, pas de télémétrie.
- Pas de saisie vocale propre à l'appli (hors périmètre de la v4 ; la dictée du clavier de ton téléphone fonctionne dans la barre de recherche et dans l'Aide).

## Installation rapide

Tous les binaires officiels sont dans les **[Releases GitHub](https://github.com/teddyguelorget-hash/elephantai/releases)** (dernière : [v4.0.4](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.4), Android reconstruit depuis le tag `v4.0.4` ; Windows et Linux restent ceux de la [v4.0.3](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.3) pour l'instant). Chaque release joint un fichier [`SHA256SUMS.txt`](https://github.com/teddyguelorget-hash/elephantai/releases/download/v4.0.4/SHA256SUMS.txt). Les mêmes empreintes sont recopiées plus bas, dans ce README (canal séparé de la release).

### Android
1. Télécharge [`elephantAI-v4.0.4-release.apk`](https://github.com/teddyguelorget-hash/elephantai/releases/download/v4.0.4/elephantAI-v4.0.4-release.apk) depuis la [Release v4.0.4](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.4) (build **release**, signé par l'auteur, non débogable). Elle s'installe **par-dessus** la v4.0.0 / v4.0.1 / v4.0.2 / v4.0.3 release (même clé) en gardant ta base.
2. Touche le fichier dans l'appli Fichiers. Android demande d'autoriser « Installer des applis inconnues » pour l'appli qui ouvre l'APK : autorise-la (tu pourras le retirer après).
3. **Play Protect** peut proposer d'analyser l'appli ou afficher « Appli non reconnue » : c'est normal hors Play Store. Laisse l'analyse se faire, puis « Plus de détails » → « Installer quand même ». Vérifie l'empreinte (plus bas) si tu as un doute.
4. Ouvre « elephantAI v4 » (identifiant `org.elephantai.v4`) : au premier lancement, l'éléphant te fait une courte visite guidée (que tu peux passer, et revoir depuis l'Aide), puis « Créer ma base ».

Si tu avais installé l'ancien APK « debug », désinstalle-le d'abord (exporte ta base avant : Réglages → « Exporter ma base chiffrée ») : Android refuse de remplacer une appli signée par une autre clé.

### Vérifier les fichiers

Ces empreintes sont publiées **ici, sur la branche `main`**, en plus de celles jointes à la [Release](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.4). C'est un **canal séparé** : quelqu'un qui pourrait remplacer les binaires d'une release (et le `SHA256SUMS.txt` ou la clé publique qui l'accompagnent) ne modifierait pas automatiquement ce README. Compare toujours ce que tu télécharges avec les valeurs ci-dessous (ou avec une copie de ce fichier que tu as déjà mise de côté). Portée de cette preuve et limites : [`docs/PREUVE-ET-CONFIANCE.md`](docs/PREUVE-ET-CONFIANCE.md).

Les sommes SHA-256 ci-dessous ont été vérifiées le 5 décembre 2026 (Europe/Paris, v4.0.4) en retéléchargeant chaque fichier publié et en recalculant son empreinte : elles correspondent aux fichiers réellement publiés.

#### Clé GPG (tags signés)

Empreinte complète (ed25519) :

```
B3DB52DE44A55E785E5EA3DF789DBDEB1984F06D
```

Titulaire : `Teddy Guelorget (elephantAI release) <teddyguelorget-hash@users.noreply.github.com>`.

```bash
# Importer la clé publique (jointe à la release, ou exportée ailleurs),
# puis vérifier qu'elle a bien cette empreinte — avant de lui faire confiance.
gpg --import elephantai-v4-cle-publique-gpg.asc
gpg --fingerprint B3DB52DE44A55E785E5EA3DF789DBDEB1984F06D
# Doit afficher exactement :
#   B3DB 52DE 44A5 5E78 5E5E  A3DF 789D BDEB 1984 F06D

# Vérifier le tag git signé (depuis un clone du dépôt).
# `git tag -v` appelle gpg --verify sur l'objet du tag.
git tag -v v4.0.4
# équivalent : git verify-tag v4.0.4
```

Si tu as un fichier de signature détachée (`.sig` / `.asc` à côté d'un fichier), la commande directe est `gpg --verify fichier.sig fichier`.

#### Certificat de l'APK Android

L'APK officiel `elephantAI-v4.0.4-release.apk` (comme les APK v4.0.0 à v4.0.3 avant lui ; build **release**, non débogable) doit être signé par le certificat **CN=Teddy Guelorget**, empreinte SHA-256 :

```
A4:EB:DF:45:78:61:DF:3B:14:77:BF:51:81:82:11:58:49:F4:35:E3:F1:FD:4F:BC:91:FB:19:4E:6F:D3:97:4C
```

```bash
apksigner verify --print-certs elephantAI-v4.0.4-release.apk
# → Signer #1 certificate DN: CN=Teddy Guelorget
# → Signer #1 certificate SHA-256 digest:
#   a4ebdf457861df3b1477bf518182115849f435e3f1fd4fbc91fb194e6fd3974c
```

Toute autre empreinte = APK non officiel : ne l'installe pas. Détails : [`docs/ANDROID-CLE-DE-SIGNATURE.md`](docs/ANDROID-CLE-DE-SIGNATURE.md).

#### Sommes SHA-256 des fichiers publiés

Contenu de [`SHA256SUMS.txt`](https://github.com/teddyguelorget-hash/elephantai/releases/download/v4.0.4/SHA256SUMS.txt) de la release **v4.0.4** (APK et source reconstruits depuis le tag `v4.0.4` ; Windows et Linux n'y figurent pas) :

```
cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30  Apache-2.0.txt
f6d104e8620155f3a57ff20f036d04f17729ac898281522ab687ccf42f15df44  elephantAI-v4.0.4-release.apk
d63d83890f1b77c847c06a748143dc02ac1660ea51adce553838240cc59c658c  elephantai-v4-cle-publique-gpg.asc
3f20337ea44bdd11a644991d3bb420111455d8aa7e363b2e6d07c4c4d65161ec  elephantai-v4.0.4-source.zip
```

Releases précédentes (toujours en ligne) : [v4.0.3](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.3) (y compris les binaires Windows et Linux, encore à utiliser en attendant une 4.0.4 pour ces systèmes), [v4.0.2](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.2), [v4.0.1](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.1) et [v4.0.0](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.0). Leurs empreintes sont dans leur propre `SHA256SUMS.txt` et dans l'historique de ce fichier (v4.0.3 : [README au commit 9a51bb2](https://github.com/teddyguelorget-hash/elephantai/blob/9a51bb2/README.md#sommes-sha-256-des-fichiers-publi%C3%A9s) ; v4.0.2 : [README au commit 3824f2a](https://github.com/teddyguelorget-hash/elephantai/blob/3824f2a/README.md#sommes-sha-256-des-fichiers-publi%C3%A9s) ; v4.0.1 et v4.0.0 : [README au commit 2dba9a6](https://github.com/teddyguelorget-hash/elephantai/blob/2dba9a63c1995e0da6b671fdf53cb1dd817aaa4c/README.md#sommes-sha-256-des-fichiers-publi%C3%A9s)).

```bash
# Linux / macOS : place SHA256SUMS.txt à côté des fichiers téléchargés, puis :
sha256sum -c SHA256SUMS.txt

# Windows PowerShell (exemple pour un fichier) :
Get-FileHash .\elephantAI-v4.0.4-release.apk -Algorithm SHA256
```

Les `.exe` Windows ne sont pas signés Authenticode : SmartScreen affichera un avertissement ; fie-toi à l'empreinte SHA-256 ci-dessus.

### Linux / macOS (navigateur, depuis le code source)
Python 3.10+ requis pour lancer depuis le code source (les versions Linux et Windows téléchargées l'embarquent déjà), aucune dépendance à installer :
```
./lancer.sh
```
L'appli s'ouvre dans ton navigateur sur `http://127.0.0.1:<port>` (serveur local uniquement). Données dans `./donnees-locales/` (ou `$ELEPHANTAI_V4_PC`).

Ou, sans Python : l'exécutable Linux autonome `elephantai-v4.0.3-linux`, le paquet `elephantai-v4_4.0.3_amd64.deb` ou l'archive `elephantai-v4.0.3-linux-web.tar.gz` de la [Release v4.0.3](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.3) (pas encore de binaire Linux 4.0.4).

### Windows
`elephantai-v4.0.3.exe` ou `elephantAI-v4.0.3-windows-portable.zip` depuis la [Release v4.0.3](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.3) (pas encore de binaire Windows 4.0.4 ; non signés Authenticode : Windows SmartScreen affiche un avertissement, vérifie l'empreinte SHA-256), ou `python windows\src\elephantai_pc.py` (Python 3.10+).

### Chromebook
Le `.deb` dans l'environnement Linux du Chromebook (conseillé), ou l'APK.

## C'est quoi une Cortex ?

Une Cortex, c'est la **sauvegarde chiffrée de ta base** : tout ton historique d'IA réuni dans un seul fichier, `cortex.sqlite.gz.enc`, protégé par ta phrase de passe. Tu n'en as pas au début : tu crées ta base avec « Créer ou compléter ma base », puis l'appli te fabrique ta Cortex quand tu touches « Exporter ma base chiffrée » dans Réglages. Elle sert à retrouver ta base sur un autre appareil ou après une réinstallation.

Pour la rouvrir sur un appareil qui n'a pas encore de base : sur l'écran d'accueil, touche « J'ai déjà une sauvegarde Cortex », puis « Choisir depuis Drive / Fichiers », et tape ta phrase. Ce bouton est replié au premier lancement (depuis la v4.0.3) : un nouvel utilisateur n'en a pas besoin.

## Sauvegarde en deux étages

1. **Le filet de sécurité** : garde tes exports d'origine (zip, json, html) de côté, idéalement sur une **clé USB hors ligne**, car ils sont **en clair**. Pas dans un dossier partagé ni synchronisé.
2. **Le coffre-fort actif** : elephantAI, ta base chiffrée. Exporte-la régulièrement (Réglages → « Exporter ma base chiffrée ») et range le fichier où tu veux.

Si tout disparaît, tu réimportes tes exports ; si tu changes d'appareil, tu rouvres ta sauvegarde chiffrée.

## Tu as un assistant IA ?

Un assistant (bot, agent) peut t'aider à demander tes exports et à les ranger ; sur ordinateur, il peut aussi chercher dans ta base en lecture seule via le pont MCP, si tu le branches toi-même. C'est toi qui te connectes aux sites ; ne donne jamais un mot de passe ni ta phrase à une IA. Pas à pas, avec des demandes à copier-coller : [`docs/TUTO-ASSISTANT-IA.md`](docs/TUTO-ASSISTANT-IA.md). S'il n'y a pas d'export officiel, le même type d'assistant — s'il a son propre navigateur — peut t'aider à copier tes conversations déjà ouvertes sur ton compte : voir la section suivante.

## Récupérer tes historiques

Le détail, compte par compte et format par format : [`docs/EXTRAIRE-SES-HISTORIQUES.md`](docs/EXTRAIRE-SES-HISTORIQUES.md) (English: [`docs/GETTING-YOUR-HISTORY.md`](docs/GETTING-YOUR-HISTORY.md)). L'Aide et le guide intégrés à l'appli indiquent la date de la dernière vérification des menus (3 décembre 2026).

Trois voies, dans cet ordre :

1. **L'export officiel** de chaque service (tableau ci-dessous) : tu le demandes, connecté à ton compte, puis tu déposes le fichier dans « Créer ou compléter ma base ». Tu peux en déposer plusieurs d'un coup.
2. **Google Takeout**, pour Gemini : une archive **par compte Google** (il n'y a pas d'export unique pour tous tes comptes). Dans l'appli, tout va dans **une seule base** : ce n'est pas des « collections » séparées. Si tu importes deux Takeout de deux comptes dans la même base, l'activité Gemini **du même jour est fusionnée** en une seule conversation (l'identifiant ne porte pas le nom du compte). Pour garder les comptes distincts : une Cortex par compte, que tu rouvres selon le besoin. Voir le doc lié.
3. **S'il n'y a pas d'export, ou qu'il est incomplet** (par exemple Grok dans l'appli X) : un navigateur **extérieur** à l'appli. Tu copies le texte, tu enregistres la page, ou tu demandes à un assistant qui a son propre ordinateur et son propre navigateur (par exemple Grok Bot) d'ouvrir tes conversations — déjà ouvertes sur **ton** compte — et d'en enregistrer le texte en fichiers. Respecte les conditions d'utilisation de chaque service ; ne donne jamais un mot de passe ni ta phrase à l'outil. Cette voie garde aussi les hésitations et les à-côtés : elephantAI les conserve volontairement, l'intention d'une conversation vit aussi dans ce bruit-là.

| Source | Méthode | Format à déposer | Importé comme |
|---|---|---|---|
| Gemini (un compte Google) | Takeout de ce compte | `.zip` Takeout (JSON ou HTML) | Gemini, une conversation **par jour** |
| Gemini (plusieurs comptes) | un Takeout **par** compte | plusieurs `.zip` | même base : jours identiques fusionnés ; sinon une Cortex par compte |
| ChatGPT | export officiel | `.zip` / `conversations.json` | une conversation par identifiant (+ branches à part) |
| Claude | export officiel (site ou bureau, pas l'appli mobile) | `.zip` / `conversations.json` | une conversation par identifiant |
| Grok (grok.com) | export officiel, accounts.x.ai | `.zip` (`prod-grok-backend.json`) | une conversation par identifiant |
| DeepSeek | export officiel (site web, pas l'appli mobile) | `.zip` / `conversations.json` | une conversation par identifiant (+ branches à part) |
| Mistral (Le Chat) | export officiel | JSON ou `.zip` (format non documenté) | lecture générique, sans garantie |
| Perplexity | export officiel, ou Markdown d'une discussion | `.zip` / JSON / `.md` | lecture générique, sans garantie |
| Copilot | tableau de bord confidentialité Microsoft (compte **personnel** seulement) | `.csv` | Copilot (environ 18 mois ; pas les comptes travail / école) |
| Autre, export incomplet, Grok dans l'appli X | navigateur externe (copie, page enregistrée, ou assistant) | texte collé, `.txt`, `.md`, `.html` | l'IA que tu choisis, ou « Autre » |

L'importeur ne lit pas les PDF ni les images (pas d'OCR), ni l'archive d'un compte X. Mistral et Perplexity n'ont pas de format documenté : si le fichier n'est pas reconnu, colle le texte.

## Confidentialité et responsabilité

- Tout reste sur ton appareil. elephantAI ne transmet rien à personne.
- Sur Android, l'appli est exclue de la sauvegarde automatique Android (`allowBackup=false`) et efface ses copies temporaires des exports à la fin de chaque import.
- Sur PC, la base vit dans le navigateur, liée à l'adresse `http://127.0.0.1:8766`. Si ce port est occupé, l'appli prend le suivant : c'est une autre adresse, donc ta base n'y apparaît pas ; ferme l'autre programme et relance, ou rouvre ta sauvegarde chiffrée.
- Tu es seul responsable des données que tu importes, de leur conservation et de ta phrase secrète : **phrase perdue = base illisible**, personne ne peut la récupérer.
- Respecte les conditions d'utilisation de chaque service et la vie privée des personnes citées dans tes conversations.
- Logiciel fourni « tel quel », sans garantie (voir LICENSE).
- elephantAI n'est ni affilié, ni parrainé, ni approuvé par Google, OpenAI, Anthropic, xAI, Mistral AI, Perplexity, Microsoft, DeepSeek ou tout autre service cité : leurs noms sont des marques de leurs titulaires, utilisés uniquement pour dire d'où viennent les exports que TU importes.
- Ce dépôt ne contient **aucune conversation réelle** ni aucune donnée personnelle : les exemples (`tests/data/`, `DEMO/`) sont fictifs.

### ⚠️ Module « conférence multi-IA » (expérimental, hors binaires officiels depuis la 4.0.4)

Depuis la 4.0.4, les binaires officiels sont construits **sans** ce module (`outils/edition_sans_conference.py`, appliqué par `windows/build.sh` et `android/construire-apk.sh`) : hors de ce module, l'appli n'automatise aucun site. Pour le garder dans un binaire que tu construis toi-même : `EAI_AVEC_CONFERENCE=1`.

Ce module est **expérimental**. Il est proposé pour **interpeller les développeurs de modèles de langage** : un utilisateur devrait pouvoir, sous son seul contrôle, faire dialoguer les IA dont il est déjà client.

Il écrit une question que tu as validée dans les pages web d'IA où tu es déjà connecté et lit les réponses. **Les conditions d'utilisation de plusieurs services interdisent l'accès automatisé ou l'extraction programmatique de leurs réponses** (par exemple celles d'OpenAI/ChatGPT, d'Anthropic/Claude, de xAI/Grok et de Mistral/Le Chat). L'activer peut te valoir une restriction ou une suspension de TON compte chez eux. Il est fourni à titre expérimental, **sous ta seule responsabilité** ; l'import d'exports officiels et le copier-coller, eux, ne posent pas ce problème.

Fichiers concernés : `web/conference.js`, `extension/` (voir `docs/EXPERIMENTAL.md` et `extension/LISEZMOI.md`).

## Pour les développeurs

- Structure : `web/` (appli), `android/` (Capacitor), `windows/src/elephantai_pc.py` (serveur local PC), `core/` + `compiler.py` (outils Python), `extension/` (module conférence, expérimental), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
- **Récupérer ses historiques** (ce que l'importeur lit vraiment) : [`docs/EXTRAIRE-SES-HISTORIQUES.md`](docs/EXTRAIRE-SES-HISTORIQUES.md) (English : [`docs/GETTING-YOUR-HISTORY.md`](docs/GETTING-YOUR-HISTORY.md)).
- **Formats spécifiés** (lisibles sans ce code, avec vecteurs de test) : [`docs/FORMAT-CORTEX.md`](docs/FORMAT-CORTEX.md). Modèle de menace : [`docs/MODELE-DE-MENACE.md`](docs/MODELE-DE-MENACE.md). Pont MCP : [`docs/API-MCP.md`](docs/API-MCP.md). Reconstruire et vérifier : [`docs/CONSTRUIRE-ET-VERIFIER.md`](docs/CONSTRUIRE-ET-VERIFIER.md). Gouvernance : [`GOVERNANCE.md`](GOVERNANCE.md).
- Tests : `node tests/v4/test-import-aide.mjs`, `node tests/v4/test-securite.mjs` et `node tests/v4/test-v403.mjs` (sans navigateur ; chiffrement, vecteurs de format, journaux, inventaire réseau, CSP, permissions Android ; CI GitHub prête dans `outils/ci/github-actions-tests.yml`, pas encore active : à copier dans `.github/workflows/`), `tests/lancer-tous-les-tests.sh` (navigateurs réels si le banc est installé : `outils/installer_banc_tests.sh`).
- Dépendance Python épinglée : `requirements.txt`. Archive web reproductible : `python3 outils/construire_web_reproductible.py`.
- Exemples d'exports **fictifs** pour chaque format : `tests/data/exports-exemples/`.
- Base de démo fictive : `DEMO/cortex-demo/` et, intégrée à l'appli, `web/DEMO/` (phrase publique dans `PHRASE-DEMO.txt`).
- Scan de secrets : `python3 outils/scanner_secrets.py` (et `gitleaks detect --no-git --source .`).
- Ne versionne jamais de données personnelles : `.gitignore` exclut bases, index, exports et clés.

## Gouvernance

Mainteneur unique aujourd'hui ; une personne de confiance est désignée pour la continuité. Les contributions de code s'ouvriront **par paliers** : contrat de contribution (`CLA.md`) relu par un juriste, puis tests de fidélité publics, puis co-maintenance. Détail : [`GOVERNANCE.md`](GOVERNANCE.md).

## Sécurité

Signale une faille **en privé** via [GitHub Security Advisories](https://github.com/teddyguelorget-hash/elephantai/security/advisories/new), pas dans une issue publique. Voir [`SECURITY.md`](SECURITY.md).

## Auteur

**Teddy Guelorget** (« TedX ») — compte GitHub [`teddyguelorget-hash`](https://github.com/teddyguelorget-hash). Pour citer le projet, vois [`CITATION.cff`](CITATION.cff) et le **DOI concept (toutes les versions)** : [10.5281/zenodo.24766175](https://doi.org/10.5281/zenodo.24766175). DOI de la version 4.0.4 seule : [10.5281/zenodo.24874221](https://doi.org/10.5281/zenodo.24874221) ; version 4.0.3 : [10.5281/zenodo.24770296](https://doi.org/10.5281/zenodo.24770296) ; version 4.0.2 : [10.5281/zenodo.24767700](https://doi.org/10.5281/zenodo.24767700) ; version 4.0.1 : [10.5281/zenodo.24766176](https://doi.org/10.5281/zenodo.24766176).

## Licence : double licence AGPL-3.0 + commerciale

- **Gratuit, AGPL-3.0-only** — voir [`LICENSE`](LICENSE). Tu peux utiliser, modifier et redistribuer elephantAI, y compris commercialement, à condition de publier ton code source complet sous AGPL si tu distribues ta version ou si tu l'offres comme service accessible par réseau.
- **Licence commerciale** — si tu veux intégrer elephantAI dans un produit fermé, voir [`COMMERCIAL.md`](COMMERCIAL.md).
- **Contribuer** — voir [`CONTRIBUTING.md`](CONTRIBUTING.md) et [`CLA.md`](CLA.md) (projet de texte, en cours de relecture juridique).
- **Attributions et marques** — voir [`NOTICE`](NOTICE), [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md) et [`licences/`](licences/) (texte Apache-2.0 des bibliothèques AndroidX intégrées à l'APK, joint aussi aux binaires). Le nom et le logo « elephantAI » ne sont pas couverts par la licence du code.

Les données que tu importes et ta base Cortex t'appartiennent : la licence ne concerne que le code du logiciel.

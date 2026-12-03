# elephantAI v4

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24766175.svg)](https://doi.org/10.5281/zenodo.24766175)

**Ta mémoire de conversations avec les IA, sur ton appareil, hors ligne et chiffrée.**

elephantAI rassemble dans une seule base locale (« Cortex ») les conversations que tu as eues avec différentes IA (Gemini, ChatGPT, Claude, Grok, Mistral, Perplexity, Copilot, DeepSeek…), à partir des **exports officiels** que chaque service te donne, ou d'un simple **copier-coller**. Tu peux ensuite tout rechercher en quelques millisecondes, sans connexion.

La version 4.0.0 est la **première base publique** du projet : elle est livrée **vide**, sans aucune donnée, et se remplit avec TES exports.

## Ce que fait la v4

- **Aide intégrée hors ligne** : bouton « ? » disponible dès l'installation, avant toute base ou connexion. Barre de recherche intelligente (plus de 90 fiches en français : installation, premier lancement, Google Takeout, export de chaque IA, stockage, confidentialité, dépannage…), tolérante aux fautes de frappe et à la dictée vocale du clavier. Aucun serveur, aucune API.
- **Guide d'export pas à pas** pour chaque IA, avec ce qu'il faut faire quand un service ne propose pas d'export (copier-coller).
- **Importateur local** : fichiers `.zip`, `.json`, `.html`, `.csv`, `.txt`/`.md`, ou texte collé. Formats reconnus : Google Takeout « Mon activité » Gemini (JSON et HTML), ChatGPT, Claude, Grok, DeepSeek, Perplexity, Mistral, Copilot (CSV), plus un lecteur générique pour les JSON inconnus.
- **Base chiffrée** : SQLite + recherche plein texte FTS5, compressée puis chiffrée en AES-256-GCM (clé dérivée de ta phrase secrète, PBKDF2-SHA256, 600 000 itérations ; sel et nonce aléatoires neufs à chaque enregistrement ; en-tête versionné `ELEAIM2` authentifié, prêt pour une migration future du KDF ; les bases `ELEAIM1` existantes restent lisibles). La phrase n'est jamais enregistrée ni journalisée.
- **Ajout sans doublon** : tu peux réimporter un export plus récent, seuls les nouveaux messages sont ajoutés.
- **Sauvegarde** : « Exporter ma base chiffrée » (Réglages) produit un fichier chiffré que tu ranges où tu veux (carte SD, clé USB, ton propre cloud).
- **Zéro connexion sortante par défaut, vérifiable** : le cœur de l'appli (import, index, recherche, aide) ne contient aucun code réseau. Les seules connexions possibles sont listées et justifiées une par une dans `tests/v4/test-securite.mjs` (le test échoue si une nouvelle apparaît) et bornées par la CSP de `web/index.html` : l'appli elle-même, `127.0.0.1` (serveur local PC) et, **seulement si tu colles un lien Google Drive**, le téléchargement de TON fichier chiffré. Sur Android, la permission INTERNET sert uniquement à ce téléchargement à la demande.
- **Module « conférence multi-IA » (expérimental)**, facultatif, séparé et **désactivé par défaut** (Réglages). Il n'envoie jamais rien sans un clic de validation de ta part. Voir ci-dessous.

## Ce que la v4 ne fait PAS (volontairement)

- Pas de compte, pas d'inscription, pas de serveur elephantAI.
- Pas de récupération automatique de tes conversations : pas d'automatisation de navigateur, pas de lecture de cookies, pas de contournement de captcha ou de protection. Si un service refuse (erreur 403/429…), on s'arrête : utilise son export officiel ou le copier-coller.
- Pas d'API payante, pas de télémétrie.
- Pas de saisie vocale propre à l'appli (hors périmètre de la v4 ; la dictée du clavier de ton téléphone fonctionne dans la barre de recherche et dans l'Aide).

## Installation rapide

Tous les binaires officiels sont dans les **[Releases GitHub](https://github.com/teddyguelorget-hash/elephantai/releases)** ([v4.0.0](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.0)), avec un fichier `SHA256SUMS.txt`.

### Android
1. Télécharge `elephantAI-v4.0.0-release.apk` depuis la [Release v4.0.0](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.0) (build **release**, signé par l'auteur, non débogable).
2. Autorise l'installation depuis cette source, installe, ouvre « elephantAI v4 » (identifiant `org.elephantai.v4`).
3. Touche « ? » pour l'aide, puis « Créer ou compléter ma base ».

Si tu avais installé l'ancien APK « debug », désinstalle-le d'abord (exporte ta base avant : Réglages → « Exporter ma base chiffrée ») : Android refuse de remplacer une appli signée par une autre clé.

### Vérifier ce que tu as téléchargé
- Empreintes : `sha256sum -c SHA256SUMS.txt` (Linux/macOS) ou `Get-FileHash <fichier> -Algorithm SHA256` (Windows PowerShell).
- Signature de l'APK : `apksigner verify --print-certs elephantAI-v4.0.0-release.apk` doit afficher le certificat **CN=Teddy Guelorget** avec l'empreinte SHA-256 :
  ```
  A4:EB:DF:45:78:61:DF:3B:14:77:BF:51:81:82:11:58:49:F4:35:E3:F1:FD:4F:BC:91:FB:19:4E:6F:D3:97:4C
  ```
  Toute autre empreinte = APK non officiel : ne l'installe pas. Détails : `docs/ANDROID-CLE-DE-SIGNATURE.md`.

### Linux / macOS (navigateur)
Python 3.10+ requis, aucune dépendance à installer :
```
./lancer.sh
```
L'appli s'ouvre dans ton navigateur sur `http://127.0.0.1:<port>` (serveur local uniquement). Données dans `./donnees-locales/` (ou `$ELEPHANTAI_V4_PC`).

Ou, sans Python : l'exécutable Linux autonome `elephantai-v4`, le paquet `elephantai-v4_4.0.0_amd64.deb` ou l'archive `elephantai-v4.0.0-linux-web.tar.gz` de la Release.

### Windows
`elephantai-v4.exe` ou `elephantAI-v4.0.0-windows-portable.zip` depuis la Release (non signés Authenticode : Windows SmartScreen affiche un avertissement, vérifie l'empreinte SHA-256), ou `python windows\src\elephantai_pc.py` (Python 3.10+).

### Chromebook
Le `.deb` dans l'environnement Linux du Chromebook (conseillé), ou l'APK.

## Récupérer tes conversations

| Service | Où demander l'export | Fichier à importer |
|---|---|---|
| Gemini | Google Takeout → « Mon activité » → « Applications Gemini » | le `.zip` Takeout (ou `MonActivité.html` / `.json`) |
| ChatGPT | Paramètres → Gestion des données → Exporter | le `.zip` reçu par e-mail |
| Claude | Paramètres → Confidentialité → Exporter les données | le `.zip` reçu par e-mail |
| Grok | accounts.x.ai → données | le `.zip` (`prod-grok-backend.json`) |
| Mistral (Le Chat) | admin.mistral.ai → compte → export | le fichier reçu (format non documenté : lecteur générique) |
| Perplexity | Compte → Détails → Export my data | le `.zip` reçu par e-mail |
| Copilot | Tableau de bord de confidentialité Microsoft → Copilot → exporter l'historique | le `.csv` |
| DeepSeek | Site web → Paramètres → Données → Exporter | le `.zip` / `conversations.json` |
| Autre | copier-coller depuis la page de conversation | zone « Coller une conversation » |

Les procédures changent souvent : l'Aide et le guide intégrés indiquent la date de la dernière vérification (3 décembre 2026).

## Confidentialité et responsabilité

- Tout reste sur ton appareil. elephantAI ne transmet rien à personne.
- Tu es seul responsable des données que tu importes, de leur conservation et de ta phrase secrète : **phrase perdue = base illisible**, personne ne peut la récupérer.
- Respecte les conditions d'utilisation de chaque service et la vie privée des personnes citées dans tes conversations.
- Logiciel fourni « tel quel », sans garantie (voir LICENSE).
- elephantAI n'est ni affilié, ni parrainé, ni approuvé par Google, OpenAI, Anthropic, xAI, Mistral AI, Perplexity, Microsoft, DeepSeek ou tout autre service cité : leurs noms sont des marques de leurs titulaires, utilisés uniquement pour dire d'où viennent les exports que TU importes.
- Ce dépôt ne contient **aucune conversation réelle** ni aucune donnée personnelle : les exemples (`tests/data/`, `DEMO/`) sont fictifs.

### ⚠️ Module « conférence multi-IA » (expérimental, désactivé par défaut)

Ce module est **expérimental**. Il est proposé pour **interpeller les développeurs de modèles de langage** : un utilisateur devrait pouvoir, sous son seul contrôle, faire dialoguer les IA dont il est déjà client.

Il écrit une question que tu as validée dans les pages web d'IA où tu es déjà connecté et lit les réponses. **Les conditions d'utilisation de plusieurs services interdisent l'accès automatisé ou l'extraction programmatique de leurs réponses** (par exemple celles d'OpenAI/ChatGPT, d'Anthropic/Claude, de xAI/Grok et de Mistral/Le Chat). L'activer peut te valoir une restriction ou une suspension de TON compte chez eux. Il est fourni à titre expérimental, **sous ta seule responsabilité** ; l'import d'exports officiels et le copier-coller, eux, ne posent pas ce problème.

Fichiers concernés : `web/conference.js`, `extension/` (voir `docs/EXPERIMENTAL.md` et `extension/LISEZMOI.md`).

## Pour les développeurs

- Structure : `web/` (appli), `android/` (Capacitor), `windows/src/elephantai_pc.py` (serveur local PC), `core/` + `compiler.py` (outils Python), `extension/` (module conférence, expérimental), `docs/ARCHITECTURE.md`.
- Tests : `node tests/v4/test-import-aide.mjs` et `node tests/v4/test-securite.mjs` (sans navigateur ; chiffrement, journaux, inventaire réseau, CSP, permissions Android), `tests/lancer-tous-les-tests.sh` (navigateurs réels si le banc est installé : `outils/installer_banc_tests.sh`).
- Exemples d'exports **fictifs** pour chaque format : `tests/data/exports-exemples/`.
- Base de démo fictive : `DEMO/cortex-demo/` (phrase publique dans `PHRASE-DEMO.txt`).
- Scan de secrets : `python3 outils/scanner_secrets.py` (et `gitleaks detect --no-git --source .`).
- Ne versionne jamais de données personnelles : `.gitignore` exclut bases, index, exports et clés.

## Sécurité

Signale une faille **en privé** via [GitHub Security Advisories](https://github.com/teddyguelorget-hash/elephantai/security/advisories/new), pas dans une issue publique. Voir [`SECURITY.md`](SECURITY.md).

## Auteur

**Teddy Guelorget** (« TedX ») — compte GitHub [`teddyguelorget-hash`](https://github.com/teddyguelorget-hash). Voir `CITATION.cff` pour citer le projet. DOI de cette version : [10.5281/zenodo.24766176](https://doi.org/10.5281/zenodo.24766176) (concept DOI, toutes les versions : [10.5281/zenodo.24766175](https://doi.org/10.5281/zenodo.24766175)).

## Licence : double licence AGPL-3.0 + commerciale

- **Gratuit, AGPL-3.0-only** — voir [`LICENSE`](LICENSE). Tu peux utiliser, modifier et redistribuer elephantAI, y compris commercialement, à condition de publier ton code source complet sous AGPL si tu distribues ta version ou si tu l'offres comme service accessible par réseau.
- **Licence commerciale** — si tu veux intégrer elephantAI dans un produit fermé, voir [`COMMERCIAL.md`](COMMERCIAL.md).
- **Contribuer** — voir [`CONTRIBUTING.md`](CONTRIBUTING.md) et [`CLA.md`](CLA.md) (projet de texte, en cours de relecture juridique).
- **Attributions et marques** — voir [`NOTICE`](NOTICE), [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md) et [`licences/`](licences/) (texte Apache-2.0 des bibliothèques AndroidX intégrées à l'APK, joint aussi aux binaires). Le nom et le logo « elephantAI » ne sont pas couverts par la licence du code.

Les données que tu importes et ta base Cortex t'appartiennent : la licence ne concerne que le code du logiciel.

<!-- SPDX-License-Identifier: AGPL-3.0-only — Copyright (c) 2025-2026 Teddy Guelorget -->
# Architecture elephantAI (v4, à jour pour 4.0.3)

Ce document est le plan pour s'y retrouver vite. Les formats sont spécifiés à part, indépendamment du code : [`FORMAT-CORTEX.md`](FORMAT-CORTEX.md).
Voir aussi : [`MODELE-DE-MENACE.md`](MODELE-DE-MENACE.md), [`API-MCP.md`](API-MCP.md), [`CONSTRUIRE-ET-VERIFIER.md`](CONSTRUIRE-ET-VERIFIER.md), [`../GOVERNANCE.md`](../GOVERNANCE.md).

## 0. Ce qui porte le projet, et ce qui est accessoire
- **Le noyau** (la vraie valeur, engagement de stabilité) : les **formats** (pivot `.jsonl`, base SQLite + FTS5, conteneur chiffré `ELEAIM2`/`ELEAID2`), l'**import d'exports officiels** (`web/vierge.js`, `compiler.py`), la **recherche locale**, le **pont MCP en lecture seule**. Il tient dans `core/`, `compiler.py`, `web/vierge.js`, `web/delta.js` et la partie chiffrement/recherche de `web/app.js`.
- **Les transports et emballages** (remplaçables) : Android (Capacitor), serveur PC, lanceur Windows, extension de navigateur.
- **L'expérimental** (coupé par défaut, peut disparaître) : conférence multi-IA (`conference.js`, `sites.js`, `extension/`), « trompe », onglet Améliorations.

## 1. Flux de données
```
exports / historiques → fichiers « pivot » .jsonl (source/<ia>/*.jsonl, EN CLAIR, jamais partagés)
        │  compiler.py (déterministe, zéro IA)
        ▼
cortex.sqlite (FTS5)  →  gzip  →  AES-256-GCM (clé = Argon2id(phrase, sel ; 64 Mio, t=3, p=1) depuis 4.0.4 pour les bases écrites par l'appli ; PBKDF2-SHA256(phrase, sel, 600 000) pour le compilateur Python et les fichiers antérieurs)  →  cortex.sqlite.gz.enc + manifeste.json (sha256, compteurs)
        │
        ├─ web/ (sql.js + WebCrypto) : déchiffrement ET recherche DANS le navigateur/WebView ; la phrase ne quitte jamais la page
        ├─ mcp_pont.py : pont MCP en lecture seule (3 outils : search_cortex, get_thread, list_recent_topics)
        └─ outils/cortex_delta.py : correctif .eaid (seulement les nouveautés), appliqué à l'ouverture (web/delta.js)
```
- **Format de Cortex** (`core/eai2.py` = `web/app.js`) :
  - **v2, écrit depuis la 4.0.0** : `"ELEAIM2" | kdf (1 o, 1 = PBKDF2-HMAC-SHA256) | itérations (u32 big-endian, 600 000) | sel (16 o) | nonce (12 o) | AES-256-GCM(gzip(sqlite))`, avec les 40 octets d'en-tête en **données authentifiées (AAD)** : modifier l'en-tête rend le fichier illisible. Itérations acceptées : 600 000 à 10 000 000 (un en-tête affaibli est refusé).
  - **v1, toujours lu** (anciens fichiers) : `"ELEAIM1" | sel (16 o) | nonce (12 o) | AES-256-GCM(gzip(sqlite))`, KDF implicite PBKDF2-SHA256 600 000.
  - Correctif de Cortex : même schéma avec `ELEAID2` (écrit) / `ELEAID1` (lu). Sel et nonce sont tirés au hasard **à chaque** chiffrement (`secrets.token_bytes` / `crypto.getRandomValues`).
  - **4.0.4 : kdf 2 = Argon2id** (`kdf` = 2, puis t (1 o) | p (1 o) | mémoire en Mio (u16) à la place des itérations ; bornes t 2–10, p 1–4, 19–1024 Mio) ; lecture des anciens formats conservée. Phrase normalisée (trim, NFC, apostrophes droites) de façon identique en Python et en JS.
- **Réseau** : inventaire exact et justifié des appels réseau dans `tests/v4/test-securite.mjs` ; CSP `connect-src 'self' data: blob: http://127.0.0.1:* http://localhost:* https://drive.usercontent.google.com https://*.googleusercontent.com` (téléchargement Drive à la demande uniquement).
- **Schéma SQLite** (`compiler.py`) : `info`, `ia`, `conversations`, `messages` (`raw_text` jamais modifié, `sha256`, `version`), `msg_fts` (FTS5, `unicode61 remove_diacritics`, compatible sql.js 3.33 : pas de STRICT ni JSON1), `asr` (corrections de dictée), `medias`, `termes`, `titres`.
- **Format pivot** (une conversation = un `.jsonl`) : 1ʳᵉ ligne `{"type":"entete","conv_id","source_ai","titre","date_debut","date_fin","statut_horodatage",…}`, puis des lignes `{"type":"message","ordre","role":"user|assistant","auteur","ts_paris","raw_text","sha256"}` ; une ligne `{"type":"correction","corrige_ordre",…}` ajoute une version sans effacer l'ancienne. Exemples : `tests/data/*.jsonl`. Identifiants d'IA : `eai2.IA_LABELS` (en ajouter un = une entrée).

## 2. Couches du code
| Couche | Où | Rôle |
|---|---|---|
| Appli web | `web/` | Un module = un fichier. `config.js` (réglages/interrupteurs/ordre), `app.js` (écrans communs), `import-cortex.js` + `delta.js` (import/correctif), `vierge.js` (construire une base depuis des exports), `conference.js` (chat multi-IA + validation), `trompe.js` (analyse, zéro IA), `comptes.js` (« Mes comptes »), `sites.js` (registre des sélecteurs des IA), `pont.js` (appli↔extension), `journal.js` (journal append-only), `uia-adapter.js` (IA locale), `clavier.js` (bug clavier Android), `ameliorations.js` (propositions d'amélioration locales) |
| Extension | `extension/src/` + `construire.mjs` | `bg-core.js` (jetons de validation, onglets, routage), `engine.js` (content script : session → saisie → envoi → lecture → fin de génération), `app-bridge.js`, popup/options (`sites.js` vient de `web/` à la construction). `node extension/construire.mjs` génère `paquet-firefox-mv2/` (MV2, Firefox/Firefox Android) et `paquet-chromium-mv3/` (MV3), chacun avec une copie `app/` de `web/` |
| Serveur local | `windows/src/elephantai_pc.py` | HTTP standard-Python sur 127.0.0.1 : sert `web/`, importe la Cortex (jusqu'à 700 Mo sur `/api/importer`), journal, relais par fichiers, anti-rebinding (Host ; Origin = l'appli elle-même, même port, depuis 4.0.3). Routes v3 du collecteur retirées en 4.0.3 |
| Android | `android/source` (Capacitor) | WebView + plugin natif `SelecteurDocument` (sélecteur de documents) ; `MainActivity` gère le clavier (IME insets) |
| Noyau Cortex | `core/eai2.py`, `compiler.py`, `mcp_pont.py`, `outils/cortex_delta.py` | chiffrement, pivot, compilation, pont MCP, correctifs |
| Outils | `outils/` | `appliquer_version.py`, `patch_source.py`, `construire_source_complet.py`, `fabriquer_cortex_demo.py`, `scanner_secrets.py`, `installer_banc_tests.sh`, `importer_journal_conference.py` |
| Tests | `tests/` | `v3/*.mjs` (puppeteer-core, Chrome 158, Firefox 161), `fakes/serveur-fakes.mjs` (fausses IA), `data/` (conversations fictives) |

## 3. Modèle de sécurité (à préserver)
- **Aucune phrase/Cortex/clé** dans le code ou sur le réseau ; déchiffrement local ; phrase jamais écrite sur disque (les outils la lisent dans `ELEPHANTAI_PHRASE`).
- **Rien ne part vers une IA sans validation humaine** : carte avec le texte exact → clic ; l'extension exige un **jeton à usage unique** (5 min) lié au hash du texte et du destinataire ; mode automatique facultatif, plafonné, off par défaut.
- Le serveur local n'écoute que sur 127.0.0.1, refuse les Host non locaux et toute Origin autre que l'appli elle-même (même port) ; traversée de chemin refusée (testé).
- **Import (4.0.3)** : aucun réseau ; zip borné (20 000 entrées, 256 Mo par entrée, 1 Go au total, décompression arrêtée au-delà) ; une conversation vue deux fois dans un lot est fusionnée ; doublons reconnus par comparaison exacte ; chaque fichier sans résultat reçoit une cause (Cortex, PDF, image, JSON tronqué…).
- **CSP (4.0.3)** : balise `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'` (plus de `unsafe-eval` ; `unsafe-inline` reste nécessaire au pont Capacitor injecté dans la page Android). Sur PC, le serveur ajoute un en-tête `script-src 'self' 'wasm-unsafe-eval'` : le navigateur applique les deux, donc aucun script en ligne.
- **Bases (4.0.3)** : « Créer ou compléter ma base » complète la base active, y compris une Cortex restaurée ; le résultat devient « ma base » (slot `vierge`), la Cortex importée reste intacte. Chaque ajout ou remplacement garde la version d'avant (`vierge-precedent`, Réglages › « Revenir à la base précédente »).
- **Recherches (4.0.3)** : historique en mémoire par défaut ; persistant (en clair) seulement si l'utilisateur le coche ; le journal ne garde que le nombre de résultats.
- **Démo intégrée (4.0.3)** : `web/DEMO/` (conversations inventées, phrase publique), ouverte en mémoire seulement ; rien n'est enregistré.
- « Améliorations » : observations locales (type, fichier/ligne, durée…), **jamais** de contenu de conversation, de phrase ni d'URL ; aucun envoi réseau.
- Pas de mot de passe de compte stocké : l'utilisateur est connecté dans son propre navigateur.

## 4. Édition unique, vierge et isolée
La v4 n'a qu'une édition publique, **vierge** : aucune base fournie, aucun dossier cherché automatiquement, aucune liste de corrections personnelle.
Elle est **isolée de toute ancienne version** : identifiant Android `org.elephantai.v4`, stockage navigateur/WebView à elle (IndexedDB `elephantai-v4`, `elephantai-v4-journal`, clés `eai4-*`), dossier PC à elle (`~/.local/share/elephantai-v4`, `%LOCALAPPDATA%\elephantAI-v4`, ou `$ELEPHANTAI_V4_PC` ; `./donnees-locales` avec `lancer.sh`). Aucun code de migration : rien n'est lu, restauré ni importé d'une ancienne version. Un dossier de mise à jour n'est utilisé que si l'utilisateur l'indique (`config.json → dossier_maj` ou `$ELEPHANTAI_DOSSIER_MAJ`). Le test `tests/v4/test-import-aide.mjs` vérifie l'absence de tout ancien nom de stockage, dossier ou identifiant.

## 5. Ajouter une IA / un module
- **Une IA** : entrée dans `web/sites.js` (id, label, url, hosts, sélecteurs : zone de saisie, bouton d'envoi, zone de réponse, indicateur « occupé », connexion, limite) + `eai2.IA_LABELS` si elle doit apparaître dans la Cortex. `web/sites.js` est l'unique source : `extension/construire.mjs` le copie dans les paquets d'extension (il n'y a pas de copie dans `extension/src/`) ; lance ensuite `./construire.sh rapide`.
- **Un module web** : nouveau fichier `web/mon-module.js`, ajoute son nom dans `web/index.html` **et** `config.js → modules` (même ordre), un interrupteur dans `fonctions`, un test dans `tests/v3/`.
- **Un transport d'envoi** (comme l'adaptateur d'IA locale) : voir `uia/CONTRAT-ADAPTATEUR-UIA.md` + `uia_exemple_serveur.py`.

## 6. Tests
`tests/lancer-tous-les-tests.sh` (ou `./construire.sh tests`) lance : sans navigateur `tests/v4/test-import-aide.mjs`, `test-securite.mjs`, `test-v403.mjs` (CI GitHub prête : `outils/ci/github-actions-tests.yml`, pas encore active), puis dans de vrais navigateurs `test-unitaires`, `test-serveur`, `test-v301`, `test-v4-ui`, `test-v403-ui`, `test-chromium-mv3`, `test-firefox-mv2`. Les rapports JSON vont dans `/tmp/eai4-rapports/`, les captures dans `/tmp/eai4-captures/` (`EAI_CAPTURES=`). Tout est fait sur de fausses IA et des Cortex fictives. `test-livraison` (contrôle des paquets finaux de l'auteur d'origine) n'est pas inclus : il dépend des paquets construits.

## 7. Ce qui n'est pas dans cette base (volontairement)
Cortex, phrases, clés, paquets binaires (APK, zip Windows, tar Linux, zips d'extension : à reconstruire), scripts d'ingestion et de collecte personnels de l'auteur d'origine (`ingest.py`, `collecteur.py`), tests de recette sur données réelles, sauvegardes, travail en cours d'autres chantiers (canal de pilotage à distance).

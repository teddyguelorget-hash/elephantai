<!-- SPDX-License-Identifier: AGPL-3.0-only — Copyright (c) 2025-2026 Teddy Guelorget -->
# Spécification des formats elephantAI (4.0.3)

Ce document décrit les formats **indépendamment de l'application**, pour qu'un autre logiciel puisse lire et écrire une Cortex sans lire le code d'elephantAI.
Il couvre trois couches : le **pivot** `.jsonl` (texte clair, durable), la **base** SQLite + FTS5, et le **conteneur chiffré** (Cortex `ELEAIM*`, correctif `ELEAID*`).
Les implémentations de référence sont `core/eai2.py` (Python) et `web/app.js` (JavaScript). Elles sont testées l'une contre l'autre (`tests/v4/test-securite.mjs`) et contre des **vecteurs publics** (`tests/data/vecteurs-format/vecteurs.json`).

## 1. Conteneur chiffré

Tous les entiers sont **big-endian**. Les « octets » sont des octets bruts.

| Décalage | Taille | Champ | Valeur |
|---:|---:|---|---|
| 0 | 7 | magique | `ELEAIM2` (Cortex) ou `ELEAID2` (correctif) — ASCII |
| 7 | 1 | kdf | `1` = PBKDF2-HMAC-SHA256 (seule valeur définie) |
| 8 | 4 | itérations | entier non signé ; **600 000 à 10 000 000** (hors bornes : refus **avant** tout calcul) |
| 12 | 16 | sel | aléatoire, **neuf à chaque chiffrement** |
| 28 | 12 | nonce | aléatoire, **neuf à chaque chiffrement** |
| 40 | n | chiffré | AES-256-GCM, étiquette de 16 octets à la fin, **AAD = les 40 premiers octets** |

- **Clé** : `PBKDF2-HMAC-SHA256(phrase_normalisée_utf8, sel, itérations, 32 octets)`.
- **Normalisation de la phrase** : supprimer les espaces de début et de fin, Unicode **NFC**, puis remplacer `’` (U+2019), `‘` (U+2018) et `ʼ` (U+02BC) par `'`.
- **Clair** : pour une Cortex, `gzip(fichier SQLite)` ; pour un correctif, `gzip(lignes JSONL)`. Un lecteur décompresse si les deux premiers octets valent `1f 8b`.
- **Format v1 (lecture seule)** : `ELEAIM1 | sel 16 | nonce 12 | AES-256-GCM(clair)`, **sans AAD**, PBKDF2-SHA256 600 000 implicite. Ne plus l'écrire.
- **Évolution** : un nouvel algorithme de dérivation (ex. Argon2id) recevra une **nouvelle valeur de `kdf`** ; les lecteurs doivent refuser une valeur inconnue avec un message « mets à jour elephantAI », jamais deviner. Un nouveau numéro après `ELEAIM` signale un format plus récent : même règle.
- **Erreurs** : phrase fausse et fichier modifié sont **indiscernables** (échec de l'étiquette GCM) : le message est « phrase incorrecte ou fichier abîmé ».

### Vecteurs de test

`tests/data/vecteurs-format/vecteurs.json` (régénérable, déterministe : `python3 outils/vecteurs_format.py`) contient, avec une phrase **publique** et un sel/nonce **fixes** (uniquement pour ces tests) :
la clé dérivée attendue, une Cortex v2, un correctif v2, une Cortex v1, et un fichier **à refuser** (itérations < 600 000).
Une implémentation tierce est conforme si elle retrouve le clair des trois premiers et refuse le quatrième. `python3 outils/vecteurs_format.py --verifier` et `node tests/v4/test-v403.mjs` le vérifient pour Python et JavaScript.

## 2. Base SQLite (contenu d'une Cortex)

Compatible **SQLite 3.33 de sql.js** : pas de `STRICT`, pas de JSON1. Schéma de référence : `SCHEMA` dans `web/vierge.js` (identique à `compiler.py`).

- `info(cle, valeur)` : au minimum `version_schema` (commence par `2`), `fabrique_le` (ISO 8601), `nb_messages`, `nb_conversations`, `application`.
- `conversations(id, conv_id, ia, titre, url, date_debut, date_fin, statut_horodatage, collecteur, origine, nb_messages, fichier_source)` — **unicité (`ia`, `conv_id`)**.
- `messages(id, conv, ordre, role, auteur, ts_paris, jour, raw_text, sha256, statut, version, remplace, media_type, extra)` — `role` ∈ {`user`, `assistant`} ; `ts_paris` = date locale Europe/Paris `AAAA-MM-JJTHH:MM:SS` ; `raw_text` **n'est jamais modifié** (une correction ajoute une ligne avec `version` + 1 et `remplace`).
- `msg_fts` : FTS5 sans contenu, `tokenize='unicode61 remove_diacritics 2'`, colonne `norm` = texte en minuscules sans accents ; `rowid` = `messages.id`.
- `ia`, `titres`, `termes` (vocabulaire pour les suggestions, reconstruit à chaque import), `asr` (corrections de dictée), `medias` : tables dérivées, recalculables.

### Identité d'un message (règle de non-doublon)

- **Import direct** (`web/vierge.js`, depuis 4.0.3) : dans une même conversation (`ia`, `conv_id`), la clé d'un message est **(`role`, `ts_paris`, `raw_text`)** (comparaison exacte, sans empreinte courte), et le dédoublonnage se fait **par compte** : si la base contient déjà *k* occurrences d'une clé et que l'import en apporte *n*, seules *n − k* sont ajoutées. Un message légitimement répété (« continue », « merci » sans date) est donc gardé autant de fois qu'il apparaît, et un ré-import reste sans effet. La colonne `sha256` reçoit `SHA-256(role + "|" + ts_paris + "|" + raw_text)` en hexadécimal.
- **Arbres ChatGPT / DeepSeek** : le fil principal est le fil affiché (chemin racine → `current_node`). Pour ChatGPT, les messages des autres branches (réponses régénérées, questions modifiées) sont gardés dans une conversation liée, `conv_id` + `#branches`, titrée « ↳ branches alternatives — … » ; rien n'est perdu. Pour DeepSeek, seul le fil affiché est importé.
- **Fusion à l'affichage** : seuls des messages **datés** de même rôle, date et texte sont fusionnés dans les résultats ; un message sans date n'est jamais caché.
- **Pivot compilé** (`compiler.py`) : la colonne `sha256` reçoit `SHA-256(raw_text)` (fusion des doublons à l'affichage).
- Bases antérieures à 4.0.3 : la colonne peut contenir `fnv:xxxxxxxx` (ancienne empreinte 32 bits). Les lecteurs ne doivent pas s'en servir pour décider d'un doublon : la règle exacte ci-dessus s'applique à toutes les bases.

## 3. Pivot `.jsonl` (texte clair, une conversation par fichier)

1ʳᵉ ligne : `{"type":"entete","conv_id","source_ai","titre","url","date_debut","date_fin","statut_horodatage",…}`, puis une ligne par message :
`{"type":"message","ordre","role","auteur","ts_paris","raw_text","sha256"}`. Les corrections sont des lignes **ajoutées** (jamais de réécriture). Champs inconnus : conservés dans `extra`.
C'est le format le plus durable : du texte UTF-8 lisible sans elephantAI.

## 4. Compatibilité et migrations

- Lecture garantie : `ELEAIM1`, `ELEAIM2`, `ELEAID1`, `ELEAID2` ; `version_schema` 2.x.
- Pas de migration automatique depuis les éditions privées antérieures à la v4 (choix d'isolation, voir `docs/ARCHITECTURE.md` §4).
- Toute évolution du schéma devra : incrémenter `version_schema`, rester lisible par sql.js, et ajouter un test sur une base de l'ancienne version.

<!-- SPDX-License-Identifier: AGPL-3.0-only — Copyright (c) 2025-2026 Teddy Guelorget -->
# elephantAI 4.0.4 — notes de version (candidat, 3 décembre 2026)

Version de **finition** après les relectures de la 4.0.3. Installation par-dessus la 4.0.3 (Android versionCode 43, même clé de signature). Tes bases existantes s'ouvrent telles quelles.

## Pour toi, utilisateur
- **Chiffrement renforcé (Argon2id)** : quand l'appli enregistre ta base, la clé est maintenant dérivée de ta phrase par Argon2id (64 Mio de mémoire, 3 passes) : bien plus coûteux à attaquer avec des cartes graphiques que l'ancien PBKDF2. Tes anciennes bases s'ouvrent toujours ; elles passent en Argon2id au prochain enregistrement.
  - ⚠ Une base enregistrée par la 4.0.4 ne s'ouvre plus dans une 4.0.3 (message « mets elephantAI à jour ») : mets à jour tous tes appareils.
- **Mémoire mieux protégée** (revue de ChatGPT) : plafond Argon2id ramené à 256 Mio (un fichier truqué ne peut plus saturer ton téléphone ; tes bases, écrites avec 64 Mio, s'ouvrent toujours) ; ta phrase, la clé brute, la base déchiffrée et la mémoire du calcul Argon2id sont effacées (remises à zéro) dès qu'elles ont servi, et au verrouillage.
- **Verrouillage automatique** : la base se referme toute seule après 15 min sans activité (Réglages : 5, 15, 30 min, 1 h ou jamais). Il suffit de retaper ta phrase.
- **Accueil encore plus calme** : la ligne technique « aucun lien de manifeste réglé » a disparu de l'accueil (elle reste dans Réglages) ; « Pas encore de base sur cet appareil » ; explication de la sauvegarde plus courte.
- **DeepSeek** : comme pour ChatGPT, les réponses régénérées ne sont plus perdues : elles sont rangées à part, dans « ↳ branches alternatives ».
- **Le module expérimental de conférence multi-IA n'est plus dans l'APK ni dans les versions PC officielles.** L'appli ne contient donc plus aucun code qui ouvre ou pilote un site d'IA.
- **Récupérer tes historiques** : le README et [`EXTRAIRE-SES-HISTORIQUES.md`](EXTRAIRE-SES-HISTORIQUES.md) expliquent, source par source, comment extraire tes conversations (Takeout : une archive par compte Google ; plusieurs comptes dans une même base fusionnent le même jour Gemini ; s'il n'y a pas d'export, un navigateur extérieur, éventuellement avec un assistant). Ce n'est pas une nouvelle fonction de l'importeur, seulement la doc de ce qu'il fait déjà.

## Si ta base date de la 4.0.0, 4.0.1 ou 4.0.2
- Elle s'ouvre et se complète sans doublon (règle exacte rôle + date + texte, testée sur une base à anciennes empreintes « fnv: »).
- Mais les messages **légitimement répétés** que ces versions avaient fusionnés (« continue », « merci » collés sans date) et les **réponses ChatGPT régénérées** qu'elles avaient mélangées au fil ne reviennent pas tout seuls. Pour les retrouver : crée une **nouvelle** base à partir de tes exports d'origine (c'est pour ça qu'on te conseille de les garder hors ligne), vérifie-la, puis garde-la. L'ancienne reste récupérable une fois (Réglages › « Revenir à la base précédente »).

## Pour les développeurs et relecteurs
- Format : `kdf` = 2 (Argon2id, RFC 9106) dans l'en-tête `ELEAIM2` ; paramètres t | p | mémoire (Mio) à la place des itérations, authentifiés (AAD) et bornés **avant** calcul (t 2–10, p 1–4, 19–256 Mio). Spécification : `docs/FORMAT-CORTEX.md` ; vecteurs publics Argon2id + vecteur de référence d'Argon2 dans `tests/data/vecteurs-format/vecteurs.json`.
- Bibliothèque : hash-wasm 4.13.0 (MIT), fichier `dist/argon2.umd.min.js` copié tel quel dans `web/argon2-wasm.js` (WebAssembly embarqué, aucun réseau ; la CSP autorise déjà `wasm-unsafe-eval` pour sql.js). Python : `cryptography` ≥ 44 (épinglé 46.0.3) ; `core/eai2.py` écrit PBKDF2 par défaut (compilateur lisible par toute 4.0.x), Argon2id sur demande.
- Édition sans conférence : `outils/edition_sans_conference.py` (sur une copie de `web/`), appliqué par `windows/build.sh` et `android/construire-apk.sh` ; `EAI_AVEC_CONFERENCE=1` pour construire avec. Serveur PC : `/api/journal` et `/api/relais/*` → 404 sans le module.
- Liens externes ouverts avec `noopener,noreferrer`.
- `outils/cortex_delta.py` : base déchiffrée lue par `sqlite3.deserialize` (aucun fichier temporaire) ; refus s'il n'y a ni `deserialize` ni `/dev/shm`.
- Tests : `tests/v4/test-v404.mjs`, `tests/v3/test-v404-ui.mjs` ; la suite complète tourne avec `tests/lancer-tous-les-tests.sh`.

## Pas encore fait (et pourquoi)
- **APK reproductible par un tiers** : pas encore prouvé. Mesuré chez nous : deux constructions dans deux dossiers différents donnent le **même APK non signé, octet pour octet**, et l'APK signé a le **même contenu** (hors fichiers de signature). Nouveau : `EAI_APK_NON_SIGNE=1 android/construire-apk.sh …` + `outils/comparer_apk.py` pour que n'importe qui compare l'APK publié à son propre build. Reste à le refaire sur une autre machine (`docs/CONSTRUIRE-ET-VERIFIER.md`). L'archive web, elle, est reproductible et vérifiable.
- **Signature Authenticode** (Windows) : demande un certificat de signature de code acheté auprès d'une autorité (organisation ou individu vérifié) ; un certificat auto-signé n'apporterait rien face à SmartScreen. Les binaires Windows restent vérifiables par SHA-256 et par la signature GPG des sommes.
- **`unsafe-inline` sur Android** : le pont Capacitor injecte son script en ligne dans la page ; PC et web n'en ont plus besoin.
- **Corpus de fidélité sur de vrais exports** : l'outil d'anonymisation existe (`outils/anonymiser_export.py`) ; il faut des exports réels fournis par des utilisateurs volontaires.
- **OCR / PDF**, **audit cryptographique externe**, **interface en anglais** : étapes suivantes.

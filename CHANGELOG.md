# Journal des versions — elephantAI

## 4.0.4 — candidat (3 décembre 2026) — finitions après les relectures de la 4.0.3
- **Chiffrement : Argon2id** (`kdf` 2 de l'en-tête `ELEAIM2`, RFC 9106 : 64 Mio, 3 passes, 1 voie) pour toute base écrite par l'appli ; bornes vérifiées **avant** tout calcul (2–10 passes, 1–4 voies, 19–256 Mio) ; paramètres authentifiés (AAD). Les fichiers PBKDF2 (4.0.0 → 4.0.3) et `ELEAIM1` restent lisibles. Bibliothèque : hash-wasm 4.13.0 (MIT, WebAssembly embarqué, `web/argon2-wasm.js`), vérifiée contre le vecteur de référence d'Argon2 ; Python (`core/eai2.py`) lit et écrit Argon2id avec `cryptography` ≥ 44 (épinglé à 46.0.3). Nouveaux vecteurs publics Argon2id dans `tests/data/vecteurs-format/`.
- **Plafond mémoire Argon2id à 256 Mio** (revue ChatGPT) : un fichier dont l'en-tête réclame plus est refusé avant tout calcul (avant : 1 024 Mio) ; l'appli écrit toujours 64 Mio, donc toutes les bases existantes restent lisibles. **Effacement des données sensibles** : phrase en octets, clé brute, copie en clair de la base et export sont mis à zéro (`Uint8Array.fill(0)`) dès qu'ils ont servi ; la mémoire WebAssembly d'Argon2id est mise à zéro dès le calcul fini et de nouveau au verrouillage. Tests ajoutés.
- **Verrouillage automatique** : la base se referme après 15 min sans activité (Réglages : 5, 15, 30 min, 1 h ou jamais).
- **Module conférence hors des binaires officiels** : `outils/edition_sans_conference.py`, appliqué par défaut par `windows/build.sh` et `android/construire-apk.sh` (`EAI_AVEC_CONFERENCE=1` pour le garder) ; le serveur PC ferme alors `/api/journal` et `/api/relais/*` (404) ; Réglages indique que le module est absent.
- **Import DeepSeek** : les branches alternatives (réponses régénérées, questions modifiées) sont gardées à part dans « ↳ branches alternatives », comme pour ChatGPT (avant : seul le fil affiché).
- **Mode Zen** : la ligne « Mise à jour automatique : aucun lien de manifeste réglé » n'apparaît plus sur l'accueil (elle reste dans Réglages) ; état « Pas encore de base sur cet appareil » ; explication de la sauvegarde Cortex raccourcie.
- **`outils/cortex_delta.py`** : la base déchiffrée est lue en mémoire (`sqlite3.deserialize`) ; plus jamais de repli sur le dossier temporaire du disque.
- **Liens externes** : `noopener,noreferrer`.
- **Aide** : fiches mises à jour (Argon2id, verrouillage automatique, conférence absente des binaires, branches DeepSeek).
- **Docs** : FORMAT-CORTEX (kdf 2), ARCHITECTURE, MODELE-DE-MENACE, SECURITY, EXPERIMENTAL, README (FR/EN), THIRD-PARTY-NOTICES, `docs/NOTES-DE-VERSION-v4.0.4.md` ; **récupérer ses historiques** : `docs/EXTRAIRE-SES-HISTORIQUES.md` et `docs/GETTING-YOUR-HISTORY.md` (Takeout multi-comptes, ce que l'importeur lit vraiment, navigateur externe).
- Tests : `tests/v4/test-v404.mjs` (sans navigateur) et `tests/v3/test-v404-ui.mjs` (navigateur).
- Version 4.0.4, Android versionCode 43.
- **Vérifier un APK publié** : `EAI_APK_NON_SIGNE=1 android/construire-apk.sh` (release non signé) + `outils/comparer_apk.py` (même contenu, hors signature) ; mesuré : deux constructions → APK non signé identique octet pour octet, sur une machine.
- **Pas encore fait** (raisons dans les notes de version) : APK reproductible vérifié sur une autre machine, signature Authenticode des binaires Windows, `unsafe-inline` sur Android (imposé par Capacitor), corpus de fidélité sur de vrais exports, OCR/PDF, audit cryptographique externe.

## 4.0.3 — 3 décembre 2026 — réponses aux relectures externes
- **Premier lancement** : sans base, la barre de recherche, les filtres et les onglets vides sont cachés ; bouton « Essayer avec la base de démo » (conversations inventées, phrase publique, ouverte en mémoire seulement, export refusé).
- **Création de base** : avertissement « phrase perdue = base illisible » sous le champ, estimation de robustesse de la phrase, conseil d'exporter une sauvegarde chiffrée juste après la création.
- **Import** (`web/vierge.js`) : une conversation présente deux fois dans un même lot est **fusionnée** (avant : la 2ᵉ occurrence était ignorée) ; doublons reconnus par **comparaison exacte** (rôle, date, texte) au lieu d'une empreinte FNV 32 bits ; colonne `sha256` = vrai SHA-256 ; **bornes zip** (20 000 entrées, 256 Mo par entrée, 1 Go au total) ; chaque fichier sans résultat reçoit une **cause** (fichier Cortex déposé au mauvais endroit, PDF, image, JSON tronqué, HTML non reconnu…) ; messages au rôle inconnu signalés.
- **Revue externe (Claude), défauts reproduits puis corrigés, chacun avec un test** : messages légitimement répétés gardés (dédoublonnage par compte : 8 collés dont 4 répétés donnaient 4 en base) ; arbres ChatGPT/DeepSeek : le fil principal est le fil affiché (les branches régénérées étaient aplaties dedans) ; pour ChatGPT, les branches alternatives sont gardées à part, dans « ↳ branches alternatives » ; message sans date gardé à sa place ; entités HTML décodées dans Takeout JSON ; `chat.html`/`user.json` d'un zip ChatGPT ignorés (conversation parasite) ; surlignage calculé avant l'échappement ; liens importés limités à http(s) ; **une sauvegarde Cortex restaurée peut être complétée** par « Créer ou compléter ma base » (avant : base neuve) ; « Créer plutôt une nouvelle base » demande confirmation et la base remplacée est gardée ; « Revenir à la base précédente » marche aussi pour ta base ; **recherches plus jamais en clair par défaut** (historique en mémoire, persistant seulement si coché ; journal sans texte de recherche ; anciennes traces nettoyées) ; fusion à l'affichage limitée aux messages datés.
- **Sécurité** : CSP sans `unsafe-eval` ; sur PC, CSP stricte par en-tête (sans `unsafe-inline`) (`wasm-unsafe-eval` suffit) ; serveur PC : Origin acceptée seulement si c'est l'appli elle-même (même port) ; routes v3 inutilisées retirées (`/api/reglages`, `/api/demande-collecte`).
- **Android** : conversion base64 par morceaux (moins de pic mémoire à l'enregistrement) ; `allowBackup=false` ; copies temporaires des exports effacées après chaque import ; section Play Protect (Aide, README).
- **Accueil et prise en main** : Mode Zen au premier lancement ; visite guidée où l'éléphant parle (passable, à revoir depuis l'Aide, liens vers les pages officielles d'export) ; barre de progression et halo pendant le travail (respecte « moins d'animations ») ; pastilles de couleur par IA ; sauvegarde en deux étages expliquée (accueil, Aide, README) ; filtre Statut et vue Médias cachés s'ils sont vides ; `navigator.storage.persist()` après création.
- **Import ChatGPT** : branches alternatives gardées dans une conversation liée « ↳ branches alternatives » (rien perdu).
- **Projet** : `GOVERNANCE.md` (ouverture par paliers, personne de confiance désignée) ; `docs/TUTO-ASSISTANT-IA.md` ; `outils/anonymiser_export.py` + test de fidélité ; NOTICE : cession écrite du logo en cours.
- **Formats spécifiés** indépendamment du code (`docs/FORMAT-CORTEX.md`) avec **vecteurs de test publics** vérifiés en Python et en JavaScript.
- **CI GitHub prête** (`outils/ci/github-actions-tests.yml`, à copier dans `.github/workflows/` avec un jeton ayant le droit « workflow » : pas encore active), `requirements.txt` épinglé, **archive web reproductible** (`outils/construire_web_reproductible.py`), `.zenodo.json` (licence `agpl-3.0-only`).
- **Docs** : modèle de menace, contrat du pont MCP, construire et vérifier, gouvernance, README anglais, ARCHITECTURE à jour ; textes de l'extension passés en v4.
- Tests : `test-v403.mjs` (sans navigateur) et `test-v403-ui.mjs` (navigateur), compléments serveur et sécurité.
- Rappel : la 4.0.2 **est publiée** (Release GitHub + Zenodo, DOI 10.5281/zenodo.24767700).

## 4.0.2 — 3 décembre 2026 — accueil plus clair pour un nouvel utilisateur
- **Écran d'accueil** : quand l'appareil n'a encore aucune base, le bloc « Ouvrir Cortex » (« Mettre à jour / importer Cortex »,
  « Choisir depuis Drive / Fichiers », « Autre méthode ») est **replié** derrière un bouton « J'ai déjà une sauvegarde Cortex »
  (accessible : `aria-expanded`, `aria-controls`). Un nouvel utilisateur n'a pas de fichier Cortex : il commence par « Créer ou compléter ma base ».
  Dès qu'une base existe, l'accueil reste comme avant (phrase de passe + import).
- **Explication d'une Cortex**, sous ce bouton, dans l'Aide (fiche « C'est quoi Cortex ? » et mode d'emploi), dans le guide d'import et dans le README :
  la Cortex est la sauvegarde chiffrée de ta base (`cortex.sqlite.gz.enc`), fabriquée par « Exporter ma base chiffrée » (Réglages).
- Les fiches d'aide qui parlaient de « Mettre à jour / importer Cortex » indiquent le nouveau chemin (« J'ai déjà une sauvegarde Cortex »).
- Numéro de version aligné partout : 4.0.2 (Android versionCode 41, serveur PC, extension, `config.js`, `index.html`).
  La 4.0.1 n'avait changé que le fichier `VERSION` : ses binaires étaient ceux de la 4.0.0.
- Tests : repli de l'accueil (sans base / avec base, clavier et lecteur d'écran via `aria-expanded`), recherche d'aide « Cortex ».
- Binaires reconstruits depuis ce code (APK release signée avec la même clé, Linux, .deb, Windows).

## 4.0.1 — 3 décembre 2026 — archivage Zenodo
Aucun changement fonctionnel. Cette version sert à l'archivage sur Zenodo (DOI horodaté), après la liaison du dépôt GitHub. Les binaires de la Release sont identiques à ceux de la v4.0.0.


## 4.0.0 — Release du 3 décembre 2026 (binaires signés)
Compléments ajoutés avant la publication des binaires (tag `v4.0.0`), après une relecture externe du dépôt :
- **APK release signé** (non débogable, schémas v1+v2+v3, certificat CN=Teddy Guelorget, SHA-256
  `A4:EB:DF:45:78:61:DF:3B:14:77:BF:51:81:82:11:58:49:F4:35:E3:F1:FD:4F:BC:91:FB:19:4E:6F:D3:97:4C`) à la place de l'APK debug ;
  `android/construire-apk.sh` sait produire un release signé (`EAI_KEYSTORE`, `EAI_KEYSTORE_MDP_FICHIER`), clé toujours hors dépôt.
- **Chiffrement — en-tête versionné `ELEAIM2`** : identifiant de KDF + nombre d'itérations dans l'en-tête, en-tête authentifié (AAD AES-GCM),
  refus des en-têtes affaiblis (< 600 000 itérations) ou inconnus. Les fichiers `ELEAIM1` / `ELEAID1` existants restent lisibles.
  Correctifs de Cortex : `ELEAID2`. (Audit : sel 16 o et nonce 12 o étaient déjà aléatoires à chaque chiffrement ; aucune phrase dans les journaux.)
- **« Zéro réseau » vérifiable** : `tests/v4/test-securite.mjs` (inventaire exact et justifié des appels réseau, journaux sans phrase,
  CSP, permissions Android) ; CSP resserrée (`connect-src` sans joker `https:`, `img-src` sans `https:`, `object-src 'none'`) ;
  permission Android INTERNET justifiée (import par lien Drive à la demande). Le mode « bot distant » de l'adaptateur UIA
  (module expérimental) est désormais bloqué par la CSP (voir `docs/EXPERIMENTAL.md`).
- Serveur PC : la vérification « déjà lancé ? » n'accepte plus qu'une adresse `http://127.0.0.1:PORT/`.
- `SECURITY.md` (signalement privé via GitHub Security Advisories), `licences/Apache-2.0.txt` (AndroidX), workflow de tests GitHub Actions prêt dans `outils/ci/github-actions-tests.yml` (à placer dans `.github/workflows/`).

## 4.0.0 — 3 décembre 2026 — PREMIÈRE BASE PUBLIQUE
La v4 est la première version destinée à être publiée. Elle reprend la v3.0.1 (recherche locale, Cortex chiffrée, conférence multi-IA)
en édition **vierge** (aucune donnée personnelle, aucun identifiant, aucun chemin privé) et ajoute :
- **Importateur d'exports officiels** (`web/vierge.js`) : Google Takeout « Mon activité › Applications Gemini » (JSON **et HTML**, dates FR/EN),
  ChatGPT, Claude, Grok (deux structures), DeepSeek (arbre « mapping », raisonnement interne ignoré), Copilot (CSV), Perplexity et Le Chat
  (lecture générique : formats non documentés), .txt/.md/.html enregistrés, format pivot .jsonl, et .zip de tout cela (sans décompresser).
- **Copier-coller** d'une conversation (repères « Vous : » / « IA : » / « ChatGPT a dit : »…), pour les IA sans export.
- **Ajout sans doublon** à une base existante (empreinte par message ; un export plus récent n'ajoute que les nouveaux messages).
  L'étape d'import (lecture des fichiers → conversations) reste séparée de l'écriture dans l'index.
- **Guide d'import** pas à pas pour chaque IA (procédures relevées le 3 décembre 2026), dans l'appli.
- **Aide intelligente hors ligne** (bouton « ? », disponible dès l'installation, avant toute base ou connexion) : 95 fiches en français,
  recherche locale BM25 + synonymes + corrections de dictée vocale + tolérance aux fautes. Aucune IA, aucun réseau.
- **Exporter ma base chiffrée** (Réglages) : sauvegarde sur Drive, clé USB, carte SD (Android : écran « Enregistrer sous »).
- **Aucune connexion par défaut** : réglage « sans connexion », case Google décochée, **conférence multi-IA coupée par défaut**
  (fonction facultative, activable dans Réglages ; rien ne part sans clic de l'utilisateur).
- Réglages « collecteur » de la v3 (propres à une installation privée) retirés.
- Android : identifiant `org.elephantai.v4` (s'installe à côté d'une v3 sans la toucher), versionCode 40.
- **Isolation totale des anciennes versions** : stockage propre à la v4 (IndexedDB `elephantai-v4`, clés `eai4-*`, dossier PC `elephantai-v4`),
  aucun code de migration, aucune recherche automatique de dossier ou de Drive : une installation neuve démarre vide, guidée par l'Aide.
- Tests : `tests/v4/test-import-aide.mjs` (sans navigateur) et `tests/v3/test-v4-ui.mjs` (navigateur, vérifie aussi qu'aucune requête ne sort).
- Dépôt : LICENSE (AGPL-3.0-only, double licence avec COMMERCIAL.md), CLA.md (projet), THIRD-PARTY-NOTICES.md, NOTICE, CITATION.cff, .gitignore excluant données et index.

## Historique antérieur (résumé)
- 3.0.1 (2 déc. 2026) : clavier Android corrigé, import de Cortex natif (Drive/Fichiers), correctifs incrémentaux .eaid, onglet Améliorations, modularité.
- 3.0.0 (2 déc. 2026) : conférence multi-IA à validation explicite, « trompe », extension Firefox MV2 / Chromium MV3, APK Android.
- 2.x (nov.–déc. 2026) : Cortex chiffrée (SQLite FTS5 + gzip + AES-256-GCM), recherche locale, vues Par IA / Ce jour-là, mode vierge.

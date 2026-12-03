# Journal des versions — elephantAI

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

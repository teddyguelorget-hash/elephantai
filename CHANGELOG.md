# Journal des versions — elephantAI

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

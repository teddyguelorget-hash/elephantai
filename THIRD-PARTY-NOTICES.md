# Composants tiers et attributions

elephantAI (AGPL-3.0-only / licence commerciale) utilise ou distribue les composants suivants. Tous leurs termes sont **compatibles avec l'AGPL-3.0** et permettent aussi une redistribution sous licence commerciale propriétaire, à condition de conserver leurs mentions de copyright et le texte de leur licence (obligation d'attribution).

> Rappel : ce fichier n'est pas un avis juridique. Vérifie les versions exactes avant chaque publication (`npm ls`, `package-lock.json`).

## Inclus dans le dépôt

| Composant | Fichier(s) | Licence | Copyright |
|---|---|---|---|
| sql.js 1.x | `web/sql-wasm.js`, `web/sql-wasm.wasm` | MIT | © 2017 sql.js authors (voir https://github.com/sql-js/sql.js/blob/master/AUTHORS) |
| SQLite (compilé dans sql-wasm.wasm) | idem | Domaine public | https://sqlite.org/copyright.html |
| Exécution Emscripten (dans sql-wasm.*) | idem | MIT / NCSA | © Emscripten authors |
| hash-wasm 4.13.0 (Argon2id, WebAssembly embarqué) | `web/argon2-wasm.js` (fichier `dist/argon2.umd.min.js` du paquet npm, non modifié) | MIT | © 2020 Dani Biró — https://github.com/Daninet/hash-wasm |
| Gradle Wrapper | `android/source/android/gradle/wrapper/gradle-wrapper.jar`, `gradlew`, `gradlew.bat` | Apache-2.0 | © Gradle Inc. |
| Modèle de projet Capacitor (fichiers d'exemple de tests, ressources Android standard) | `android/source/android/...` | MIT | © 2017-présent Drifty Co. |

**MIT (sql.js)** — « Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND […] » — texte complet : https://github.com/sql-js/sql.js/blob/master/LICENSE

## Dépendances de construction (téléchargées au moment de la construction, non incluses dans le dépôt)

Fixées par `android/source/package-lock.json` et `android/source/android/variables.gradle`.

| Composant | Licence |
|---|---|
| `@capacitor/core`, `@capacitor/android`, `@capacitor/cli` 7.x | MIT (© 2017-présent Drifty Co.) |
| Dépendances npm transitives de la CLI Capacitor (69 MIT, 10 ISC, 12 BlueOak-1.0.0, 1 Unlicense, 1 Apache-2.0, 1 0BSD d'après le lockfile) | MIT, ISC, BlueOak-1.0.0, Unlicense, Apache-2.0, 0BSD — toutes permissives. Outils de construction : non intégrées à l'APK |
| AndroidX (appcompat, coordinatorlayout, core-splashscreen, webkit…) | Apache-2.0 — **intégrées à l'APK** : fournir le texte de la licence Apache-2.0 avec les binaires distribués |
| Android Gradle Plugin 8.7.x, plugin google-services | Apache-2.0 (outils de construction) |
| JUnit 4.13, AndroidX Test, Espresso (tests uniquement) | EPL-1.0 (JUnit) / Apache-2.0 — **non distribués** dans l'APK |

## Dépendances d'exécution, non incluses

| Composant | Licence | Où |
|---|---|---|
| `cryptography` (Python) | Apache-2.0 **OU** BSD-3-Clause (au choix) | `core/eai2.py`, `windows/src/elephantai_pc.py` |
| Bibliothèque standard Python (`sqlite3`, `http.server`…) | PSF License 2.0 | idem ; embarquée dans le zip Windows (`windows/build.sh`) |
| Bibliothèque standard Go | BSD-3-Clause | `windows/src/lanceur.go` (compilée dans le `.exe`) |
| WebCrypto du navigateur (AES-GCM, PBKDF2 ; Argon2id via hash-wasm) | fourni par le navigateur | `web/*.js` |

## Dépendances de test (non distribuées)

`puppeteer-core` 26 (Apache-2.0) et ses dépendances (MIT, ISC, Apache-2.0, BSD-3-Clause d'après `tests/v3/package-lock.json`). Chrome for Testing et Firefox sont téléchargés par `outils/installer_banc_tests.sh` (licences propres des éditeurs, non redistribués).

## Polices, icônes, images

- **Aucune police** n'est embarquée (la feuille de style n'utilise que les polices système).
- Icône `web/icon.svg`, icônes de lanceur Android, écrans de démarrage : créations du projet (voir `NOTICE`, section marques). Les écrans de démarrage par défaut de Capacitor (logo Capacitor) ont été **remplacés** par ceux du projet.
- Logo `web/logo-poster.jpg` et `web/logo-anime.mp4` : tête d'éléphant mécanique créée par Benjamin pour Teddy Guelorget, utilisée avec son accord ; tous droits réservés, hors licence du code (voir `NOTICE`).

## Inspirations (aucun code copié)

Les sélecteurs de `web/sites.js` s'inspirent d'idées de projets MIT : Multi-AI Chat (TED-H-com), parallel-ai-extension (ParkerCai), omni-chat (asmrayat), Ask-AI-Together (Junyu06). Aucun code n'en a été repris.

<!-- SPDX-License-Identifier: AGPL-3.0-only — Copyright (c) 2025-2026 Teddy Guelorget -->
# elephantAI 4.0.3 — notes de version (3 décembre 2026)

Version de **finition** qui répond aux relectures externes du code : pas de nouveau format, bases 4.0.x lisibles telles quelles, installation par-dessus la 4.0.2 (Android versionCode 42, même clé).

## Pour toi, utilisateur
- **Mode Zen** au premier lancement : l'éléphant au centre, un gros bouton **« Créer ma base »**, le « ? » en haut, et « J'ai déjà une sauvegarde Cortex » en discret. Les onglets reviennent dès que tu en as besoin.
- **Visite guidée** : au premier lancement, l'éléphant se présente en quelques écrans courts (tu peux la passer, et la revoir depuis l'Aide). Elle donne les liens vers les **pages officielles** d'export (Google Takeout, aide OpenAI, aide Anthropic) : l'appli ne se connecte à aucun compte.
- **Ça travaille, ça se voit** : barre de progression et halo qui pulse autour de l'éléphant pendant le déchiffrement et l'import (désactivés si ton système demande moins d'animations).
- **Pastilles de couleur par IA** dans les résultats (le nom reste écrit).
- **Sauvegarde en deux étages** expliquée partout : tes exports d'origine (en clair) hors ligne comme filet de sécurité, elephantAI comme coffre-fort chiffré.
- Android : instructions **Play Protect** (« Installer quand même », vérifier l'empreinte) dans l'Aide et le README ; l'appli est exclue de la sauvegarde automatique Android et efface ses copies temporaires d'exports après chaque import.
- Les réponses ChatGPT régénérées ne sont **pas perdues** : rangées à part, dans « ↳ branches alternatives ».
- Le filtre « Statut » et la vue « Médias » n'apparaissent que si ta base en contient.
- Tu as un assistant IA ? Tutoriel : `docs/TUTO-ASSISTANT-IA.md`.
- Premier lancement plus clair : seulement ce qui sert quand tu n'as pas encore de base, et un bouton **« Essayer avec la base de démo »**.
- À la création de ta base : avertissement clair (**phrase perdue = base illisible**), indicateur de robustesse de la phrase, conseil d'exporter tout de suite une sauvegarde chiffrée.
- Import plus fiable : plus de message perdu quand une même conversation apparaît deux fois dans un lot ; un fichier qui ne donne rien explique **pourquoi** (Cortex au mauvais endroit, PDF, image, fichier tronqué…).
- Enregistrement plus léger en mémoire sur Android.
- **Plus aucune perte à l'import** : messages répétés gardés, fil ChatGPT principal propre (les réponses régénérées ne s'y mélangent plus), pas de conversation parasite depuis `chat.html`.
- **Une sauvegarde restaurée se complète** avec tes nouveaux exports (même phrase), au lieu de créer une base séparée.
- **Tes recherches ne sont plus gardées en clair** sur l'appareil (sauf si tu le choisis dans Réglages).

## Pour les développeurs et relecteurs
- Formats spécifiés avec vecteurs de test : `docs/FORMAT-CORTEX.md`. Modèle de menace : `docs/MODELE-DE-MENACE.md`. Pont MCP : `docs/API-MCP.md`.
- CI GitHub prête (`outils/ci/github-actions-tests.yml`) mais pas encore active : GitHub demande le droit « workflow » pour publier ce fichier ; `requirements.txt` épinglé ; archive web reproductible (`docs/CONSTRUIRE-ET-VERIFIER.md`).
- CSP sans `unsafe-eval` ; serveur PC : Origin limitée à l'appli ; routes v3 retirées.
- Gouvernance et continuité : `GOVERNANCE.md` (ouverture par paliers, personne de confiance désignée). README anglais : `README.en.md`.
- Corpus de test partageable : `outils/anonymiser_export.py` (garde structure, identifiants, dates, branches ; texte remplacé à longueur égale), testé sur les exemples.

## Pas encore fait (et pourquoi)
- Import PDF / images (OCR) : demanderait d'embarquer de grosses bibliothèques ; en attendant, l'appli conseille le copier-coller.
- Argon2id : prévu par l'en-tête (`kdf`), pas encore implémenté (pas d'implémentation WebAssembly embarquée relue).
- APK et exécutables reproductibles, signature Authenticode, magasins (F-Droid…) : étapes suivantes.
- Contributions de code extérieures : en attente de la relecture juridique du CLA.
- Android garde `unsafe-inline` dans sa CSP (le pont Capacitor injecte un script en ligne) ; PC et web n'en ont plus besoin.

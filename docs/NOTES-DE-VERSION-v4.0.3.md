<!-- SPDX-License-Identifier: AGPL-3.0-only — Copyright (c) 2025-2026 Teddy Guelorget -->
# elephantAI 4.0.3 — notes de version (préparée, pas encore publiée)

Version de **finition** qui répond aux relectures externes du code : pas de nouveau format, bases 4.0.x lisibles telles quelles, installation par-dessus la 4.0.2 (Android versionCode 42, même clé).

## Pour toi, utilisateur
- Premier lancement plus clair : seulement ce qui sert quand tu n'as pas encore de base, et un bouton **« Essayer avec la base de démo »**.
- À la création de ta base : avertissement clair (**phrase perdue = base illisible**), indicateur de robustesse de la phrase, conseil d'exporter tout de suite une sauvegarde chiffrée.
- Import plus fiable : plus de message perdu quand une même conversation apparaît deux fois dans un lot ; un fichier qui ne donne rien explique **pourquoi** (Cortex au mauvais endroit, PDF, image, fichier tronqué…).
- Enregistrement plus léger en mémoire sur Android.
- **Plus aucune perte à l'import** : messages répétés gardés, seul le fil ChatGPT affiché importé (plus les réponses régénérées abandonnées), pas de conversation parasite depuis `chat.html`.
- **Une sauvegarde restaurée se complète** avec tes nouveaux exports (même phrase), au lieu de créer une base séparée.
- **Tes recherches ne sont plus gardées en clair** sur l'appareil (sauf si tu le choisis dans Réglages).

## Pour les développeurs et relecteurs
- Formats spécifiés avec vecteurs de test : `docs/FORMAT-CORTEX.md`. Modèle de menace : `docs/MODELE-DE-MENACE.md`. Pont MCP : `docs/API-MCP.md`.
- CI GitHub active ; `requirements.txt` épinglé ; archive web reproductible (`docs/CONSTRUIRE-ET-VERIFIER.md`).
- CSP sans `unsafe-eval` ; serveur PC : Origin limitée à l'appli ; routes v3 retirées.
- Gouvernance et continuité : `GOVERNANCE.md`. README anglais : `README.en.md`.

## Pas encore fait (et pourquoi)
- Import PDF / images (OCR) : demanderait d'embarquer de grosses bibliothèques ; en attendant, l'appli conseille le copier-coller.
- Argon2id : prévu par l'en-tête (`kdf`), pas encore implémenté (pas d'implémentation WebAssembly embarquée relue).
- APK et exécutables reproductibles, signature Authenticode, magasins (F-Droid…) : étapes suivantes.
- Contributions de code extérieures : en attente de la relecture juridique du CLA.

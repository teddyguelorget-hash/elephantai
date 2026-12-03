<!-- SPDX-License-Identifier: AGPL-3.0-only — Copyright (c) 2025-2026 Teddy Guelorget -->
# Construire et vérifier (4.0.3)

Objectif : qu'un tiers puisse **reconstruire** elephantAI depuis un tag et **vérifier** qu'il obtient ce qui est publié, sans contacter l'auteur.

## État honnête, artefact par artefact
| Artefact | Reconstruction | Vérification bit à bit |
|---|---|---|
| **Archive web** (`web/` + licences) | `python3 outils/construire_web_reproductible.py` | **oui** : fichiers lus dans git, triés, dates = date du commit (`SOURCE_DATE_EPOCH`), propriétaire 0/0, gzip sans date. Deux constructions donnent le même SHA-256 (vérifié par la CI : `--verifier`). L'empreinte du `.tar` non compressé est aussi affichée : elle ne dépend pas de la version de zlib. |
| APK Android | `android/construire-apk.sh` (JDK 21, SDK Android, Capacitor) | **non** : signature et horodatages Gradle. Vérifier la **signature** : `apksigner verify --print-certs` (empreinte dans `README.md`). |
| Windows / Linux autonomes (PyInstaller, Go) | `windows/build.sh` | **non** pour l'instant. |
| Source (`git archive` du tag) | `git archive --format=tar v4.0.x` | **oui** (git est déterministe pour un même commit) ; c'est ce que Zenodo archive. |

## Vérifier une archive web publiée
```bash
git clone https://github.com/teddyguelorget-hash/elephantai && cd elephantai
git checkout v4.0.3            # le tag à vérifier (signé : git tag -v v4.0.3)
python3 outils/construire_web_reproductible.py
# compare la 1re ligne au SHA-256 publié pour elephantai-web-4.0.3.tar.gz (SHA256SUMS.txt + README)
```

## Prérequis épinglés
- Python : `requirements.txt` (`cryptography==43.0.0`) — seule dépendance hors bibliothèque standard.
- JavaScript : aucune dépendance à l'exécution (sql.js 1.x est livré dans `web/`, voir `THIRD-PARTY-NOTICES.md`) ; tests navigateur : `tests/v3/package-lock.json`.
- Tests : Node 20+ ; navigateurs de test : `outils/installer_banc_tests.sh` (Chrome for Testing 158, Firefox 161).

## Prochaines étapes (non faites)
APK reproductible (build Gradle dans un conteneur figé + comparaison sans la signature, méthode F-Droid), exécutables Windows/Linux reproductibles, attestation de construction par la CI.

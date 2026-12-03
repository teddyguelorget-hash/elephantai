<!-- SPDX-License-Identifier: AGPL-3.0-only — Copyright (c) 2025-2026 Teddy Guelorget -->
# Construire et vérifier (4.0.4)

Objectif : qu'un tiers puisse **reconstruire** elephantAI depuis un tag et **vérifier** qu'il obtient ce qui est publié, sans contacter l'auteur.

## État honnête, artefact par artefact
| Artefact | Reconstruction | Vérification bit à bit |
|---|---|---|
| **Archive web** (`web/` + licences) | `python3 outils/construire_web_reproductible.py` | **oui** : fichiers lus dans git, triés, dates = date du commit (`SOURCE_DATE_EPOCH`), propriétaire 0/0, gzip sans date. Deux constructions donnent le même SHA-256 (vérifié par la CI : `--verifier`). L'empreinte du `.tar` non compressé est aussi affichée : elle ne dépend pas de la version de zlib. |
| APK Android | `android/construire-apk.sh` (JDK 21, SDK Android 35, Capacitor ; `npm install` lit `package-lock.json`) | **contenu : oui, sur une seule machine pour l'instant** (4.0.4, voir plus bas). L'APK **signé** ne peut pas être refait octet pour octet par un tiers (il faudrait la clé privée) : on compare son **contenu** au build non signé avec `outils/comparer_apk.py`. Vérifier aussi la **signature** : `apksigner verify --print-certs` (empreinte dans `README.md`). |
| Windows / Linux autonomes (PyInstaller, Go) | `windows/build.sh` | **non** pour l'instant. |
| Source (`git archive` du tag) | `git archive --format=tar v4.0.x` | **oui** (git est déterministe pour un même commit) ; c'est ce que Zenodo archive. |

## Vérifier une archive web publiée
```bash
git clone https://github.com/teddyguelorget-hash/elephantai && cd elephantai
git checkout v4.0.3            # le tag à vérifier (signé : git tag -v v4.0.3)
python3 outils/construire_web_reproductible.py
# compare la 1re ligne au SHA-256 publié pour elephantai-web-4.0.3.tar.gz (SHA256SUMS.txt + README)
```

## Vérifier un APK publié (4.0.4)
```bash
git checkout v4.0.4
export JAVA_HOME=…/jdk-21 ANDROID_HOME=…/android-sdk   # SDK : platform 35, build-tools 35.0.0
EAI_APK_NON_SIGNE=1 android/construire-apk.sh web /tmp/refait.apk vierge
python3 outils/comparer_apk.py elephantAI-v4.0.4-release.apk /tmp/refait.apk
# attendu : « MÊME CONTENU : … entrées identiques (hors fichiers de signature v1) »
```
**Ce qui a été mesuré (3 décembre 2026, avant publication)** : deux constructions release de la 4.0.4, lancées depuis le même `git archive` mais dans **deux dossiers de travail différents**, donnent un APK non signé **identique octet pour octet** (même SHA-256) ; l'APK signé a le **même contenu** (461 entrées) que ce build non signé, seuls les 3 fichiers de signature v1 diffèrent. **Pas encore mesuré** : la même chose sur une **autre machine** (autre système, autre JDK de même version). Tant que ce n'est pas fait par quelqu'un d'autre, on dit « reproductible sur une machine », pas « reproductible ».

## Windows : signature Authenticode
Pas faite : il faut un certificat de signature de code (payant, au nom d'une personne ou d'une société, renouvelé chaque année). Windows SmartScreen affiche donc un avertissement. En attendant, vérifier l'empreinte SHA-256 (`SHA256SUMS.txt`, signé GPG). Les exécutables PyInstaller ne sont pas reproductibles (horodatages, ordre d'archive).

## Prérequis épinglés
- Python : `requirements.txt` (`cryptography==46.0.3` ; ≥ 44 nécessaire pour Argon2id) — seule dépendance hors bibliothèque standard.
- JavaScript : aucune dépendance à l'exécution (sql.js 1.x et hash-wasm 4.13.0 — Argon2id — sont livrés dans `web/`, voir `THIRD-PARTY-NOTICES.md`) ; tests navigateur : `tests/v3/package-lock.json`.
- Tests : Node 20+ ; navigateurs de test : `outils/installer_banc_tests.sh` (Chrome for Testing 158, Firefox 161).

## Prochaines étapes (non faites)
APK : vérification sur une autre machine (conteneur figé, méthode F-Droid) ; exécutables Windows/Linux reproductibles ; signature Authenticode ; attestation de construction par la CI (le workflow est prêt dans `outils/ci/`, pas encore actif).

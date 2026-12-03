# Notes de version — elephantAI v4.0.2

Date : 3 décembre 2026 (heure de Paris).
Release GitHub : https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.2
Archivage Zenodo : DOI de cette version [10.5281/zenodo.24767700](https://doi.org/10.5281/zenodo.24767700) ; DOI « toutes versions » [10.5281/zenodo.24766175](https://doi.org/10.5281/zenodo.24766175).

## Ce qui change

**Un écran d'accueil plus clair pour quelqu'un qui découvre l'appli.**

Avant, l'accueil montrait tout de suite le bloc « Ouvrir Cortex » avec « Mettre à jour / importer Cortex » et les boutons « Choisir depuis Drive / Fichiers ». Un nouvel utilisateur n'a pas encore de fichier Cortex : ce bloc ne lui servait à rien et pouvait l'embrouiller.

Maintenant, tant que l'appareil n'a aucune base, ce bloc est **replié** derrière un bouton **« J'ai déjà une sauvegarde Cortex »**, avec cette explication :

> (Une Cortex, c'est la sauvegarde chiffrée de ta base : tout ton historique d'IA réuni dans un seul fichier, `cortex.sqlite.gz.enc`, protégé par ta phrase de passe. Tu n'en as pas au début : tu crées ta base avec « Créer ou compléter ma base », puis l'appli te fabrique ta Cortex quand tu touches « Exporter ma base chiffrée » dans Réglages. Elle sert à retrouver ta base sur un autre appareil ou après une réinstallation.)

Dès qu'une base existe sur l'appareil, l'accueil reste exactement comme avant : phrase de passe pour ouvrir, et import d'une nouvelle Cortex.

La même explication est ajoutée dans l'Aide (« C'est quoi Cortex ? », mode d'emploi), dans le guide d'import et dans le README.

## Autres points

- Numéro de version aligné partout : 4.0.2 (Android versionCode 41).
- Nouveaux tests automatiques pour l'accueil replié / déplié.
- Tous les binaires sont **reconstruits** depuis le code de la v4.0.2 : APK Android release signée avec **la même clé** que la v4.0.0 (certificat SHA-256 `A4:EB:DF:45:78:61:DF:3B:14:77:BF:51:81:82:11:58:49:F4:35:E3:F1:FD:4F:BC:91:FB:19:4E:6F:D3:97:4C`), exécutable Linux, paquet `.deb`, archive web, `.exe` et zip portable Windows.

## Installer ou mettre à jour

- **Android** : installe `elephantAI-v4.0.2-release.apk` **par-dessus** la v4.0.0 / v4.0.1 release : même identifiant, même signature, ta base est gardée. (Si tu as encore l'ancien APK « debug », exporte ta base, désinstalle-le, puis installe celui-ci.)
- **Linux / Windows / Chromebook** : suis le mode d'emploi de ton système.
- Vérifie les fichiers avec `SHA256SUMS.txt` et le tag Git signé : `git tag -v v4.0.2` (clé publique `elephantai-v4-cle-publique-gpg.asc`, empreinte `B3DB 52DE 44A5 5E78 5E5E A3DF 789D BDEB 1984 F06D`).

Aucun changement sur le chiffrement, le stockage ou le réseau : une base faite avec la v4.0.0 ou la v4.0.1 s'ouvre telle quelle.

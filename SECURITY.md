# Politique de sécurité — elephantAI

## Versions prises en charge

| Version | Correctifs de sécurité |
|---|---|
| 4.0.x | oui |
| < 4.0 | non (versions privées, jamais publiées) |

## Signaler une vulnérabilité

**N'ouvre pas d'issue publique** pour une faille de sécurité.

Utilise le signalement privé de GitHub : onglet **Security** du dépôt → **Report a vulnerability**
(<https://github.com/teddyguelorget-hash/elephantai/security/advisories/new>).

Indique si possible : la version, l'appareil / le système, les étapes pour reproduire, l'impact estimé. N'inclus **jamais** une vraie base Cortex, une phrase secrète ou des conversations réelles : un exemple fictif suffit (voir `tests/data/`).

Engagement : accusé de réception sous 7 jours, puis correctif ou explication. Les signalements de bonne foi sont crédités dans le CHANGELOG si tu le souhaites.

## Ce qui est dans le périmètre

- Le chiffrement de la base (AES-256-GCM ; clé Argon2id 64 Mio / 3 passes depuis la 4.0.4, PBKDF2-HMAC-SHA256 600 000 itérations toujours lu ; sel 16 octets et nonce 12 octets aléatoires à chaque enregistrement, en-tête versionné `ELEAIM2` authentifié) : `core/eai2.py`, `web/app.js`.
- Toute connexion réseau non annoncée (l'inventaire exact est vérifié par `tests/v4/test-securite.mjs`), la CSP de `web/index.html`, le serveur local PC (`windows/src/elephantai_pc.py`, 127.0.0.1 uniquement).
- La fuite d'une phrase, d'une clé ou d'un contenu de conversation dans un journal, un fichier temporaire ou le stockage du navigateur.
- L'intégrité des binaires publiés (signature de l'APK, `SHA256SUMS.txt`).

## Données en clair, à savoir
- **Exports d'origine** : ils sont en clair. L'appli ne les modifie pas et ne les supprime pas : range-les hors ligne.
- **Android** : le sélecteur de fichiers copie les exports choisis dans le cache privé de l'appli le temps de l'import ; depuis la v4.0.3 ce cache est vidé à la fin de chaque import (et à chaque nouveau choix). L'appli est exclue de la sauvegarde automatique Android (`allowBackup=false`).
- **Historique de recherche** : désactivé par défaut depuis la v4.0.3 ; s'il est activé (Réglages), il est gardé en clair sur l'appareil et peut être effacé.
- **PC** : la base chiffrée vit dans le stockage du navigateur pour l'adresse `http://127.0.0.1:<port>` (8766 par défaut).



- Les conditions d'utilisation des services d'IA tiers vis-à-vis du module **expérimental** « conférence multi-IA » (voir `docs/EXPERIMENTAL.md`) ; depuis la 4.0.4, ce module n'est plus dans les binaires officiels.
- Une phrase secrète faible choisie par l'utilisateur, ou un appareil déjà compromis. Détail : [`docs/MODELE-DE-MENACE.md`](docs/MODELE-DE-MENACE.md).

## Vérifier un binaire officiel

- **APK Android** : `apksigner verify --print-certs elephantAI-v4.0.x-release.apk` (le nom du fichier de ta version). Empreinte SHA-256 du certificat officiel :
  `A4:EB:DF:45:78:61:DF:3B:14:77:BF:51:81:82:11:58:49:F4:35:E3:F1:FD:4F:BC:91:FB:19:4E:6F:D3:97:4C`
- **Tous les fichiers** : `sha256sum -c SHA256SUMS.txt` (fichier joint à chaque Release).
- **Archive web** : reproductible depuis le tag, voir [`docs/CONSTRUIRE-ET-VERIFIER.md`](docs/CONSTRUIRE-ET-VERIFIER.md).

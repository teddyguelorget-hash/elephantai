<!-- SPDX-License-Identifier: AGPL-3.0-only — Copyright (c) 2025-2026 Teddy Guelorget -->
# Modèle de menace (4.0.4)

Ce que elephantAI protège, contre qui, et ce qu'il **ne protège pas**. Les points marqués *(testé)* sont vérifiés par la suite automatique.

## Ce qu'on protège
L'historique de conversations de l'utilisateur avec ses IA : son contenu, et le fait qu'il existe.

## Contre quoi elephantAI protège
| Menace | Protection |
|---|---|
| Vol ou copie du fichier Cortex (clé USB, Drive, carte SD) | AES-256-GCM ; clé **Argon2id** 64 Mio (résistant aux GPU/ASIC) depuis 4.0.4, PBKDF2-SHA256 ≥ 600 000 itérations pour les fichiers antérieurs ; sel neuf à chaque enregistrement ; bornes vérifiées avant calcul *(testé)* |
| Modification discrète du fichier ou de son en-tête (affaiblir les itérations…) | en-tête authentifié (AAD), bornes d'itérations vérifiées avant calcul *(testé)* |
| Fuite par le réseau | aucun appel réseau non déclaré : inventaire exact *(testé)*, CSP bornée sans `unsafe-eval` *(testé)*, aucune télémétrie |
| Une autre page web qui parle au serveur PC local | écoute 127.0.0.1 seulement, contrôle Host, Origin limitée à l'appli elle-même (même port) *(testé)* |
| Phrase écrite dans un journal ou dans le stockage du navigateur | interdit et vérifié *(testé)* |
| Texte des recherches lisible dans le stockage du navigateur (non chiffré) | depuis 4.0.3 : historique gardé en mémoire seulement par défaut, persistant uniquement si l'utilisateur le coche ; le journal ne contient plus le texte des recherches *(testé)* |
| Script injecté dans la page (XSS) | texte échappé partout ; liens importés limités à http(s) ; sur PC, CSP stricte par en-tête sans `unsafe-inline` *(testé)* ; sur Android, `unsafe-inline` reste nécessaire au pont Capacitor |
| Fichier d'import piégé (archive démesurée) | bornes zip : nombre d'entrées, taille décompressée par entrée et au total *(testé)* |
| Appareil laissé déverrouillé, base ouverte | 4.0.4 : **verrouillage automatique** après 15 min sans activité (5, 15, 30, 60 min ou jamais) ; 🔒 à tout moment ; la phrase n'est jamais gardée *(testé)* |
| Envoi d'un message à une IA à l'insu de l'utilisateur (module conférence : coupé par défaut, absent des binaires officiels depuis 4.0.4) | clic humain (`isTrusted`) + jeton à usage unique lié au texte exact *(testé)* |

## Ce que elephantAI ne protège PAS
- **Une phrase faible** : la dérivation ralentit l'attaque, elle ne la rend pas impossible. L'appli affiche une estimation de robustesse, elle n'interdit rien au-delà de 8 caractères.
- **Un appareil compromis** (logiciel espion, accès administrateur) : la base déchiffrée est en mémoire pendant l'usage ; rien n'empêche un programme malveillant de la lire.
- **Les canaux auxiliaires** (mémoire d'échange, vidage mémoire, mesure du temps) : non traités ; le navigateur/WebView ne permet pas d'effacer la mémoire de façon garantie.
- **Une phrase oubliée** : aucune porte dérobée, donc aucune récupération possible (c'est voulu).
- **Les copies non chiffrées** que l'utilisateur garde lui-même (exports bruts des IA, fichiers pivot `.jsonl`), ni la copie temporaire d'un export choisi via le sélecteur Android (cache de l'appli, remplacée au choix suivant).
- **La sauvegarde Android automatique** (`allowBackup`) du stockage de l'appli : la base y est chiffrée ; le journal d'utilisation (sans phrase ni texte de recherche) ne l'est pas.
- **Le module conférence face à un script hostile dans la page** : les jetons de validation protègent des erreurs, pas d'un script qui s'exécuterait déjà dans l'appli.
- **Les ouvertures de pages demandées par l'utilisateur** (case « Google » de la recherche, lecteur Drive, sites d'IA du module conférence) : ce ne sont pas des appels réseau cachés, mais elles envoient des données au site ouvert.
- **L'authenticité d'un binaire** au-delà de la signature et des empreintes publiées : voir `docs/CONSTRUIRE-ET-VERIFIER.md` (l'archive web est reproductible ; l'APK et l'exécutable Windows pas encore).
- **Les conditions d'utilisation des sites d'IA** pour le module conférence expérimental (voir `docs/EXPERIMENTAL.md`).

## Revue
Aucune revue cryptographique indépendante n'a encore eu lieu. Les signalements passent par `SECURITY.md` (canal privé).

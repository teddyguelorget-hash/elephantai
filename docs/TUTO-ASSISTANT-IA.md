<!-- SPDX-License-Identifier: AGPL-3.0-only — Copyright (c) 2025-2026 Teddy Guelorget -->
# Vous avez un assistant IA ? Faites-vous aider pour remplir elephantAI

elephantAI se remplit avec **vos exports officiels** (ChatGPT, Claude, Google Takeout pour Gemini, etc.). Les récupérer et les ranger, c'est la partie fastidieuse. Un assistant IA (un agent qui peut lire vos e-mails, ranger vos fichiers) peut vous l'épargner en partie. Ce guide propose trois parcours, du plus assisté au plus manuel.

> **Trois règles, quel que soit le parcours**
> 1. **Ne donnez jamais un mot de passe, un code reçu par SMS ou votre phrase elephantAI à une IA.** C'est vous qui vous connectez aux sites et qui demandez les exports. L'assistant peut vous guider, surveiller l'arrivée des e-mails et ranger les fichiers.
> 2. **Les exports sont en clair** : toutes vos conversations, lisibles par quiconque a le fichier. Ne les partagez avec personne, ne les laissez pas dans un dossier partagé, et rangez-les de préférence **hors ligne** (clé USB).
> 3. **La phrase de votre base reste dans votre tête** (ou sur papier, chez vous). Aucun assistant n'en a besoin pour préparer l'import.

## La sauvegarde en deux étages (à comprendre avant de commencer)

| Étage | Quoi | Où | Pourquoi |
|---|---|---|---|
| **1. Le filet de sécurité** | vos **exports d'origine** (zip, json, html), tels que les IA vous les donnent | **clé USB hors ligne** de préférence (ils sont en clair) | si tout le reste disparaît, vous pouvez tout réimporter |
| **2. Le coffre-fort actif** | votre **base elephantAI** chiffrée (`cortex-AAAA-MM-JJ.sqlite.gz.enc`, Réglages › « Exporter ma base chiffrée ») | où vous voulez : Drive, carte SD, clé USB | c'est ce que vous utilisez au quotidien ; sans votre phrase, personne ne peut le lire |

## Arborescence recommandée

Sur la **clé USB** (exports en clair) :
```
elephantAI-exports/
  2026-12-03_chatgpt/        ← le zip tel que reçu, sans le modifier
  2026-12-03_claude/
  2026-12-03_google-takeout/
  2026-12-05_collages/       ← vos copier-coller (.txt) pour les IA sans export
  LISEZMOI.txt               ← « exports en clair : ne pas partager »
```
Sur **Google Drive** (ou autre cloud), seulement ce qui est chiffré :
```
elephantAI/
  sauvegardes-cortex/
    cortex-2026-12-03.sqlite.gz.enc
    cortex-2027-01-10.sqlite.gz.enc
```
Si vous préférez quand même garder les exports sur Drive : un dossier **privé** à part (`elephantAI/exports-EN-CLAIR-prive/`), jamais partagé, et pensez à le vider une fois vos exports copiés sur clé USB.

Nommez les dossiers **date d'abord** (`AAAA-MM-JJ_ia`) : ils se trient tout seuls, et vous voyez d'un coup d'œil quel export est le plus récent. Quand vous réimportez un export plus récent, elephantAI n'ajoute que les nouveaux messages.

---

## Parcours 1 — Vous utilisez Grok Bot

Ce que Grok Bot peut faire dépend des **connecteurs que vous avez activés** (par exemple Gmail et Google Drive). Il ne se connecte pas à vos comptes d'IA à votre place, et il ne doit pas le faire : **c'est vous qui demandez chaque export**, connecté à votre compte. Il peut ensuite vous aider pour tout le reste.

**Demandes à copier-coller** (adaptez les noms d'IA) :

- Préparer :
  > « Explique-moi, étape par étape, comment demander l'export de mes conversations ChatGPT, Claude et Gemini (Google Takeout, seulement "Mon activité › Gemini"). Je ferai les démarches moi-même. »
- Surveiller l'arrivée des exports :
  > « Préviens-moi quand je reçois dans Gmail les e-mails "votre export est prêt" de ChatGPT, Claude ou Google Takeout. N'ouvre aucun lien de connexion et ne me demande aucun mot de passe. »
- Ranger (si le connecteur Drive est activé et que les fichiers y sont déjà) :
  > « Dans mon Google Drive, crée un dossier privé elephantAI/exports-EN-CLAIR-prive avec un sous-dossier par export, nommé AAAA-MM-JJ_nom-de-l'IA, et range-y les fichiers d'export que je viens de déposer. Ne partage rien. Dis-moi ce que tu as déplacé. »
- Préparer l'import :
  > « Pour chaque export rangé, dis-moi quel fichier je dois déposer dans elephantAI (« Créer ou compléter ma base ») : le zip entier ou un fichier précis, d'après le guide d'import d'elephantAI. »
- Après l'import :
  > « Rappelle-moi dans un mois de refaire mes exports et d'exporter ma base chiffrée elephantAI dans elephantAI/sauvegardes-cortex. »

Ce que vous faites **vous-même** : vous connecter aux sites d'IA, cliquer sur « Exporter », télécharger le fichier si le lien demande une connexion, choisir votre phrase elephantAI, faire l'import dans l'appli.

## Parcours 2 — Vous avez un autre assistant (ChatGPT, Claude, Gemini, un agent local…)

Les étapes sont les mêmes ; ce que l'assistant peut faire **seul** dépend de ses accès (messagerie, fichiers). S'il n'a accès à rien, il vous guide et vous faites les clics.

**Demandes génériques** :

- > « Je veux récupérer l'historique de mes conversations avec [ChatGPT / Claude / Gemini / …] via l'export officiel de chaque service. Donne-moi la marche à suivre à jour pour chacun, sans me demander de mot de passe. Si tu n'es pas sûr d'un menu, dis-le. »
- > « Propose-moi une organisation de dossiers pour ranger ces exports : un dossier par export, nommé AAAA-MM-JJ_nom-de-l'IA, sur une clé USB. Ces fichiers sont en clair : rappelle-moi de ne pas les partager. »
- > « Voici la liste des fichiers contenus dans mon export [nom de l'IA] : [collez la liste des NOMS de fichiers, pas leur contenu]. Lequel contient les conversations ? »

**Évitez** de coller le contenu de vos exports dans une IA en ligne : vous lui confieriez toutes vos conversations. Les noms de fichiers suffisent.

Un agent qui tourne **sur votre propre ordinateur** peut aussi interroger votre base en lecture seule via le pont MCP d'elephantAI ([`API-MCP.md`](API-MCP.md)) ; la phrase est alors posée par vous dans sa configuration.

## Parcours 3 — Sans assistant : la marche manuelle

1. **Demandez chaque export**, connecté à votre compte : le **Guide d'import** intégré à l'appli (bouton « Guide d'import », marche hors ligne) donne le chemin pour chaque IA et ce qu'il faut faire quand un service n'a pas d'export (copier-coller).
2. **Attendez l'e-mail** « export prêt » (de quelques minutes à quelques jours selon le service), puis téléchargez le fichier.
3. **Rangez-le** sur une clé USB, dans `AAAA-MM-JJ_nom-de-l'IA/`, sans le modifier.
4. Dans elephantAI : **« Créer ou compléter ma base »**, déposez le fichier (le zip entier convient pour ChatGPT), choisissez une phrase longue (plusieurs mots) et **notez-la en lieu sûr**.
5. **Réglages › « Exporter ma base chiffrée »** : rangez ce fichier dans votre cloud ou sur une autre clé. C'est votre coffre-fort.
6. Tous les mois ou deux, recommencez avec des exports plus récents : seuls les nouveaux messages sont ajoutés.

## En cas de doute
- Un fichier ne donne rien ? L'appli dit pourquoi (mauvais fichier, PDF, image, fichier tronqué…) et propose le copier-coller.
- L'Aide intégrée (bouton « ? ») répond hors ligne à la plupart des questions.
- Pas d'export officiel, ou export incomplet ? Voir [`EXTRAIRE-SES-HISTORIQUES.md`](EXTRAIRE-SES-HISTORIQUES.md) : copie manuelle, page enregistrée, ou un assistant qui a son propre navigateur (toujours sur votre compte, sans lui donner de mot de passe, en respectant les conditions d'utilisation du service).

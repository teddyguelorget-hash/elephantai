<!-- SPDX-License-Identifier: AGPL-3.0-only — Copyright (c) 2025-2026 Teddy Guelorget -->
# Récupérer ses historiques

Comment extraire tes conversations avec les IA **avant** de les déposer dans elephantAI. Les menus des sites changent souvent : les chemins ci-dessous ont été relevés le 3 décembre 2026 ; en cas de doute, la page d'aide du service fait foi. Le **Guide d'import** intégré à l'appli (hors ligne) reprend les mêmes étapes, plus courtes.

elephantAI **ne se connecte jamais** aux sites des IA, ne lit aucun cookie et n'automatise aucun navigateur. C'est toi qui demandes l'export, ou qui copies le texte. Un assistant extérieur (voir plus bas) peut t'aider ; l'appli, elle, ne voit que les fichiers que tu lui déposes, ou le texte que tu colles.

Les exports officiels sont **en clair** : range-les hors d'un dossier partagé, idéalement sur une clé USB. Ne donne jamais un mot de passe, un code de connexion ou ta phrase elephantAI à un outil. Marche à suivre pour te faire aider à ranger les fichiers : [`TUTO-ASSISTANT-IA.md`](TUTO-ASSISTANT-IA.md).

## 1. Google Takeout (Gemini / Bard)

L'historique Gemini ne s'exporte pas depuis gemini.google.com : il passe par **Google Takeout**, produit « Mon activité ».

### Un compte, une archive

Takeout est **lié au compte Google avec lequel tu es connecté**. Si tu as plusieurs comptes (perso, pro, un autre Gmail…), tu fais **une exportation par compte** : déconnexion, connexion à l'autre compte, nouvelle demande. Il n'existe pas d'archive unique qui rassemble tous tes comptes Google.

Pour chaque compte :

1. Ouvre [takeout.google.com](https://takeout.google.com) avec **ce** compte.
2. « Tout désélectionner », puis coche seulement **Mon activité**.
3. « Toutes les données d'activité incluses » → tout désélectionner → coche **Applications Gemini** (Gemini Apps) → OK.
4. Facultatif mais conseillé : « Plusieurs formats » → Activité : choisis **JSON** (le HTML marche aussi).
5. Étape suivante → envoi du lien par e-mail, export unique, `.zip` → « Créer une exportation ».
6. Quand l'e-mail arrive, télécharge le `.zip` (le lien expire au bout de quelques jours) et dépose-le **tel quel** dans elephantAI, sans le décompresser.

Fichier lu : `Takeout/Mon activité/Applications Gemini/MonActivité.json` (ou `.html`). Si l'activité Gemini est désactivée sur ce compte, l'archive ne contient rien d'utile.

Si Google découpe un gros Takeout en plusieurs `.zip` **complets**, dépose chaque archive : l'importeur les lit l'une après l'autre. Il ne réassemble pas un zip multi-volumes (fichiers `.z01`, `.z02`, etc.).

### Ce que l'appli en fait

Takeout ne conserve pas le découpage « une discussion = un fil ». elephantAI regroupe l'activité Gemini **par jour**, dans une conversation `Gemini — AAAA-MM-JJ` (identifiant interne `takeout-AAAA-MM-JJ`). Le JSON est plus précis sur l'heure ; le HTML peut décaler d'une heure autour du changement d'heure d'été.

### Plusieurs archives : une seule base, ou des bases séparées ?

L'appli n'a **pas de « collections » nommées**. Sur un appareil, une seule base est active. Tu peux y déposer plusieurs fichiers d'un coup, ou les ajouter plus tard (« Créer ou compléter ma base ») : tout va dans **cette** base, et chaque IA apparaît ensuite dans les filtres « Par IA ».

- **Tout dans une seule base** (le cas le plus simple) : dépose les Takeout de tes différents comptes, plus tes autres exports, dans la même base. C'est cherchable d'un seul geste. **Limite importante** : l'identifiant d'une journée Gemini ne porte pas le nom du compte. Deux Takeout de deux comptes, importés dans la même base, **fusionnent le même jour** en une seule conversation « Gemini — date » (les messages identiques mot pour mot sont ignorés, les autres s'ajoutent). Il n'y a pas d'étiquette « compte A / compte B ».
- **Garder les comptes séparés** : une **Cortex par compte**. Tu crées une base, tu y importes uniquement l'archive de ce compte, tu l'exportes (Réglages → « Exporter ma base chiffrée »), puis tu crées une nouvelle base pour l'autre compte. Pour rouvrir l'une ou l'autre : « J'ai déjà une sauvegarde Cortex ». « Revenir à la base précédente » ne garde **qu'une** ancienne base sur l'appareil : sans fichier Cortex de côté, un troisième remplacement fait perdre la première.

Les exports ChatGPT, Claude, etc. de comptes différents se mélangent beaucoup moins (chaque conversation a en général un identifiant unique), mais ils n'ont **pas non plus d'étiquette de compte** : tout apparaît sous le même filtre d'IA.

## 2. Exports officiels, service par service

Demande l'export **connecté à ton compte**, sur le site du service, puis dépose le fichier reçu. Un compte partagé exporte tout le compte : ne dépose que ce qui t'appartient.

| Service | Export officiel ? | Où le demander | Fichier reconnu par elephantAI | Importé comme |
|---|---|---|---|---|
| Gemini | Oui, via Takeout | takeout.google.com → Mon activité → Applications Gemini | le `.zip` Takeout, ou `MonActivité.json` / `.html` | Gemini, **une conversation par jour** |
| ChatGPT (OpenAI) | Oui | chatgpt.com → Paramètres → Contrôle des données → Exporter | le `.zip` (ou seulement `conversations.json`) | ChatGPT, une conversation par identifiant ; les branches (réponses régénérées, questions modifiées) vont dans une conversation liée « ↳ branches alternatives » |
| Claude (Anthropic) | Oui | claude.ai → Paramètres → Confidentialité → Exporter (site web ou appli de bureau, **pas** l'appli mobile) | le `.zip` ou `conversations.json` | Claude, une conversation par identifiant |
| Grok (xAI) | Oui, pour grok.com / accounts.x.ai | accounts.x.ai/data (ou grok.com → Paramètres → Contrôle des données) → Download account data | le `.zip` contenant `prod-grok-backend.json` | Grok, une conversation par identifiant |
| DeepSeek | Oui | chat.deepseek.com (site web, **pas** l'appli mobile) → Paramètres → Données → Exporter | le `.zip` ou `conversations.json` | DeepSeek, une conversation par identifiant ; branches alternatives gardées à part (depuis la 4.0.4) ; le raisonnement interne (« THINK ») n'est pas importé |
| Mistral (Le Chat) | Oui | admin.mistral.ai/account/export | le JSON ou `.zip` reçu | Le Chat (Mistral), **lecture générique** : Mistral ne documente pas le format, sans garantie |
| Perplexity | Oui | perplexity.ai/account/details → Export my data (ou ⋯ d'une discussion → Markdown) | le `.zip` (`conversations-….json`) ou un `.md` | Perplexity, **lecture générique** (format non documenté) ; un tableur de compte éventuellement joint est ignoré |
| Copilot (Microsoft) | Oui, compte **personnel** seulement | account.microsoft.com/privacy → Copilot → exporter l'historique d'activité | le `.csv` | Copilot ; environ 18 mois d'historique côté Microsoft ; **pas** les comptes travail / école |
| Autre IA, ou export incomplet | Souvent non | — | texte collé, `.txt`, `.md`, `.html` enregistré | l'IA que tu choisis, ou « Autre » |

Précisions utiles :

- **Grok dans l'appli X** : ces conversations **ne sont pas** dans l'export accounts.x.ai (elles sont dans l'archive du compte X). L'importeur ne lit pas cette archive : copie-colle, ou enregistre la page (voir plus bas).
- **Formats non documentés** (Mistral, Perplexity, et tout JSON inconnu) : un lecteur générique cherche des listes de messages. Si le fichier n'est pas reconnu, l'appli le dit et propose le copier-coller. Aucune garantie quand l'éditeur change son format.
- **Fichiers non lus** : PDF, images (pas d'OCR), pièces jointes. Un zip d'export ChatGPT qui contient aussi `chat.html` ou `user.json` : ces annexes sont ignorées (ce sont les mêmes conversations, autrement présentées).
- Tu peux déposer **plusieurs fichiers d'un coup** (Takeout + ChatGPT + Claude…). Réimporter un export plus récent n'ajoute que les messages nouveaux (comparaison exacte du rôle, de la date et du texte).

## 3. Quand il n'y a pas d'export, ou qu'il est incomplet

Reste le navigateur, **en dehors** d'elephantAI.

1. **À la main.** Ouvre la conversation sur le site, sélectionne le texte (ou le bouton « Copier » de chaque réponse), puis dans elephantAI : Importer → « Coller une conversation ». Tu peux aussi enregistrer la page en `.html`, `.txt` ou `.md` et déposer le fichier. Astuce : écris « Vous : » avant tes messages et « IA : » (ou le nom de l'IA suivi de « : ») avant les réponses, pour qu'elles soient séparées ; sinon tout est gardé en un seul bloc.
2. **Avec un assistant qui a son propre ordinateur et son propre navigateur** (par exemple Grok Bot). Toi, tu te connectes à ton compte, dans ce navigateur. L'assistant peut ensuite, à ta demande, ouvrir tes conversations, en copier le texte et l'enregistrer en fichiers, que tu déposes ensuite dans elephantAI. Ce n'est pas l'appli elephantAI qui pilote le site.

Dans les deux cas :

- reste sur **ton** compte et **tes** données ;
- **respecte les conditions d'utilisation** de chaque service (pas de contournement d'une protection, pas d'accès à un compte qui n'est pas le tien) ;
- **ne confie jamais un mot de passe**, un code reçu par SMS ou ta phrase elephantAI à l'outil ;
- si une page refuse (captcha, erreur 403 ou 429…), on s'arrête et on passe par l'export officiel, ou on copie à la main ce qui reste accessible.

Cette voie récupère souvent **davantage** qu'un export officiel : les hésitations, les à-côtés, les messages hors sujet, ce qu'on relit ou qu'on reformule. elephantAI garde ce matériau tel quel, volontairement. L'intention d'une conversation ne tient pas seulement aux phrases « propres » : elle vit aussi dans ce bruit-là.

## 4. Tableau de décision

| Source | Méthode | Format à déposer | Importé comme |
|---|---|---|---|
| Gemini, un compte Google | Takeout de ce compte | `.zip` Takeout (JSON ou HTML) | Gemini, une conversation par jour |
| Gemini, plusieurs comptes | un Takeout **par** compte | plusieurs `.zip` | **même base** : les jours identiques de deux comptes sont fusionnés ; **bases séparées** (une Cortex par compte) pour les garder distincts |
| ChatGPT, Claude, DeepSeek, Grok (grok.com) | export officiel | `.zip` / `conversations.json` / `prod-grok-backend.json` | une conversation par identifiant (branches à part pour ChatGPT et DeepSeek) |
| Mistral, Perplexity | export officiel | `.zip` / JSON / `.md` | lecture générique, au mieux |
| Copilot (compte personnel) | tableau de bord confidentialité Microsoft | `.csv` | Copilot |
| Grok dans l'appli X, IA sans export, export incomplet | navigateur externe (copie, page enregistrée, ou assistant qui copie pour toi) | texte collé, `.txt`, `.md`, `.html` | l'IA choisie, ou « Autre » |
| Sauvegarde elephantAI déjà créée | « J'ai déjà une sauvegarde Cortex » (pas l'importateur d'exports) | `cortex.sqlite.gz.enc` | ta base telle quelle, chiffrée |

## Voir aussi

- Guide d'import dans l'appli (bouton « Guide d'import »), et l'Aide (bouton « ? »), hors ligne.
- [`TUTO-ASSISTANT-IA.md`](TUTO-ASSISTANT-IA.md) — se faire aider pour demander et ranger les exports officiels.
- English: [`GETTING-YOUR-HISTORY.md`](GETTING-YOUR-HISTORY.md).

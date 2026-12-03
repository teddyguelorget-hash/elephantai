<!-- SPDX-License-Identifier: AGPL-3.0-only — Copyright (c) 2025-2026 Teddy Guelorget -->
# Pont MCP en lecture seule — contrat (`mcp_pont.py`)

Permet à un client MCP **local** (assistant de bureau, modèle local, agent) de chercher dans la Cortex **sans jamais recevoir la phrase** et **sans pouvoir écrire**.

- **Transport** : stdio, JSON-RPC 2.0, un message par ligne. Protocole annoncé : `2024-11-05`. Serveur : `elephantai-cortex`.
- **Ouverture** : la Cortex est déchiffrée **en mémoire** au démarrage ; la phrase est lue dans la variable `ELEPHANTAI_PHRASE` posée par l'utilisateur dans la configuration de son client ; base ouverte en `PRAGMA query_only`.
- **Fichier** : `ELEPHANTAI_CORTEX`, sinon le dossier de la v4 (`%LOCALAPPDATA%\elephantAI-v4\` sous Windows, `~/.local/share/elephantai-v4/` ailleurs). Jamais celui d'une ancienne version.
- **Méthodes** : `initialize`, `tools/list`, `tools/call`, `ping`. Tout autre appel : erreur `-32601`.

## Outils
| Outil | Paramètres | Réponse (JSON dans `content[0].text`) |
|---|---|---|
| `search_cortex` | `query` (obligatoire), `ia` (liste d'identifiants), `du` / `au` (`AAAA-MM-JJ`), `limite` (20, max 100) | `{requete, nb, resultats:[{message_id, thread_id, ia, titre, auteur, date_paris, texte (1 500 car. max)}]}` — doublons fusionnés |
| `get_thread` | `thread_id` (obligatoire), `debut` (0), `nombre` (200, max 500) | `{thread_id, ia, titre, url, nb_messages, messages:[{ordre, auteur, role, date_paris, texte}]}` |
| `list_recent_topics` | `jours` (14), `limite` (30, max 200) | `{jours, sujets:[{thread_id, ia, titre, date_fin, nb_messages}]}` |

Identifiants d'IA : `chatgpt`, `claude`, `gemini`, `grok`, `deepseek`, `mistral`, `perplexity`, `copilot`, `euria`, `autre`.

## Exemple de configuration (client MCP générique)
```json
{ "mcpServers": { "elephantai": { "command": "python3", "args": ["/chemin/vers/mcp_pont.py"],
  "env": { "ELEPHANTAI_CORTEX": "/chemin/vers/cortex.sqlite.gz.enc", "ELEPHANTAI_PHRASE": "<ta phrase, saisie par toi>" } } } }
```
⚠ **Ce que le client lit sort de chez toi** s'il est relié à un service en ligne : les extraits renvoyés par `search_cortex` ou `get_thread` partent chez le fournisseur de l'assistant (sauf modèle local). Lecture seule ne veut pas dire sans risque : ne branche le pont qu'à un assistant à qui tu confierais ces conversations.

⚠ La phrase est alors dans la configuration du client : protège ce fichier comme la phrase elle-même, ou n'utilise le pont que sur un appareil à toi.

## Stabilité
Ces trois outils et leurs champs sont **stables pour toute la v4** : un champ peut être ajouté, aucun ne sera retiré ni renommé avant une v5 annoncée.

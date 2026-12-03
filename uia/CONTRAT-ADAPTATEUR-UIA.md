# Contrat de l'adaptateur UIA — elephantAI v3.0 (pour un tiers)

But : brancher UIA dans la conférence sans refaire l'appli. La case « UIA (locale) » existe déjà dans « Mes comptes », **vide**.
Deux modes : **local** (UIA tourne sur la même machine, `http://127.0.0.1:PORT`) ou **bot distant** (`https://…`).

## Ce qu'UIA doit exposer (HTTP/JSON, rien de payant)
| Appel | Corps | Réponse |
|---|---|---|
| `GET {base}/v1/etat` | — | `{"ok":true,"nom":"UIA","version":"…"}` |
| `POST {base}/v1/message` | `{"id":"b12","texte":"…","ts_paris":"2026-12-02T14:03:11+01:00","conference":{"titre":"…","tour":1}}` | `{"ok":true,"reponse":"…"}` ou `{"ok":false,"code":"…","message":"…"}` |

- `reponse` = le texte exact d'UIA, rendu tel quel à l'utilisateur (jamais modifié par l'appli).
- Chaque message sortant a déjà été **validé par l'utilisateur** dans l'appli ; UIA n'a pas à redemander.
- CORS : l'appli est une page web (`http://127.0.0.1:PORT`, `moz-extension://…` sur Firefox Android) → UIA doit répondre aux requêtes OPTIONS et renvoyer `Access-Control-Allow-Origin` pour ces origines et `Access-Control-Allow-Headers: Content-Type, Authorization` (voir `uia_exemple_serveur.py`).
- Authentification éventuelle : `Authorization: Bearer <jeton>`. Le jeton est tapé dans « Mes comptes » et **gardé en mémoire de session seulement** (jamais stocké, jamais dans le journal).
- Mode distant : `https://` obligatoire ; mode local : adresse en 127.0.0.1 / localhost seulement (contrôlé par l'appli).

## Pour tester sans UIA
`python3 uia/uia_exemple_serveur.py --port 8780` puis, dans « Mes comptes », UIA : mode local, adresse `http://127.0.0.1:8780`, « Tester ».

## Autres façons de se brancher (si HTTP ne convient pas)
- Le pont MCP existant (`mcp_pont.py`, voir `docs/PONT-UIA-MCP.md`) reste valable pour l'**historique** (Cortex), pas pour la conférence en direct.
- Un exécutable en ligne de commande peut être enveloppé par un mini-serveur HTTP de 20 lignes (c'est ce que fait l'exemple).

## Questions ouvertes pour un tiers
1. UIA parle-t-elle déjà HTTP ? Quel port, quelle mémoire gardée entre deux messages (un fil par conférence ?) ?
2. Le bot distant sera-t-il sur sa machine ou sur un serveur ? Authentification souhaitée ?
3. Veut-il recevoir `conference.tour` et l'historique des tours, ou seulement le texte ?

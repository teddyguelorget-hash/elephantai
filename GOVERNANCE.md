<!-- SPDX-License-Identifier: AGPL-3.0-only — Copyright (c) 2025-2026 Teddy Guelorget -->
# Gouvernance d'elephantAI

## Aujourd'hui (v4)
- **Mainteneur unique** : Teddy Guelorget (compte GitHub `teddyguelorget-hash`). Il décide des versions, des licences et de ce qui est publié.
- **Ce qui est ouvert** : issues (bogues, idées, questions), discussions, signalements de sécurité privés (`SECURITY.md`), réutilisation du code sous AGPL-3.0-only, implémentations tierces du format (`docs/FORMAT-CORTEX.md`).
- **Ce qui est fermé pour l'instant** : les contributions de **code** extérieures, tant que le contrat de contribution (`CLA.md`) n'a pas été relu par un juriste (voir `CONTRIBUTING.md`).

## Périmètre : ce qui est le cœur et ce qui ne l'est pas
- **Cœur (engagement de stabilité)** : formats (pivot `.jsonl`, base SQLite, conteneur chiffré), import d'exports officiels, recherche locale, pont MCP en lecture seule.
- **Accessoire (peut changer ou disparaître)** : module conférence multi-IA et extension de navigateur (expérimentaux, coupés par défaut), serveur PC, emballages Android/Windows.

## Continuité (si le mainteneur n'est plus disponible)
- Tout ce qu'il faut pour **reconstruire, vérifier et faire évoluer** le projet est dans le dépôt : formats spécifiés avec vecteurs de test, tests automatiques, CI, archive web reproductible, procédure de construction.
- Le code est sous AGPL-3.0-only : n'importe qui peut reprendre le projet sous un autre nom (le nom et le logo « elephantAI » restent réservés, voir `NOTICE`).
- Les archives Zenodo (DOI concept `10.5281/zenodo.24766175`) gardent chaque version publiée, même si le dépôt GitHub disparaît.
- **Une personne de confiance est désignée** par le mainteneur pour la continuité du projet (son identité n'est pas publiée).

## Ouverture par paliers
Les contributions de code s'ouvriront par étapes, chacune déclenchée par un critère vérifiable :

| Palier | Ce qui s'ouvre | Condition |
|---|---|---|
| 0 (aujourd'hui) | issues, discussions, signalements de sécurité, implémentations tierces du format | — |
| 1 | petites contributions (docs, traductions, exemples d'exports **fictifs**) | `CLA.md` relu par un juriste ; une relecture juridique est recommandée avant toute signature |
| 2 | contributions de code sur le cœur | palier 1 + tests de fidélité d'import publics (corpus anonymisé, `outils/anonymiser_export.py`) + CI verte |
| 3 | co-maintenance | une seconde personne avec droit de publication, désignée par écrit |

**Qui décide** : le mainteneur. **Quand** : à chaque version (annoncé dans le `CHANGELOG.md`). **Règle** : un palier ne s'ouvre que si sa condition est remplie et publiée.

## Décisions
Les décisions importantes (licence, format, retrait d'un module) sont annoncées dans le `CHANGELOG.md` et, si elles touchent les utilisateurs, dans une issue publique avant d'être appliquées.

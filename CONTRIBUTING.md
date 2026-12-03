# Contribuer à elephantAI

Merci de ton intérêt ! Voir aussi [`GOVERNANCE.md`](GOVERNANCE.md).

## Ce qui est ouvert dès maintenant
- **Issues** : bogues, idées, questions, formats d'export qui ne passent plus (joins un exemple **fictif** ou anonymisé, jamais une vraie conversation).
- **Discussions** : usages, ergonomie, traductions.
- **Sécurité** : en privé, voir [`SECURITY.md`](SECURITY.md).
- **Implémentations tierces** du format Cortex : [`docs/FORMAT-CORTEX.md`](docs/FORMAT-CORTEX.md) et ses vecteurs de test.

## Contributions de code (pull requests)
1. **Lis [`CLA.md`](CLA.md)** — c'est un projet de texte en cours de relecture juridique. **Les contributions de code extérieures ne sont pas encore acceptées** tant qu'il n'est pas finalisé. Une PR ouverte avant sera lue comme une suggestion, pas fusionnée.
2. Aucune donnée personnelle, aucun secret, aucune vraie conversation dans tes exemples ou tes tests (utilise des données fictives).
3. Tests sans navigateur : `node tests/v4/test-import-aide.mjs`, `node tests/v4/test-securite.mjs`, `node tests/v4/test-v403.mjs` (ils tournent aussi dans la CI GitHub). Suite complète : `tests/lancer-tous-les-tests.sh` après `outils/installer_banc_tests.sh`. Ajoute un test pour tout changement de comportement.
4. Tout nouvel appel réseau doit être déclaré et justifié dans l'inventaire de `tests/v4/test-securite.mjs` (sinon le test échoue : c'est voulu).
5. Chaque fichier source porte l'en-tête `SPDX-License-Identifier: AGPL-3.0-only` ; garde-le sur les fichiers que tu crées.
6. Ne copie pas de code sous licence incompatible avec l'AGPL ; indique la source et la licence de tout code repris.

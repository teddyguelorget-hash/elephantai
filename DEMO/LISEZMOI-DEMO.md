# Base de démonstration (100 % fictive)
`cortex-demo/` contient une base d'essai de **4 conversations d'exemple** (12 messages, étiquetées `[EXEMPLE FICTIF]`), générée par `outils/fabriquer_cortex_demo.py` (`./construire.sh demo`) à partir de `tests/data/`.
- Phrase de démo : voir `cortex-demo/PHRASE-DEMO.txt` — elle est **publique et sans valeur** ; ne la réutilise jamais pour une vraie base.
- Usage : lance l'appli, « Mettre à jour / importer Cortex » (écran d'accueil), choisis `cortex.sqlite.gz.enc` (+ `manifeste.json`), tape la phrase de démo, puis cherche par exemple « pain perdu ».
- Régénérer : `./construire.sh demo` (sel aléatoire : le fichier change à chaque génération, c'est normal).
- Pour créer TA base : dans l'appli, « Créer ou compléter ma base » (le bouton « ? » explique tout). Ne mets jamais une vraie base dans ce dossier : le scanner de secrets vérifie que les `.enc` de `DEMO/` s'ouvrent avec la phrase de démo.

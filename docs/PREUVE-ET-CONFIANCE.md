# Preuve et chaîne de confiance

Ce texte précise ce que les publications actuelles (GitHub et Zenodo) permettent — et ne permettent pas — d'établir. Il ne promet aucun palier futur.

## Ce que le DOI Zenodo prouve

Le dépôt Zenodo porte :

- un **DOI par version** : [10.5281/zenodo.24767700](https://doi.org/10.5281/zenodo.24767700) pour la [v4.0.2](https://zenodo.org/records/24767700), [10.5281/zenodo.24766176](https://doi.org/10.5281/zenodo.24766176) pour la [v4.0.1](https://zenodo.org/records/24766176) ;
- le **DOI concept** (« toutes les versions », à citer de préférence) [10.5281/zenodo.24766175](https://doi.org/10.5281/zenodo.24766175).

Chaque DOI de version atteste le **contenu** et la **date de dépôt** de l'archive source déposée pour cette version (le zip source du tag, tel qu'enregistré par Zenodo). Il ne prouve pas, à lui seul, la **titularité** (qui est l'auteur, qui détient les droits). Il ne prouve pas non plus l'authenticité des binaires : **les binaires ne sont pas archivés sur Zenodo**. Cette archive ne contient que le zip source.

## Binaires et source

Les binaires officiels (APK release, exécutables Linux et Windows, paquet `.deb`, archive web) ont été publiés avec la release [v4.0.0](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.0) et repris à l'identique dans la [v4.0.1](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.1) (mêmes empreintes SHA-256). La v4.0.1 n'apporte aucun changement fonctionnel : elle sert à l'archivage Zenodo. Seuls le numéro de version, le CHANGELOG, `CITATION.cff` et le zip source diffèrent.

La v4.0.2 (accueil replié « J'ai déjà une sauvegarde Cortex ») a des binaires **reconstruits** depuis le tag `v4.0.2`, publiés dans la [release v4.0.2](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.2) ; l'APK est signée avec la même clé.

C'est documenté dans les releases, mais **sans build reproductible, rien ne prouve que ces binaires correspondent au source** archivé. Un build reproductible est le palier suivant ; il n'est pas en place aujourd'hui.

## Où sont publiées les empreintes

Les sommes SHA-256, la clé publique GPG et l'empreinte du certificat APK figurent dans chaque release, **à côté des binaires**. C'est insuffisant comme seule ancre : qui pourrait remplacer les binaires d'une release pourrait aussi remplacer le `SHA256SUMS.txt` et la clé jointe.

Un canal séparé est donc le [README sur `main`](../README.md#vérifier-les-fichiers), qui recopie :

- l'empreinte complète de la clé GPG des tags (`B3DB52DE44A55E785E5EA3DF789DBDEB1984F06D`) ;
- l'empreinte SHA-256 du certificat de l'APK officiel ;
- le contenu de `SHA256SUMS.txt`, après retéléchargement et recalcul des fichiers publiés.

Les commandes de vérification (`git tag -v` / `gpg --verify`, `sha256sum -c`, `apksigner verify --print-certs`) sont dans ce même README. Détails de la clé APK : [`ANDROID-CLE-DE-SIGNATURE.md`](ANDROID-CLE-DE-SIGNATURE.md).

D'autres canaux (clé GPG ajoutée au profil GitHub pour le badge « Verified », publication sur [keys.openpgp.org](https://keys.openpgp.org), mention dans la description Zenodo) renforcent encore l'ancrage quand ils sont en place ; leur état n'est pas garanti par ce fichier.

## Depuis 4.0.3 : archive web reproductible
L'archive de l'application web (`web/` + licences) se reconstruit **bit à bit** depuis un tag : `python3 outils/construire_web_reproductible.py` (méthode et limites : [`CONSTRUIRE-ET-VERIFIER.md`](CONSTRUIRE-ET-VERIFIER.md)). L'APK et les exécutables Windows/Linux ne le sont pas encore : pour eux, la preuve reste la signature et les empreintes publiées.

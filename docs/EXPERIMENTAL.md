# Module expérimental : conférence multi-IA

La **conférence multi-IA** (fichiers `web/conference.js`, `web/conference.css`, `extension/`, ponts associés) est un module **expérimental**, **désactivé par défaut**, et, depuis la 4.0.4, **absent des binaires officiels** (APK, Linux, Windows).

## Binaires officiels : sans ce module (4.0.4)

`outils/edition_sans_conference.py` retire le module d'une copie du dossier `web/` au moment de construire (fichiers `conference.js`, `conference.css`, `comptes.js`, `journal.js`, `pont.js`, `sites.js`, `trompe.js`, `uia-adapter.js`) et le remplace par `sans-conference.js` (remplaçants vides). `windows/build.sh` et `android/construire-apk.sh` l'appliquent par défaut ; le serveur PC répond alors 404 sur `/api/journal` et `/api/relais/*`. Pour construire un binaire AVEC le module : `EAI_AVEC_CONFERENCE=1`. Testé par `tests/v4/test-v404.mjs`.

## But

Interpeller les développeurs de modèles de langage : un utilisateur devrait pouvoir, sous son seul contrôle, faire dialoguer les IA dont il est déjà client.

## Avertissement

Les conditions d'utilisation de plusieurs services interdisent l'accès automatisé ou l'extraction programmatique de leurs réponses (par exemple OpenAI/ChatGPT, Anthropic/Claude, xAI/Grok et Mistral/Le Chat). Activer ce module peut valoir à l'utilisateur une restriction ou une suspension de **son** compte chez eux. Il l'utilise sous sa seule responsabilité.

L'import d'exports officiels et le copier-coller ne posent pas ce problème : c'est le mode conseillé.

## Statut

Rien ne part sans un clic de validation de l'utilisateur. Ce module n'est pas un engagement de compatibilité, ni une invitation à contourner les protections des sites.

## Avant toute réactivation dans un binaire officiel
- **Validation dans l'interface de l'extension elle-même** : aujourd'hui le drapeau `geste` (« ce clic vient de l'utilisateur ») est transmis par la page ; une page compromise pourrait le poser. La validation doit être faite dans une fenêtre de l'extension (popup), que la page ne peut pas piloter.
- Relecture des conditions d'utilisation de chaque service ciblé, et avertissement affiché à chaque activation.

## Réseau

L'appli elle-même n'ouvre aucune connexion vers les sites d'IA : les pages sont ouvertes dans le navigateur de l'utilisateur et l'extension agit sur la page déjà ouverte, après validation. L'adaptateur UIA (`web/uia-adapter.js`) ne fonctionne qu'en **mode local** (`http://127.0.0.1:PORT`) avec la CSP publiée : le mode « bot distant » (`https://…`) est bloqué par `connect-src`. Pour l'activer dans TA copie, ajoute l'origine exacte de ton bot à `connect-src` dans `web/index.html` et à l'inventaire de `tests/v4/test-securite.mjs`.

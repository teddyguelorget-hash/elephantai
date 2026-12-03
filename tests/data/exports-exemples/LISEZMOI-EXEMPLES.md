# Exports d'exemple (TOUS FICTIFS)

Fichiers synthétiques, écrits à la main pour les tests de l'importateur (`tests/v4/test-import-aide.mjs`). Aucune vraie conversation.
Les structures imitent les exports officiels tels que décrits publiquement ; **date de dernière vérification des procédures/formats : 3 décembre 2026**.

| Fichier | Imite | Format documenté par l'éditeur ? |
|---|---|---|
| chatgpt-conversations.json | ChatGPT → Paramètres → Contrôle des données → Exporter (conversations.json, arbre « mapping ») | oui (fichier connu, structure non contractuelle) |
| claude-conversations.json | Claude → Paramètres → Confidentialité → Exporter (conversations.json, chat_messages) | partiellement |
| grok-prod-grok-backend.json | accounts.x.ai/data (prod-grok-backend.json, conversation + responses) | non (structure observée) |
| grok-format-messages.json | variante « messages role/content » décrite par des guides tiers | non |
| deepseek-conversations.json | chat.deepseek.com → Paramètres → Données → Exporter (mapping + fragments REQUEST/RESPONSE/THINK) | non |
| gemini-takeout-MonActivite.json / .html | Google Takeout → Mon activité → Applications Gemini (JSON et HTML, FR et EN) | partiellement |
| copilot-activite.csv / -variante.csv | Tableau de bord confidentialité Microsoft → Copilot → Exporter (CSV ; colonnes réelles non documentées : deux variantes testées) | non |
| perplexity-conversations.json | perplexity.ai/account/details → Export my data (JSON non documenté : lecture générique) | non |
| mistral-export.json | admin.mistral.ai/account/export (format non documenté : lecture générique) | non |
| collage-conversation.txt | copier-coller manuel (« Vous : » / « IA : ») | — |

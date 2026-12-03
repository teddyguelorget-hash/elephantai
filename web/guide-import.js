// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v4 — GUIDE D'IMPORT : comment récupérer SOI-MÊME l'historique de chaque IA (export officiel ou copier-coller),
// puis le déposer dans l'appli. Procédures relevées sur les pages d'aide officielles le 3 décembre 2026 : les menus changent
// souvent, l'appli ne se connecte jamais à ces sites et n'automatise rien (pas de robot, pas de contournement).
"use strict";
const EAI_GUIDE = [
  { id: "gemini", label: "Gemini (Google Takeout)", officiel: true, delai: "de quelques minutes à quelques jours (e-mail de Google)",
    etapes: ["Ouvre takeout.google.com avec ton compte Google.", "Touche « Tout désélectionner ».", "Coche seulement « Mon activité » (My Activity).",
      "Touche « Toutes les données d'activité incluses » → « Tout désélectionner » → coche « Applications Gemini » (Gemini Apps) → OK.",
      "Facultatif mais conseillé : « Plusieurs formats » → Activité : choisis JSON (le HTML marche aussi).",
      "Étape suivante → « Envoyer le lien de téléchargement par e-mail », export unique, .zip → « Créer une exportation ».",
      "Quand l'e-mail arrive, télécharge le .zip (le lien expire au bout de quelques jours)."],
    fichier: "takeout-….zip (contient Takeout/Mon activité/Applications Gemini/MonActivité.json ou .html)", deposer: "Dépose le .zip tel quel, sans le décompresser.",
    limites: "Takeout enregistre les questions et les réponses de l'activité Gemini, regroupées par jour. Si l'activité Gemini est désactivée, il n'y a rien à exporter." },
  { id: "chatgpt", label: "ChatGPT (OpenAI)", officiel: true, delai: "quelques minutes à quelques heures (e-mail)",
    etapes: ["Sur chatgpt.com : ta photo de profil → Paramètres.", "Contrôle des données (Data controls) → « Exporter les données » → Confirmer.",
      "Ouvre l'e-mail d'OpenAI et télécharge le .zip (lien valable 24 h environ)."],
    fichier: "….zip contenant conversations.json et chat.html", deposer: "Dépose le .zip entier (ou seulement conversations.json).",
    limites: "Un compte partagé exporte tout le compte : ne dépose que ce qui t'appartient." },
  { id: "claude", label: "Claude (Anthropic)", officiel: true, delai: "quelques minutes à quelques heures (e-mail)",
    etapes: ["Sur claude.ai : tes initiales en bas à gauche → Paramètres.", "Confidentialité (Privacy) → « Exporter les données ».", "Télécharge le .zip depuis l'e-mail reçu."],
    fichier: "….zip contenant conversations.json", deposer: "Dépose le .zip entier ou conversations.json.", limites: "L'export se fait depuis le site web ou l'appli de bureau, pas depuis l'appli mobile." },
  { id: "grok", label: "Grok (xAI)", officiel: true, delai: "quelques minutes (parfois plus)",
    etapes: ["Ouvre accounts.x.ai/data (ou grok.com → Paramètres → Contrôle des données).", "« Download account data » → Download.", "Télécharge le .zip quand il est prêt."],
    fichier: "….zip contenant prod-grok-backend.json", deposer: "Dépose le .zip entier.",
    limites: "Les conversations avec Grok à l'intérieur de l'appli X ne sont pas dans cet export (elles sont dans l'archive de ton compte X) : copier-coller si besoin." },
  { id: "mistral", label: "Le Chat (Mistral AI)", officiel: true, delai: "immédiat",
    etapes: ["Connecte-toi, puis ouvre admin.mistral.ai/account/export.", "Choisis le compte qui contient tes conversations → Export.", "Garde le fichier téléchargé."],
    fichier: "fichier JSON ou .zip (format non documenté par Mistral)", deposer: "Dépose le fichier : l'appli le lit en mode « générique ». S'il n'est pas reconnu, copie-colle tes conversations importantes.",
    limites: "Mistral ne documente pas le format : la lecture automatique est au mieux, sans garantie." },
  { id: "perplexity", label: "Perplexity", officiel: true, delai: "e-mail avec un lien valable 5 jours",
    etapes: ["Sur perplexity.ai (site web) : ouvre perplexity.ai/account/details.", "« Export my data » (Exporter mes données) → confirme.", "Télécharge le .zip depuis l'e-mail.",
      "Pour une seule discussion : bouton ⋯ de la discussion → Exporter en Markdown, puis dépose le .md."],
    fichier: "….zip contenant conversations-….json (et un tableur de compte, ignoré)", deposer: "Dépose le .zip entier (ou un .md exporté).", limites: "Format non documenté publiquement : lecture « générique »." },
  { id: "copilot", label: "Microsoft Copilot", officiel: true, delai: "immédiat",
    etapes: ["Connecte-toi au tableau de bord de confidentialité Microsoft (account.microsoft.com/privacy) avec ton compte personnel.",
      "Confidentialité → Copilot → « Historique d'activité de l'application Copilot » → Applications Copilot.", "« Exporter tout l'historique d'activité » : un fichier CSV est téléchargé."],
    fichier: "fichier .csv", deposer: "Dépose le .csv.", limites: "Seulement pour un compte Microsoft personnel (pas les comptes travail/école). Copilot garde environ 18 mois d'historique." },
  { id: "deepseek", label: "DeepSeek", officiel: true, delai: "variable ; lien valable 7 jours",
    etapes: ["Sur le site web chat.deepseek.com (pas dans l'appli mobile) : ton profil → Paramètres.", "Onglet Données (Data) → « Exporter les données » → Exporter.", "Télécharge l'archive quand elle est prête."],
    fichier: "….zip ou conversations.json", deposer: "Dépose le .zip ou le .json.", limites: "Une conversation supprimée chez DeepSeek ne peut plus être exportée." },
  { id: "autre", label: "Autre IA, ou pas d'export officiel", officiel: false, delai: "immédiat",
    etapes: ["Ouvre la conversation sur le site ou l'appli de l'IA.", "Sélectionne tout le texte (ou utilise le bouton « Copier » de chaque réponse).",
      "Dans elephantAI : Importer → « Coller une conversation », choisis l'IA, colle, puis « Ajouter ».",
      "Astuce : écris « Vous : » avant tes messages et « IA : » avant les réponses pour qu'elles soient séparées (sinon tout est gardé en un seul bloc)."],
    fichier: "aucun : texte collé, ou .txt / .md / .html enregistré", deposer: "Colle le texte, ou dépose le fichier .txt / .md / .html.",
    limites: "Le copier-coller est manuel, une conversation à la fois : c'est voulu (aucun robot sur les sites)." },
];
const GuideImport = (() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function carte(g) {
    return `<details class="carte guide" id="guide-${esc(g.id)}"><summary><b>${esc(g.label)}</b> <span class="meta">${g.officiel ? "export officiel" : "copier-coller"} · ${esc(g.delai)}</span></summary>
      <ol>${g.etapes.map((e) => `<li>${esc(e)}</li>`).join("")}</ol>
      <p class="meta"><b>Fichier reçu :</b> ${esc(g.fichier)}<br><b>Dans elephantAI :</b> ${esc(g.deposer)}<br><b>Limites :</b> ${esc(g.limites)}</p></details>`;
  }
  function rendre() {
    return `<div class="carte"><h2>Guide d'import — remplir ta base</h2>
      <p>1) Demande l'export de chaque IA (étapes ci-dessous). 2) Reviens ici : <b>Importer</b> → dépose les fichiers reçus (.zip, .json, .csv, .html, .txt, .md) ou colle une conversation. 3) Cherche.</p>
      <p class="meta" id="gCortex">(Pas besoin de fichier Cortex pour commencer. Une Cortex, c'est la <b>sauvegarde chiffrée de ta base</b> : tout ton historique d'IA réuni dans un seul fichier, <code>cortex.sqlite.gz.enc</code>, protégé par ta phrase de passe. Tu n'en as pas au début : tu crées ta base avec « Créer ou compléter ma base », puis l'appli te fabrique ta Cortex quand tu touches « Exporter ma base chiffrée » dans Réglages. Elle sert à retrouver ta base sur un autre appareil ou après une réinstallation.)</p>
      <p class="meta">elephantAI ne se connecte jamais à ces sites et n'automatise rien : c'est toi qui demandes l'export, avec ton compte. Les menus des sites changent souvent ; en cas de doute, la page d'aide officielle de l'IA fait foi.</p>
      <p><button type="button" id="gAllerImport">Importer mes fichiers maintenant</button></p></div>` + EAI_GUIDE.map(carte).join("");
  }
  return { rendre, carte, liste: EAI_GUIDE };
})();
if (typeof module !== "undefined") module.exports = { EAI_GUIDE, GuideImport };

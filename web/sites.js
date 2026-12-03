// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2025-2026 Teddy Guelorget
// elephantAI v3.0 — registre des sites d'IA (sélecteurs). Partagé par l'appli (web/) et l'extension (content scripts).
// ⚠ Ces sélecteurs sont des meilleurs efforts : AUCUN n'a été testé sur le vrai site (seulement sur de fausses pages locales).
// Les sites changent leur page sans prévenir : un sélecteur qui casse se corrige ici (ou dans « Ajouter une IA » pour une IA perso).
// Inspiration (idées de sélecteurs, aucun code copié) : Multi-AI Chat (TED-H-com, MIT), parallel-ai-extension (ParkerCai, MIT),
// omni-chat (asmrayat, MIT), Ask-AI-Together (Junyu06, MIT). 10x-chat : aucune licence trouvée → non repris. Voir THIRD-PARTY-NOTICES.md.
(function (g) {
  "use strict";
  const COMMUN = {
    url_connexion: ["/login", "/signin", "/sign-in", "/sign_in", "/auth/", "accounts.google.com", "login.microsoftonline.com", "login.live.com", "/log-in"],
    limite_texte: ["limit reached", "reached your limit", "rate limit", "too many requests", "usage limit", "message limit", "limite atteinte",
      "limite de messages", "limite d'utilisation", "trop de requêtes", "vous avez atteint", "quota exceeded", "upgrade to continue", "come back later", "reviens plus tard", "revenez plus tard"],
    stable_ms: 2500, delai_max_ms: 240000, envoi_confirme_ms: 9000,
  };
  const SITES = [
    { id: "gemini", label: "Gemini", cortexIa: ["gemini"], url: "https://gemini.google.com/app", hosts: ["gemini.google.com"], connexion_google: true,
      input: ['rich-textarea .ql-editor[contenteditable="true"]', 'rich-textarea [contenteditable="true"]', 'div.ql-editor[contenteditable="true"]'],
      send: ['button[aria-label="Send message"]', 'button[aria-label="Envoyer le message"]', "button.send-button", 'button[data-mat-icon-name="send"]'],
      stop: ['button[aria-label="Stop response"]', 'button[aria-label="Arrêter la réponse"]', "button.stop"],
      busy: [".response-streaming", '[data-test-id="response-loading"]'],
      response: ["model-response message-content", ".model-response-text", ".message-content[data-message-id]"],
      loggedOut: ['a[href*="accounts.google.com/ServiceLogin"]', 'a[href*="accounts.google.com/signin"]'] },
    { id: "grok", label: "Grok", cortexIa: ["grok"], url: "https://grok.com/", hosts: ["grok.com"],
      input: ['[data-testid="chat-input"] textarea', 'textarea[aria-label="Ask Grok anything"]', '[data-testid="chat-input"] .ProseMirror[contenteditable="true"]', '.ProseMirror[contenteditable="true"]', "textarea"],
      send: ['button[data-testid="chat-submit"]', 'button[aria-label="Submit"]', 'button[type="submit"]'],
      stop: ['button[data-testid="chat-stop"]', 'button[aria-label="Stop"]', 'button[aria-label="Stop generating"]'],
      response: ['[data-testid="assistant-message"] .response-content-markdown', '[data-testid="assistant-message"]', ".message-bubble.assistant"],
      loggedOut: ['[data-testid="anon-paywall-sign-up-card"]'] },
    { id: "mistral", label: "Mistral (Le Chat)", cortexIa: ["mistral"], url: "https://chat.mistral.ai/chat", hosts: ["chat.mistral.ai"],
      input: ['div.ProseMirror[contenteditable="true"]', 'textarea[placeholder]', "textarea"],
      send: ['button[aria-label="Send question"]', 'button[aria-label="Send"]', 'button[type="submit"]'],
      stop: ['button[aria-label="Stop"]', 'button[aria-label="Stop generating"]'],
      response: ['[data-message-part-type="answer"]', '[data-testid="assistant-message"]', ".prose"],
      loggedOut: ['a[href*="/login"]', 'button[data-testid="login-button"]'] },
    { id: "claude", label: "Claude", cortexIa: ["claude"], url: "https://claude.ai/new", hosts: ["claude.ai"], connexion_email: true,
      input: ['.ProseMirror[contenteditable="true"]', '[contenteditable="true"].ProseMirror', 'fieldset div[contenteditable="true"]'],
      send: ['button[aria-label="Send message"]', 'button[aria-label="Send Message"]', 'button[aria-label="Send"]'],
      stop: ['button[aria-label="Stop response"]', 'button[aria-label="Stop Response"]', 'button[aria-label="Stop"]'],
      busy: ['[data-is-streaming="true"]'],
      response: ['[data-testid="assistant-message"]', "div.font-claude-response", "[data-is-streaming] .font-claude-response"],
      loggedOut: ['a[href*="/login"]', 'button[data-testid="login-button"]'] },
    { id: "chatgpt", label: "ChatGPT", cortexIa: ["chatgpt"], url: "https://chatgpt.com/", hosts: ["chatgpt.com", "chat.openai.com"],
      input: ["#prompt-textarea", '.ProseMirror[contenteditable="true"]', "textarea"],
      send: ['[data-testid="send-button"]', 'button[data-testid*="composer-send"]', 'button[aria-label="Send prompt"]', 'button[aria-label="Send"]'],
      stop: ['[data-testid="stop-button"]', 'button[aria-label="Stop streaming"]', 'button[aria-label="Stop generating"]'],
      response: ['[data-message-author-role="assistant"] .markdown', '[data-message-author-role="assistant"]', '[data-testid="assistant-message"]'],
      loggedOut: ['[data-testid="login-button"]', '[data-testid="signup-button"]'] },
    { id: "deepseek", label: "DeepSeek", cortexIa: ["deepseek"], url: "https://chat.deepseek.com/", hosts: ["chat.deepseek.com"],
      input: ["textarea#chat-input", "textarea[placeholder]", "textarea"], send: ['div[role="button"][aria-disabled="false"]', 'button[type="submit"]'],
      stop: ['div[role="button"][aria-label*="Stop"]', 'button[aria-label*="Stop"]'], response: [".ds-markdown", ".ds-message .ds-markdown"],
      loggedOut: ['a[href*="/sign_in"]'], submit: "enter" },
    { id: "perplexity", label: "Perplexity", cortexIa: ["perplexity"], url: "https://www.perplexity.ai/", hosts: ["www.perplexity.ai", "perplexity.ai"], connexion_email: true,
      input: ["#ask-input", 'div[contenteditable="true"][role="textbox"]', 'textarea[placeholder]', "textarea"],
      send: ['button[aria-label="Submit"]', 'button[data-testid="submit-button"]', 'button[type="submit"]'], stop: ['button[aria-label="Stop"]'],
      response: ['div[id^="markdown-content"]', ".prose"], loggedOut: ['button[data-testid="sidebar-login"]', 'a[href*="/login"]'] },
    { id: "copilot", label: "Copilot", cortexIa: ["copilot"], url: "https://copilot.microsoft.com/", hosts: ["copilot.microsoft.com"],
      input: ["textarea#userInput", 'textarea[data-testid="composer-input"]', "textarea"],
      send: ['button[data-testid="submit-button"]', 'button[aria-label="Submit message"]', 'button[aria-label="Envoyer"]'], stop: ['button[aria-label="Stop Responding"]', 'button[aria-label="Stop"]'],
      response: ['[data-content="ai-message"]', '[data-testid="ai-message"]', 'div[data-testid="message-ai"]'], loggedOut: ['button[data-testid="sign-in-button"]'] },
  ];
  for (const s of SITES) { s.matches = s.hosts.map((h) => "https://" + h + "/*"); }
  // UIA : pas de page web, un adaptateur (voir web/uia-adapter.js). Case prête et vide.
  const UIA = { id: "uia", label: "UIA (locale)", cortexIa: ["uia"], transport: "uia", url: "", hosts: [] };
  function pourHote(hote) { return SITES.find((s) => s.hosts.includes(hote)) || null; }
  function complet(s) { return Object.assign({}, COMMUN, { input: [], send: [], stop: [], busy: [], response: [], loggedOut: [], user: [] }, s); }
  g.EAI_SITES = { COMMUN, SITES, UIA, pourHote, complet };
})(typeof globalThis !== "undefined" ? globalThis : this);

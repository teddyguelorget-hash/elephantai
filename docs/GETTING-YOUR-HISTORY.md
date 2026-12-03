<!-- SPDX-License-Identifier: AGPL-3.0-only — Copyright (c) 2025-2026 Teddy Guelorget -->
# Getting your history

How to extract your AI conversations **before** dropping them into elephantAI. Site menus change often: the paths below were checked on 3 December 2026; if in doubt, the service's own help page is authoritative. The in-app **import guide** (offline) covers the same steps, more briefly.

elephantAI **never connects** to AI sites, never reads cookies, and never automates a browser. You request the export, or you copy the text. An external assistant (see below) can help; the app itself only sees the files you drop in, or the text you paste.

Official exports are **in the clear**: keep them out of a shared folder, ideally on an offline USB drive. Never give a password, a login code, or your elephantAI passphrase to a tool. A walkthrough for getting help organising the files: [`TUTO-ASSISTANT-IA.md`](TUTO-ASSISTANT-IA.md) (French).

## 1. Google Takeout (Gemini / Bard)

Gemini history is not exported from gemini.google.com: it goes through **Google Takeout**, the "My Activity" product.

### One account, one archive

Takeout is **tied to the Google account you are signed into**. If you have several accounts (personal, work, another Gmail…), you run **one export per account**: sign out, sign into the other account, request a new export. There is no single archive that gathers all of your Google accounts.

For each account:

1. Open [takeout.google.com](https://takeout.google.com) with **that** account.
2. "Deselect all", then tick only **My Activity**.
3. "All activity data included" → deselect all → tick **Gemini Apps** → OK.
4. Optional but recommended: "Multiple formats" → Activity: choose **JSON** (HTML works too).
5. Next step → send the download link by e-mail, one-off export, `.zip` → "Create export".
6. When the e-mail arrives, download the `.zip` (the link expires after a few days) and drop it **as is** into elephantAI, without unzipping it.

File read: `Takeout/My Activity/Gemini Apps/MyActivity.json` (or `.html`; French Takeout uses `Mon activité` / `MonActivité`). If Gemini activity is turned off on that account, the archive has nothing useful.

If Google splits a large Takeout into several **complete** `.zip` files, drop each archive: the importer reads them one after another. It does not reassemble a multi-volume zip (`.z01`, `.z02`, and so on).

### What the app does with it

Takeout does not keep the "one thread = one conversation" split. elephantAI groups Gemini activity **by day**, into a conversation `Gemini — YYYY-MM-DD` (internal id `takeout-YYYY-MM-DD`). JSON is more precise about the time; HTML can be off by one hour around daylight-saving changes.

### Several archives: one base, or separate bases?

The app has **no named "collections"**. A device has one active base. You can drop several files at once, or add more later ("Create or complete my base"): everything goes into **that** base, and each AI then appears in the "By AI" filters.

- **Everything in one base** (the simple case): drop the Takeout archives from your different accounts, plus your other exports, into the same base. You can search it all at once. **Important limit**: a Gemini day's identifier does not carry the account name. Two Takeout archives from two accounts, imported into the same base, **merge the same calendar day** into a single "Gemini — date" conversation (word-for-word identical messages are skipped; the others are appended). There is no "account A / account B" label.
- **Keeping accounts separate**: one **Cortex per account**. Create a base, import only that account's archive, export it (Settings → "Export my encrypted base"), then create a new base for the other account. To reopen one or the other: "I already have a Cortex backup". "Revert to the previous base" keeps **only one** older base on the device: without a Cortex file set aside, a third replacement loses the first.

ChatGPT, Claude, and similar exports from different accounts collide far less often (each conversation usually has a unique id), but they have **no account label either**: everything appears under the same AI filter.

## 2. Official exports, service by service

Request the export **while signed into your account**, on the service's site, then drop the file you receive. A shared account exports the whole account: only drop what is yours.

| Service | Official export? | Where to request it | File elephantAI recognises | Imported as |
|---|---|---|---|---|
| Gemini | Yes, via Takeout | takeout.google.com → My Activity → Gemini Apps | the Takeout `.zip`, or `MyActivity.json` / `.html` | Gemini, **one conversation per day** |
| ChatGPT (OpenAI) | Yes | chatgpt.com → Settings → Data controls → Export | the `.zip` (or just `conversations.json`) | ChatGPT, one conversation per id; branches (regenerated answers, edited questions) go into a linked "↳ alternative branches" conversation |
| Claude (Anthropic) | Yes | claude.ai → Settings → Privacy → Export (website or desktop app, **not** the mobile app) | the `.zip` or `conversations.json` | Claude, one conversation per id |
| Grok (xAI) | Yes, for grok.com / accounts.x.ai | accounts.x.ai/data (or grok.com → Settings → Data controls) → Download account data | the `.zip` containing `prod-grok-backend.json` | Grok, one conversation per id |
| DeepSeek | Yes | chat.deepseek.com (website, **not** the mobile app) → Settings → Data → Export | the `.zip` or `conversations.json` | DeepSeek, one conversation per id; alternative branches kept separately (since 4.0.4); internal reasoning ("THINK") is not imported |
| Mistral (Le Chat) | Yes | admin.mistral.ai/account/export | the JSON or `.zip` you receive | Le Chat (Mistral), **generic reader**: Mistral does not document the format, no guarantee |
| Perplexity | Yes | perplexity.ai/account/details → Export my data (or a thread's ⋯ → Markdown) | the `.zip` (`conversations-….json`) or a `.md` file | Perplexity, **generic reader** (undocumented format); an account spreadsheet, if attached, is ignored |
| Copilot (Microsoft) | Yes, **personal** account only | account.microsoft.com/privacy → Copilot → export activity history | the `.csv` | Copilot; about 18 months of history on Microsoft's side; **not** work / school accounts |
| Other AI, or an incomplete export | Often no | — | pasted text, `.txt`, `.md`, saved `.html` | the AI you choose, or "Other" |

Useful details:

- **Grok inside the X app**: those conversations are **not** in the accounts.x.ai export (they live in the X account archive). The importer does not read that archive: copy-paste, or save the page (see below).
- **Undocumented formats** (Mistral, Perplexity, and any unknown JSON): a generic reader looks for lists of messages. If the file is not recognised, the app says so and offers copy-paste. No guarantee when the vendor changes its format.
- **Files not read**: PDFs, images (no OCR), attachments. A ChatGPT export zip that also contains `chat.html` or `user.json`: those extras are ignored (they are the same conversations, presented differently).
- You can drop **several files at once** (Takeout + ChatGPT + Claude…). Re-importing a newer export only adds new messages (exact comparison of role, timestamp and text).

## 3. When there is no export, or it is incomplete

What remains is the browser, **outside** elephantAI.

1. **By hand.** Open the conversation on the site, select the text (or each reply's "Copy" button), then in elephantAI: Import → "Paste a conversation". You can also save the page as `.html`, `.txt` or `.md` and drop the file. Tip: write "You:" before your messages and "AI:" (or the AI's name followed by ":") before its replies, so they are split; otherwise everything is kept as a single block.
2. **With an assistant that has its own computer and its own browser** (for example Grok Bot). You sign into your account, in that browser. The assistant can then, at your request, open your conversations, copy the text and save it as files, which you then drop into elephantAI. It is not the elephantAI app that drives the site.

In both cases:

- stay on **your** account and **your** data;
- **respect each service's terms of use** (no bypassing a protection, no access to an account that is not yours);
- **never hand over a password**, an SMS login code, or your elephantAI passphrase to the tool;
- if a page refuses (captcha, 403 or 429 error…), stop and use the official export, or copy by hand whatever remains accessible.

This route often recovers **more** than an official export: hesitations, asides, off-topic messages, things you reread or rephrase. elephantAI keeps that material as it is, on purpose. The intention of a conversation is not only in the "clean" sentences: it also lives in that noise.

## 4. Decision table

| Source | Method | Format to drop in | Imported as |
|---|---|---|---|
| Gemini, one Google account | Takeout for that account | Takeout `.zip` (JSON or HTML) | Gemini, one conversation per day |
| Gemini, several accounts | one Takeout **per** account | several `.zip` files | **same base**: identical days from two accounts are merged; **separate bases** (one Cortex per account) to keep them distinct |
| ChatGPT, Claude, DeepSeek, Grok (grok.com) | official export | `.zip` / `conversations.json` / `prod-grok-backend.json` | one conversation per id (branches kept separately for ChatGPT and DeepSeek) |
| Mistral, Perplexity | official export | `.zip` / JSON / `.md` | generic reader, best-effort |
| Copilot (personal account) | Microsoft privacy dashboard | `.csv` | Copilot |
| Grok in the X app, AI with no export, incomplete export | external browser (copy, saved page, or an assistant that copies for you) | pasted text, `.txt`, `.md`, `.html` | the AI you choose, or "Other" |
| An elephantAI backup you already created | "I already have a Cortex backup" (not the export importer) | `cortex.sqlite.gz.enc` | your base as it is, encrypted |

## See also

- In-app import guide ("Import guide" button) and Help ("?" button), offline.
- [`TUTO-ASSISTANT-IA.md`](TUTO-ASSISTANT-IA.md) — getting help requesting and filing official exports (French).
- French: [`EXTRAIRE-SES-HISTORIQUES.md`](EXTRAIRE-SES-HISTORIQUES.md).

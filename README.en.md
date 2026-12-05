# elephantAI v4 (English summary)

*Full documentation is in French: [README.md](README.md). This page is a faithful summary for non-French readers.*

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24766175.svg)](https://doi.org/10.5281/zenodo.24766175)

**Your memory of conversations with AIs — on your device, offline and encrypted.**

elephantAI gathers, in a single local database (a "Cortex"), the conversations you had with different AIs (Gemini, ChatGPT, Claude, Grok, Mistral, Perplexity, Copilot, DeepSeek…), from the **official exports** each service gives you or from a plain **copy-paste**. You can then search everything in milliseconds, without a connection.

Latest release: **4.0.4** (Argon2id encryption, automatic lock, memory wiped on lock, conference module removed from official binaries; Android APK first) — see [`CHANGELOG.md`](CHANGELOG.md).

## What it does
- **Local importer**: `.zip`, `.json`, `.html`, `.csv`, `.txt`/`.md` or pasted text; Google Takeout (Gemini), ChatGPT, Claude, Grok, DeepSeek, Perplexity, Mistral, Copilot, plus a generic JSON reader.
- **Encrypted database**: SQLite + FTS5 full-text search, gzip, then AES-256-GCM; key from your passphrase with Argon2id (64 MiB, 3 passes, RFC 9106) since 4.0.4 — older PBKDF2-SHA256 (600,000 iterations) files stay readable, fresh salt and nonce on every save, authenticated versioned header `ELEAIM2`. The passphrase is never stored or logged. **Lost passphrase = unreadable database** (no back door).
- **No duplicates** when re-importing a newer export. **Built-in demo** with invented conversations and a public passphrase.
- **Zero outgoing connection by default, verifiable**: every possible network call is listed in `tests/v4/test-securite.mjs` (the test fails if a new one appears) and bounded by the CSP.
- Built-in offline help (French), step-by-step export guides.
- Experimental "multi-AI conference" module, **off by default** — it may breach some services' terms of use (see the French README).

## Install
The latest **Android** APK is in [GitHub Release v4.0.4](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.4) (`SHA256SUMS.txt` included). Windows and Linux binaries are still those of [v4.0.3](https://github.com/teddyguelorget-hash/elephantai/releases/tag/v4.0.3) for now. Checksums, GPG key fingerprint (signed tags) and APK certificate fingerprint are also copied in [README.md](README.md#vérifier-les-fichiers). Or run `python3 windows/src/elephantai_pc.py` (Python 3.10+) and open the local page.

## Getting your history

Full guide: [`docs/GETTING-YOUR-HISTORY.md`](docs/GETTING-YOUR-HISTORY.md) (French: [`docs/EXTRAIRE-SES-HISTORIQUES.md`](docs/EXTRAIRE-SES-HISTORIQUES.md)). Site menus were last checked on 3 December 2026.

1. **Official export** from each service: you request it while signed in, then drop the file into "Create or complete my base". You can drop several at once.
2. **Google Takeout** for Gemini: **one archive per Google account** (there is no single export for all of your accounts). In the app, everything goes into **one base** — there are no named "collections". If you import two Takeout archives from two accounts into the same base, Gemini activity **on the same day is merged** into a single conversation (the id does not carry the account name). To keep accounts distinct: one Cortex per account, which you reopen as needed.
3. **When there is no export, or it is incomplete** (for example Grok inside the X app): use a browser **outside** the app. Copy the text, save the page, or ask an assistant that has its own computer and browser (for example Grok Bot) to open your conversations — already signed in on **your** account — and save the text as files. Respect each service's terms of use; never give a password or your passphrase to the tool. This route also keeps hesitations and asides: elephantAI stores them on purpose, because intention lives in that noise too.

| Source | Method | Format to drop in | Imported as |
|---|---|---|---|
| Gemini (one Google account) | Takeout for that account | Takeout `.zip` (JSON or HTML) | Gemini, one conversation **per day** |
| Gemini (several accounts) | one Takeout **per** account | several `.zip` files | same base: identical days are merged; otherwise one Cortex per account |
| ChatGPT | official export | `.zip` / `conversations.json` | one conversation per id (+ branches kept separately) |
| Claude | official export (website or desktop, not the mobile app) | `.zip` / `conversations.json` | one conversation per id |
| Grok (grok.com) | official export, accounts.x.ai | `.zip` (`prod-grok-backend.json`) | one conversation per id |
| DeepSeek | official export (website, not the mobile app) | `.zip` / `conversations.json` | one conversation per id (+ branches kept separately) |
| Mistral (Le Chat) | official export | JSON or `.zip` (undocumented format) | generic reader, no guarantee |
| Perplexity | official export, or Markdown of one thread | `.zip` / JSON / `.md` | generic reader, no guarantee |
| Copilot | Microsoft privacy dashboard (**personal** account only) | `.csv` | Copilot (about 18 months; not work / school accounts) |
| Other, incomplete export, Grok in the X app | external browser (copy, saved page, or an assistant) | pasted text, `.txt`, `.md`, `.html` | the AI you choose, or "Other" |

The importer does not read PDFs or images (no OCR), nor an X account archive. Mistral and Perplexity have no documented format: if the file is not recognised, paste the text.

## For developers
- Architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). **File formats, specified independently of the code, with public test vectors**: [`docs/FORMAT-CORTEX.md`](docs/FORMAT-CORTEX.md). Threat model: [`docs/MODELE-DE-MENACE.md`](docs/MODELE-DE-MENACE.md). Read-only MCP bridge: [`docs/API-MCP.md`](docs/API-MCP.md). Rebuild and verify: [`docs/CONSTRUIRE-ET-VERIFIER.md`](docs/CONSTRUIRE-ET-VERIFIER.md). Getting your history (what the importer actually reads): [`docs/GETTING-YOUR-HISTORY.md`](docs/GETTING-YOUR-HISTORY.md).
- Tests: `node tests/v4/test-import-aide.mjs`, `node tests/v4/test-securite.mjs`, `node tests/v4/test-v403.mjs` (no browser; a GitHub CI workflow is ready in `outils/ci/`, not yet active) and `tests/lancer-tous-les-tests.sh` (real Chromium and Firefox).
- Python dependency pinned in `requirements.txt`. Reproducible web archive: `python3 outils/construire_web_reproductible.py`.

## Contributing and governance
Issues and discussions are welcome (any language). External **code** contributions are paused until the contributor agreement ([`CLA.md`](CLA.md), draft) has been reviewed by a lawyer. See [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`GOVERNANCE.md`](GOVERNANCE.md). Security reports: privately, see [`SECURITY.md`](SECURITY.md).

## Licence
Dual licence: **AGPL-3.0-only** ([`LICENSE`](LICENSE)) or a **commercial licence** for closed products ([`COMMERCIAL.md`](COMMERCIAL.md)). The "elephantAI" name and logo are not covered by the code licence ([`NOTICE`](NOTICE)). Your imported data and your Cortex belong to you.

Cite: concept DOI [10.5281/zenodo.24766175](https://doi.org/10.5281/zenodo.24766175); version 4.0.4: [10.5281/zenodo.24874221](https://doi.org/10.5281/zenodo.24874221) ([`CITATION.cff`](CITATION.cff)). Author: Teddy Guelorget ("TedX").

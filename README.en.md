# elephantAI v4 (English summary)

*Full documentation is in French: [README.md](README.md). This page is a faithful summary for non-French readers.*

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24766175.svg)](https://doi.org/10.5281/zenodo.24766175)

**Your memory of conversations with AIs — on your device, offline and encrypted.**

elephantAI gathers, in a single local database (a "Cortex"), the conversations you had with different AIs (Gemini, ChatGPT, Claude, Grok, Mistral, Perplexity, Copilot, DeepSeek…), from the **official exports** each service gives you or from a plain **copy-paste**. You can then search everything in milliseconds, without a connection.

Latest release: **4.0.3** (calm first screen and guided tour, more faithful import, searches no longer stored in clear, specified formats) — see [`CHANGELOG.md`](CHANGELOG.md).

## What it does
- **Local importer**: `.zip`, `.json`, `.html`, `.csv`, `.txt`/`.md` or pasted text; Google Takeout (Gemini), ChatGPT, Claude, Grok, DeepSeek, Perplexity, Mistral, Copilot, plus a generic JSON reader.
- **Encrypted database**: SQLite + FTS5 full-text search, gzip, then AES-256-GCM; key from your passphrase with Argon2id (64 MiB, 3 passes, RFC 9106) since 4.0.4 — older PBKDF2-SHA256 (600,000 iterations) files stay readable, fresh salt and nonce on every save, authenticated versioned header `ELEAIM2`. The passphrase is never stored or logged. **Lost passphrase = unreadable database** (no back door).
- **No duplicates** when re-importing a newer export. **Built-in demo** with invented conversations and a public passphrase.
- **Zero outgoing connection by default, verifiable**: every possible network call is listed in `tests/v4/test-securite.mjs` (the test fails if a new one appears) and bounded by the CSP.
- Built-in offline help (French), step-by-step export guides.
- Experimental "multi-AI conference" module, **off by default** — it may breach some services' terms of use (see the French README).

## Install
Binaries (Android APK signed release, Windows, Linux, `.deb`) are in [GitHub Releases](https://github.com/teddyguelorget-hash/elephantai/releases), with `SHA256SUMS.txt`; checksums, GPG key fingerprint (signed tags) and APK certificate fingerprint are also copied in [README.md](README.md#vérifier-les-fichiers). Or run `python3 windows/src/elephantai_pc.py` (Python 3.10+) and open the local page.

## For developers
- Architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). **File formats, specified independently of the code, with public test vectors**: [`docs/FORMAT-CORTEX.md`](docs/FORMAT-CORTEX.md). Threat model: [`docs/MODELE-DE-MENACE.md`](docs/MODELE-DE-MENACE.md). Read-only MCP bridge: [`docs/API-MCP.md`](docs/API-MCP.md). Rebuild and verify: [`docs/CONSTRUIRE-ET-VERIFIER.md`](docs/CONSTRUIRE-ET-VERIFIER.md).
- Tests: `node tests/v4/test-import-aide.mjs`, `node tests/v4/test-securite.mjs`, `node tests/v4/test-v403.mjs` (no browser; a GitHub CI workflow is ready in `outils/ci/`, not yet active) and `tests/lancer-tous-les-tests.sh` (real Chromium and Firefox).
- Python dependency pinned in `requirements.txt`. Reproducible web archive: `python3 outils/construire_web_reproductible.py`.

## Contributing and governance
Issues and discussions are welcome (any language). External **code** contributions are paused until the contributor agreement ([`CLA.md`](CLA.md), draft) has been reviewed by a lawyer. See [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`GOVERNANCE.md`](GOVERNANCE.md). Security reports: privately, see [`SECURITY.md`](SECURITY.md).

## Licence
Dual licence: **AGPL-3.0-only** ([`LICENSE`](LICENSE)) or a **commercial licence** for closed products ([`COMMERCIAL.md`](COMMERCIAL.md)). The "elephantAI" name and logo are not covered by the code licence ([`NOTICE`](NOTICE)). Your imported data and your Cortex belong to you.

Cite: concept DOI [10.5281/zenodo.24766175](https://doi.org/10.5281/zenodo.24766175) ([`CITATION.cff`](CITATION.cff)). Author: Teddy Guelorget ("TedX").

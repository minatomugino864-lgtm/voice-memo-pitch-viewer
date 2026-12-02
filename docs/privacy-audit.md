# Privacy and copyright audit

Audit date: 2026-12-02

## Scope

The audit covered the public source tree, all Git commits in the public repository, benchmark assets, dependency manifests, generated build artifacts, and the project's intended Web deployment.

## Findings

- No API keys, access tokens, passwords, private keys, or deployment credentials were found in the public tree or Git history.
- No personal audio, private subtitle files, exported analysis results, or user home paths were found in the public tree or Git history.
- The only audio assets checked into the public repository are the seven benchmark excerpts listed in `benchmarks/manifest.json`; each has a source URL, a public-domain/CC0 license, a modification note and a SHA-256 hash.
- The Web application has no upload endpoint and its CSP does not allow external connections. Audio decoding and pitch analysis stay in the browser.
- The repository does not contain `.openai/hosting.json`; only the example manifest is public. Hosting project IDs and any account-specific deployment context belong in the private archive or local configuration.
- The desktop distribution bundles third-party Python/Qt libraries. Their notices and source links are recorded in `THIRD_PARTY_NOTICES.md`; no third-party code is relicensed as MIT.

## Commands used

The audit used tracked-file inventory, extension checks for audio/subtitle/secret artifacts, a current-tree pattern scan, and a `git log --all -p` scan excluding the binary benchmark audio. The final public release must be re-scanned after the last content changes.

## Limitations

This is an engineering audit, not a legal opinion. The desktop `.app` is a redistributable bundle of LGPL/LGPL-compatible libraries; the project provides source links and license material, but a commercial distributor should complete its own license review. macOS notarization is separate from privacy auditing; local ad-hoc builds are not notarized by Apple.

## Private data boundary

Personal deployment metadata, private recovery notes and any non-public configuration belong in the private archive. They must not be copied into `README`, `docs`, release assets or the public Git history. Credentials must not be committed to a private repository either.

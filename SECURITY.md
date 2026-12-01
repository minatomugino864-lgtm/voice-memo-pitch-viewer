# Security Policy

## Reporting

Please use the repository's private vulnerability reporting or security advisory flow. Do not open a public issue containing an exploitable payload, a private recording, or personal subtitle data.

## Scope

Relevant reports include:

- audio or subtitle contents leaving the browser unexpectedly
- XSS through subtitle text, file names, CSV content, or metadata
- path traversal or unsafe content types in the development server
- CSP bypasses or unsafe dynamic HTML injection
- denial of service caused by a malformed audio or subtitle file
- dependency or build provenance issues

## Data handling

VoiceMemo Pitch Viewer is designed as a local-first static application:

- no recording upload endpoint exists
- audio analysis runs in the browser
- subtitle parsing and CSV generation run in the browser
- production CSP disallows third-party scripts and network connections

The development server is for local testing only. It should not be used as a public file server.

## Supported versions

Security fixes target the latest published site and the current `main` branch. Archived `desktop-legacy/` code receives best-effort support only.

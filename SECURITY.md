# Security policy

## Reporting a vulnerability

**Please do not open a public issue.** Report it privately through
[GitHub private vulnerability reporting](https://github.com/migl06/foliowarden-plugins/security/advisories/new). Only the
maintainer sees the report. Name the plugin and version, say how to reproduce the problem and what impact you expect. Use
invented data only.

Only the newest version of each plugin is supported.

## In scope

For example: a plugin that sends data anywhere else than to its broker, does more than read, places an order, keeps a PIN or
TAN, or loads code; a way around the checks in `tools/`; a released file that does not belong to its checksum. Problems of the
app itself (the sandbox, the shop, the sync) belong to
[FolioWarden](https://github.com/migl06/foliowarden/security/advisories/new).

## What protects you, and what does not

A plugin works inside the broker's page after you log in. It cannot be ruled out that a malicious one does something there.

- **Verified** means the maintainer read exactly this version. It is not a guarantee and says nothing about whether the plugin
  works.
- **Not verified** means nobody did.
- The checks in CI find mistakes and obvious tricks: loaded or minified code, addresses of other hosts written into the file.
  Code can be written so that they see nothing. They do not replace reading it.

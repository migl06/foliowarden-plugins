# FolioWarden plugins

Broker plugins for [FolioWarden](https://github.com/migl06/foliowarden). The app shows this list under **Sync → Add a broker** and
installs from here, on the PC and on the phone.

| Plugin | Reads | How | Status |
|---|---|---|---|
| ING (Germany) | positions | FinTS with approval in the ING app on the PC, login window on the phone | unverified |

ING has never been run against the bank: no real fetch with this plugin has succeeded yet. It stays `unverified` until one has.

| ING | |
|---|---|
| Tested | turning the text of depot rows into positions, with invented data (`tests/parse.test.mjs`); this is the phone path only |
| Not tested | on the PC: login, approval in the ING app, the FinTS fetch and its error messages. On the phone: the login window and finding the rows in the real page |

Unofficial, not connected to ING. The plugins only read. They can break when a broker changes its pages.

## Layout

| Path | Content |
|---|---|
| `plugins/<id>.js` | the plugin, one file. The steps it can use: `docs/plugins.md` of the app |
| `plugins.json` | the entries as people edit them |
| `icons/<id>.png` | optional logo of a plugin |
| `index.json` | what the app reads: the same entries with checksum, size and logo, written by `node tools/build.mjs` |
| `tools/` | the build and the checks of CI |

## An entry

`id`, `name`, `monogram` (2 or 3 letters for the tile), `color`, `author`, `version`, `api` (1), `status`, `description` (de, en, fr,
es), `provides` (`positions`, `transactions`, `documents`), `hosts` (every host the plugin opens, subdomains included) and, if the
broker's PDF statements can be read, `statements` (words that identify them, lower case).

Optional: `resources`, the hosts the broker's pages load subresources from (scripts, images and the like), in the same form as
`hosts`.

## Logos

A logo is optional: `icons/<id>.png`, a square PNG of at most 100 KB (100,000 bytes). `node tools/build.mjs` then adds
`"icon": {"path": "icons/<id>.png", "sha256": "…"}` to `index.json`; do not write `icon` into `plugins.json`.

Only add a logo whose rights holder allows this use. Name the source of the logo and of that permission in `icons/SOURCES.md`
and in the pull request. A logo that is free to download is not thereby free to use. Without permission, leave it out: the app
has `monogram` and `color` for the tile. The MIT license of this repository does not cover logos.

## Submitting a plugin

1. Open an issue that names the broker, without account data.
2. Add the file and the entry with `"status": "unverified"`, then run the checks below.
3. Open a pull request. Say what you tested and how. Use invented data only.

The whole way, the rules for plugins and the rights to contributions: [CONTRIBUTING.md](CONTRIBUTING.md). In short: read only,
no orders; only the broker's hosts; readable code, nothing loaded from elsewhere. Every new version is checked automatically
and then read by the maintainer; only they set `verified`, for exactly one version.

## Releasing a version

Create a release with the tag `<id>-<version>` (for example `ing-1.0.0`) and attach `plugins/<id>.js` under exactly the name
`<id>.js`. Then merge the new `index.json` into `main`. GitHub counts the downloads the shop shows. Never replace the file of an
existing release: the checksum would no longer fit.

## Tests

    node tools/build.mjs --check
    node tools/check.mjs
    node --test tests/

`tools/check.mjs` reads the entries and plugin files without running them: form of an entry, no minified, encoded or loaded
code, no address of a host that is not in `hosts`, and with `--base <commit>` whether changed code got a new version and is
`unverified`. It finds mistakes, not every trick.

[MIT](LICENSE)

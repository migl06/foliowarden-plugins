# FolioWarden plugins

Broker plugins for [FolioWarden](https://github.com/migl06/foliowarden). The app shows this list under **Sync → Add a broker** and
installs from here, on the PC and on the phone.

| Plugin | Reads | How | Status |
|---|---|---|---|
| Traders Place | positions, bookings, on the PC mailbox documents | mobile number, PIN and SMS code; hidden browser on the PC, login window on the phone | unverified |
| ING (Germany) | positions | FinTS with approval in the ING app on the PC, login window on the phone | unverified |

ING has never been run against the bank: no real fetch with this plugin has succeeded yet. It stays `unverified` until one has.

| ING | |
|---|---|
| Tested | turning the text of depot rows into positions, with invented data (`tests/parse.test.mjs`); this is the phone path only |
| Not tested | on the PC: login, approval in the ING app, the FinTS fetch and its error messages. On the phone: the login window and finding the rows in the real page |

Traders Place has **not been verified**: nobody has confirmed a real fetch with this version of the plugin.

| Traders Place | |
|---|---|
| Tested | turning invented texts into bookings, positions and the country code (`tests/parse.test.mjs`); a whole fetch on the PC through the app against an invented copy of the portal on this machine (`tests/portal_check.py`): login with SMS code, a notice, two depots, paged bookings |
| Not tested | the real portal, on the PC or the phone; the phone path at all; whether the mailbox documents get saved; further servers the real pages may load parts from (none are listed, so the app refuses them) |

The app no longer disguises its browser: it says that it is automated. The plugin has never been run against the portal like
that, and Traders Place may refuse it. Read their terms of use first (see `docs/plugins.md` of the app). During a fetch the plugin
confirms a notice the portal shows after login, and opening mailbox documents may mark them as read.

Unofficial, not connected to ING or Traders Place. The plugins place no orders. They can break when a broker changes its pages.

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

For the maintainer. The app downloads `<id>.js` from the release `<id>-<version>` (for example `ing-1.0.0`) and reads
`index.json` from `main`. So **publish the release first, then bring the entry into `main`**; the other way round, installing
fails until the file exists.

1. Put the new version on a branch of this repository: the plugin, its entry and the built `index.json`. Open a pull request
   for it, because the checks run only there. Read the change and wait for the checks. Do not merge yet. For a pull request from
   a fork, push the commit you reviewed to such a branch and open a pull request of your own.
2. **Actions → draft plugin release → Run workflow**: choose that branch and enter the plugin id. It checks the file against
   `index.json` and drafts the release with the tag and the file.
3. Look at the draft under **Releases** (branch, commit, file) and publish it. A draft cannot be downloaded by the app.
4. Merge into `main`. The file there must still be the released one; if it changed, it needs a higher version.

The workflow stops if the tag or a release of that name, also a draft, already exists. Delete a wrong draft that was never
published and run it again. Never replace or delete a published file or move its tag: raise the version instead.

A version that is already in `main` without a release, such as the first one, is released from `main` in the same way.
GitHub counts the downloads the shop shows.

## Tests

    node tools/build.mjs --check
    node tools/check.mjs
    node --test 'tests/*.test.mjs'
    APP=/path/to/foliowarden python3 tests/portal_check.py   # Traders Place in the app; needs the app's Python environment, not part of CI

`tools/check.mjs` reads the entries and plugin files without running them: form of an entry, no minified, encoded or loaded
code, no address of a host that is not in `hosts`, and with `--base <commit>` whether changed code got a new version and is
`unverified`. It finds mistakes, not every trick.

[MIT](LICENSE)

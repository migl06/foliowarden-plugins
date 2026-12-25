# FolioWarden plugins

Broker plugins for [FolioWarden](https://github.com/migl06/foliowarden). The app shows this list under **Sync → Add a broker** and
installs from here, on the PC and on the phone.

| Plugin | Reads | How | Tested |
|---|---|---|---|
| Traders Place | positions, bookings, on the PC mailbox documents | mobile number, PIN, SMS code; hidden browser on the PC, login window on the phone | PC against a replica of the portal (`tests/portal.py`) |
| ING (Germany) | positions | FinTS with approval in the ING app on the PC, login window on the phone | text parsing only, no test against the bank |

Unofficial, not connected to any of these companies. The plugins only read. They can break when a broker changes its pages.

## Layout

| Path | Content |
|---|---|
| `plugins/<id>.js` | the plugin, one file. The steps it can use: `docs/plugins.md` of the app |
| `plugins.json` | the entries as people edit them |
| `index.json` | what the app reads: the same entries with checksum and size, written by `node tools/build.mjs` |

## An entry

`id`, `name`, `monogram` (2 or 3 letters for the tile), `color`, `author`, `version`, `api` (1), `status`, `description` (de, en, fr,
es), `provides` (`positions`, `transactions`, `documents`), `hosts` (every host the plugin opens, subdomains included) and, if the
broker's PDF statements can be read, `statements` (words that identify them, lower case).

## Submitting a plugin

1. Open an issue that names the broker, without account data.
2. Add the file and the entry with `"status": "unverified"`, then run `node tools/build.mjs` and `node --test tests/`.
3. Open a pull request. Say what you tested and how. Use invented data only.

Rules: read only, no orders; no other hosts than the broker's; readable code, not minified; no code loaded from elsewhere; login
data goes only into the broker's own form. Only a maintainer sets `verified`, for exactly one version. A new version starts as
`unverified` again until it was read.

## Releasing a version

Create a release with the tag `<id>-<version>` (for example `traders-place-1.0.0`) and attach `plugins/<id>.js` under exactly the name
`<id>.js`. Then merge the new `index.json` into `main`. GitHub counts the downloads the shop shows. Never replace the file of an
existing release: the checksum would no longer fit.

## Tests

    node tools/build.mjs --check
    node --test tests/
    APP=/path/to/foliowarden python tests/portal_check.py     # the whole fetch in the app; needs the app's Python environment

[MIT](LICENSE)

# Contributing to the FolioWarden plugins

New brokers, fixes and translations are welcome. How a plugin works and which steps it can use:
[docs/plugins.md of the app](https://github.com/migl06/foliowarden/blob/main/docs/plugins.md). The fields of an entry and the
logos are described in the [README](README.md).

## Reporting bugs and ideas

- Open an issue with one of the forms (bug, feature, broker request).
- **Never post portfolio data, account or depot numbers, login data, page sources or pictures of a real account.** Issues are
  public.
- Security problems: report them privately, see [SECURITY.md](SECURITY.md).

## Changing something

Nobody pushes to `main` directly. One change is one issue, one branch and one pull request.

1. **Issue first.** Look for an open one, otherwise create it and say that you are working on it. Only a typo, a broken link or
   a one-line edit of a document goes without an issue.
2. **Fork** and create a branch: `git switch -c fix-ing-rows`.
3. Turn on the hooks once per clone: `git config core.hooksPath .githooks`. They look for private data before a commit and
   remove AI attribution from commit messages.
4. Make the change. A changed plugin gets a higher `version` and `"status": "unverified"`. Add or extend a test for every
   change of behaviour, with invented data.
5. Run the checks (Node 24, Python 3, no packages):

   ```bash
   node tools/build.mjs
   node tools/check.mjs --base origin/main
   node --test 'tests/*.test.mjs'
   python3 tools/privacy_check.py --all
   ```

6. **Commits** in English, imperative, at most 72 characters, with a prefix (`feat:`, `fix:`, `docs:`, `chore:`) and the issue
   number: `fix: Read rows without ISIN (#12)`.
7. Open a **pull request** against `main`, fill in the template and say what you tested against the real broker.

## Rules for plugins

- Read only, no orders.
- Only the broker's `hosts` from the entry. `resources` are for loading its pages, never for sending data.
- Readable code, not minified, nothing loaded from elsewhere.
- Login data goes only into the broker's own form or the app's steps, and is not stored.
- Invented data only, in code, tests and texts.

## Review and release

Every new version is checked automatically, then read by the maintainer, who decides whether to merge it. Only the maintainer
sets `"status": "verified"`, for exactly one version and in a change of its own. The next version is `unverified` again. The
maintainer also creates the release of a version (see the [README](README.md#releasing-a-version)).

## AI-assisted contributions

They are welcome and follow [AGENTS.md](AGENTS.md). **No AI tool is named as author or co-author**, and no "generated with"
line or session link belongs in commits, pull requests, issues or comments. You are responsible for what you submit.

## Rights to contributions

**This text has not been checked by a lawyer yet** and may change.

You keep the copyright of your contribution. You license it under the MIT license of this repository, and you additionally
allow the maintainer to use and license it under other terms, for example in a paid edition. You confirm that you are allowed
to do so. You agree by ticking the box in the pull request; without it the pull request is not merged. Logos are not covered,
see the [README](README.md#logos).

## Conduct

Be kind and constructive, see the [Code of Conduct](CODE_OF_CONDUCT.md).

#!/usr/bin/env python3
"""Looks for private data before it gets published. Standard library only. Shortened from the app's tools/privacy_check.py.

    python3 tools/privacy_check.py                  staged changes (the pre-commit hook)
    python3 tools/privacy_check.py --all            every file git would take
    python3 tools/privacy_check.py --history [R]    every file version, commit message and author (all refs, or the range R)
    python3 tools/privacy_check.py --message FILE   a commit message (the commit-msg hook)

General patterns are part of this file. Your own search words (name, account number, ...) stay outside the repository: one per
line in a file, given with --words FILE or the variable PRIVACY_WORDS.
A hit names place and kind, never the text found. A line containing "privacy-ok" is exempt from the general patterns, not
from your own words.
Exit code: 0 nothing found, 1 hits, 2 the check could not run.
"""
import argparse
import collections
import os
import re
import subprocess
import sys

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import ai_notes  # noqa: E402

ALLOW = "privacy-ok"

# ---------------------------------------------------------------- general patterns

PLACEHOLDER_USERS = {"alice", "bob", "user", "username", "you", "name", "runner", "example", "me"}
# support@github.com signs the commits of Dependabot
NOREPLY = re.compile(r"(?i)(^no-?reply@|@users\.noreply\.|@noreply\.|^support@github\.com$)")
EXAMPLE_DOMAIN = re.compile(r"(?i)(^|\.)(example\.(com|org|net)|example|invalid|test|localhost)$")
NOT_A_TLD = {"png", "jpg", "jpeg", "svg", "webp", "gif", "js", "mjs", "css", "json", "py", "md", "html", "service", "timer"}
# length of an IBAN per country
IBAN_LENGTH = {"AT": 20, "BE": 16, "CH": 21, "CY": 28, "CZ": 24, "DE": 22, "DK": 18, "EE": 20, "ES": 24, "FI": 18, "FR": 27,
               "GB": 22, "GR": 27, "HR": 21, "HU": 28, "IE": 22, "IT": 27, "LI": 21, "LT": 20, "LU": 20, "LV": 21, "MT": 31,
               "NL": 18, "NO": 15, "PL": 28, "PT": 25, "RO": 24, "SE": 24, "SI": 19, "SK": 24}

TOKEN = re.compile(
    r"(?<![A-Za-z0-9_-])(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}"
    r"|sk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}|xox[abprs]-[A-Za-z0-9-]{20,}|tk_[a-z0-9]{29}|\d{8,10}:AA[A-Za-z0-9_-]{33}"
    r"|eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})")
ASSIGNED = re.compile(r"""(?i)(?:password|passwort|passwd|secret|token|api[_-]?key)["']?\s*[:=]\s*["']([^"'\s{}$<>()]{16,})["']""")
PRIVATE_KEY = re.compile(r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----")
IBAN = re.compile(r"(?<![A-Za-z0-9])[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}")
EMAIL = re.compile(r"(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,})(?![A-Za-z0-9-])")
PHONE = re.compile(
    r"(?<![\w+.,/-])(?:"
    r"(?:(?:\+|00)[1-9]\d{0,2}[ /-]?(?:\(0\)[ /-]?)?|0)1[567]\d(?:[ /-]?\d){6,9}"       # German mobile
    r"|\+(?:49|43|41)[ /-]?(?:\(0\)[ /-]?)?[1-9]\d{1,4}(?:[ /-]?\d){4,9}"              # German, Austrian, Swiss numbers
    r"|\+[1-9]\d{0,2}[ -]\d{2,5}[ -]\d{3,}(?:[ -]?\d)*"                                 # written in groups
    r")(?!\d)(?![.,]\d)")
HOME = re.compile(r"(?:/home/|/Users/|\b[A-Za-z]:\\{1,2}Users\\{1,2})([A-Za-z0-9._-]+)")
HOME_SLUG = re.compile(r"(?<![\w])-home-([A-Za-z0-9_]+)-")          # the same path as Claude Code names its project folders
DATA_FILE = re.compile(r"(?i)(\.(db|sqlite3?|pdf|apk|jks|keystore|p12|pfx|pem|key|cpuprofile)|(^|/)\.env(\.(?!example)\w+)?)$")


def _iban_ok(candidate):
    compact = candidate.replace(" ", "")
    length = IBAN_LENGTH.get(compact[:2])
    if not length or len(compact) < length:
        return False
    # what follows the number is matched too: cut at the country's length, which must not fall inside a word
    used = 0
    for i, char in enumerate(candidate):
        used += char != " "
        if used == length:
            break
    if candidate[i + 1:i + 2].isalnum():
        return False
    number = compact[4:length] + compact[:4]
    return int("".join(str(int(c, 36)) for c in number)) % 97 == 1


def general_kinds(line):
    """The kinds of private data the general patterns see in one line."""
    kinds = []
    if PRIVATE_KEY.search(line):
        kinds.append("privater Schlüssel")
    if TOKEN.search(line) or any(re.search(r"\d", v) and re.search(r"[A-Za-z]", v) for v in ASSIGNED.findall(line)):
        kinds.append("Schlüssel oder Token")
    if any(_iban_ok(m.group()) for m in IBAN.finditer(line)):
        kinds.append("IBAN")
    for m in EMAIL.finditer(line):
        address, domain = m.group(), m.group(1)
        if not (NOREPLY.search(address) or EXAMPLE_DOMAIN.search(domain) or address.startswith("git@")
                or domain.rsplit(".", 1)[1].lower() in NOT_A_TLD):
            kinds.append("E-Mail-Adresse")
            break
    # 1234567 and runs of zeros are how made-up numbers look
    if any(not re.search(r"1234567|000000", re.sub(r"\D", "", m.group())) for m in PHONE.finditer(line)):
        kinds.append("Telefonnummer")
    if any(u.lower() not in PLACEHOLDER_USERS for u in HOME.findall(line) + HOME_SLUG.findall(line)):
        kinds.append("Heimordner-Pfad")
    return kinds


# ---------------------------------------------------------------- own words and search


class Private:
    """The user's own search words. Every entry remembers where it stands ("words:12") so a hit can name it."""

    def __init__(self, files=()):
        self.words = []         # (pattern, source)
        for path in files:
            with open(path, encoding="utf-8") as f:
                for no, line in enumerate(f.read().splitlines(), 1):
                    line = line.strip()
                    if len(line) >= 3 and not line.startswith("#"):
                        self.words.append((re.compile(rf"(?<!\w){re.escape(line)}(?!\w)", re.I), f"words:{no}"))

    def line_hits(self, line):
        return [("privates Wort", s) for p, s in self.words if p.search(line)]

    def redact(self, path):
        """A path can be private itself."""
        for pattern, _ in self.words:
            path = pattern.sub("***", path)
        for pattern in (EMAIL, IBAN, TOKEN, PHONE):
            path = pattern.sub("***", path)
        return path


def scan(text, private, message=False):
    """All hits in a text as (line number, kind, source)."""
    hits = []
    for no, line in enumerate(text.split("\n"), 1):
        if ALLOW not in line:
            hits += [(no, kind, "") for kind in general_kinds(line)]
        if message and ai_notes.has_note(line):
            hits.append((no, "KI-Vermerk", ""))
        hits += [(no, kind, source) for kind, source in private.line_hits(line)]
    return hits


def scan_path(path, private):
    """Hits in the name of a file, as line 0."""
    hits = [(0, "privates Wort im Dateinamen", s) for p, s in private.words if p.search(path)]
    if DATA_FILE.search(path):
        hits.append((0, "Daten- oder Schlüsseldatei", ""))
    return hits


def decode(data):
    """None for binary files: their content is not searched."""
    return None if b"\0" in data[:8000] else data.decode("utf-8", "replace")


# ---------------------------------------------------------------- what gets searched

# A finding: where = file or "Commit <hash>", line, kind, source, commit = the commit a file version appeared in,
# key = what makes two hits in different versions the same one
Finding = collections.namedtuple("Finding", "where line kind source commit key")


class Repo:
    def __init__(self, folder):
        self.folder = folder
        self.folder = self.git("rev-parse", "--show-toplevel").decode().strip()

    def git(self, *args, stdin=None):
        res = subprocess.run(["git", "-C", self.folder, "-c", "core.quotepath=off", *args], input=stdin, capture_output=True)
        if res.returncode:
            raise RuntimeError(f"git {args[0]}: {res.stderr.decode(errors='replace').strip()[:300]}")
        return res.stdout

    def names(self, *args):
        return [os.fsdecode(n) for n in self.git(*args).split(b"\0") if n]

    def blobs(self, ids):
        """id -> content, with one git process."""
        out, result, at = self.git("cat-file", "--batch", stdin="".join(i + "\n" for i in ids).encode()), {}, 0
        for blob in ids:
            end = out.index(b"\n", at)
            header = out[at:end].split()
            if len(header) != 3:
                raise RuntimeError(f"git cat-file: {blob} fehlt")
            size = int(header[2])
            result[blob] = out[end + 1:end + 1 + size]
            at = end + 2 + size
        return result


def _file_findings(path, data, private, commit=""):
    text = None if data is None else decode(data)
    lines = text.split("\n") if text is not None else []
    hits = scan_path(path, private) + (scan(text, private) if text is not None else [])
    where = private.redact(path)
    return [Finding(where, no, kind, source, commit, (path, kind, source, lines[no - 1] if no else "")) for no, kind, source in hits]


def _author_findings(where, emails, names, private):
    out = []
    if any(e and not NOREPLY.search(e) for e in emails):
        out.append(Finding(where, 0, "Autor-Adresse", "", "", (where, "mail")))
    for pattern, source in private.words:
        if any(pattern.search(n) for n in names):
            out.append(Finding(where, 0, "privates Wort im Autor", source, "", (where, "name", source)))
    return out


def check_staged(repo, private):
    changed = repo.names("diff", "--cached", "--name-only", "-z", "--no-renames", "--diff-filter=ACMT")
    found = []
    for path in changed:
        entry = repo.git("--literal-pathspecs", "ls-files", "--stage", "-z", "--", path).split()
        if entry[0] == b"160000":          # a submodule has no content here
            continue
        blob = entry[1].decode()
        diff = repo.git("--literal-pathspecs", "diff", "--cached", "-U0", "--no-renames", "--no-color", "--no-ext-diff",
                        "--no-textconv", "--text", "--", path).decode("utf-8", "replace")
        added = set()
        for start, count in re.findall(r"^@@ -\S+ \+(\d+)(?:,(\d+))? @@", diff, re.M):
            added.update(range(int(start), int(start) + int(count or 1)))
        data = repo.blobs([blob])[blob]
        found += [f for f in _file_findings(path, data, private) if f.line == 0 or f.line in added]
    name, email = re.match(r"(.*) <(.*)>", repo.git("var", "GIT_AUTHOR_IDENT").decode()).groups()
    # the name of the user is no secret while committing, it only has to be an anonymous address
    return found + _author_findings("Autor dieses Commits", [email], [], private)


def check_all(repo, private):
    found = []
    for path in sorted(set(repo.names("ls-files", "-z", "--cached", "--others", "--exclude-standard"))):
        full = os.path.join(repo.folder, path)
        if os.path.islink(full):
            data = os.fsencode(os.readlink(full))
        elif os.path.isfile(full):
            with open(full, "rb") as f:
                data = f.read()
        else:
            continue                       # deleted but not yet committed, or a submodule
        found += _file_findings(path, data, private)
    return found


def check_history(repo, private, revisions="--all"):
    """Every (path, content) pair once, with the oldest commit that has it; every commit message and author."""
    found, versions = [], {}
    if revisions.startswith("-") and revisions != "--all":
        raise RuntimeError("--history erwartet einen Commit-Bereich")
    log = repo.git("log", revisions, "--reverse", "--date-order", "-m", "--root", "--raw", "-z", "--no-abbrev", "--no-renames",
                   "--format=commit %H", "--").split(b"\0")
    commit, i = "", 0
    while i < len(log):
        item = log[i].lstrip(b"\n")
        if item.startswith(b"commit "):
            # the first changed file can follow the commit line directly
            head, _, item = item.partition(b"\n")
            commit = head.split()[1].decode()
            item = item.lstrip(b"\n")
        if item.startswith(b":"):
            _, mode, _, blob, status = item.decode().split()
            path = os.fsdecode(log[i + 1])
            if status != "D" and mode != "160000":
                versions.setdefault((path, blob), commit[:10])
            i += 1
        i += 1
    contents = repo.blobs(sorted({blob for _, blob in versions}))
    for (path, blob), first in versions.items():
        found += _file_findings(path, contents[blob], private, first)

    fields = repo.git("log", revisions, "--format=%H%x00%an%x00%ae%x00%cn%x00%ce%x00%B%x00", "--").split(b"\0")
    for n in range(0, len(fields) - 1, 6):
        commit, author, mail, committer, cmail, body = (f.decode("utf-8", "replace") for f in fields[n:n + 6])
        where = f"Commit {commit.strip()[:10]}"
        found += [Finding(where, no, kind, source, "", (where, no, kind, source)) for no, kind, source in
                  scan(body, private, message=True)]
        found += _author_findings(where, [mail, cmail], [author, committer], private)

    if revisions == "--all":                # annotated tags carry a message and a tagger of their own
        tags = repo.git("for-each-ref", "--format=%(objecttype) %(objectname) %(refname:short)", "refs/").decode().splitlines()
        for kind_, obj, name in (t.split(" ", 2) for t in tags):
            where = f"Ref {private.redact(name)}"
            found += [Finding(where, 0, k, s, "", (where, k, s)) for _, k, s in scan_path(name, private)]
            if kind_ == "tag":
                head, _, body = repo.git("cat-file", "tag", obj).decode("utf-8", "replace").partition("\n\n")
                found += [Finding(where, no, k, s, "", (where, no, k, s)) for no, k, s in scan(body, private, message=True)]
                tagger = re.search(r"^tagger (.*) <(.*)>", head, re.M)
                if tagger:
                    found += _author_findings(where, [tagger.group(2)], [tagger.group(1)], private)
    return found


def check_message(repo, private, path):
    with open(path, encoding="utf-8", errors="replace") as f:
        text = f.read()
    # git cuts these off before it stores the message
    text = re.split(r"^# -+ >8 -+$", text, flags=re.M)[0]
    text = "\n".join("" if line.startswith("#") else line for line in text.split("\n"))
    return [Finding("Commit-Text", no, kind, source, "", (no, kind, source)) for no, kind, source in
            scan(text, private, message=True)]


# ---------------------------------------------------------------- output


def place(f):
    at = f"{f.where}:{f.line}" if f.line else f.where
    return f"{at}: {f.kind}" + (f"  [{f.source}]" if f.source else "") + (f"  (Stand {f.commit})" if f.commit else "")


def main(argv=None):
    parser = argparse.ArgumentParser(description="Sucht nach privaten Daten.")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--staged", action="store_true", help="vorgemerkte Änderungen (Standard)")
    mode.add_argument("--all", action="store_true", help="alle Dateien")
    mode.add_argument("--history", nargs="?", const="--all", metavar="BEREICH", help="jede Dateiversion, Commit-Texte, Autoren")
    mode.add_argument("--message", metavar="DATEI", help="ein Commit-Text")
    parser.add_argument("--repo", default=".", help="anderes Repo prüfen")
    parser.add_argument("--words", action="append", help="Datei mit eigenen Suchwörtern")
    args = parser.parse_args(argv)
    try:
        private = Private(args.words or filter(None, [os.environ.get("PRIVACY_WORDS")]))
        repo = Repo(args.repo)
        if args.message:
            found = check_message(repo, private, args.message)
        elif args.history:
            found = check_history(repo, private, args.history)
        elif args.all:
            found = check_all(repo, private)
        else:
            found = check_staged(repo, private)
        found.sort(key=lambda f: (f.where, f.line, f.kind))
    except (OSError, RuntimeError, ValueError) as e:
        print(f"Prüfung nicht möglich: {e}", file=sys.stderr)
        return 2
    for f in found:
        print(place(f))
    if found:
        print(f"{len(found)} Treffer. Nichts davon gehört ins öffentliche Repo.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

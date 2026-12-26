#!/usr/bin/env python3
"""Keeps AI tools out of the authorship of this project. Standard library only.

    python3 tools/ai_notes.py --hook FILE      commit-msg hook: remove attribution lines, refuse an AI author or committer
    python3 tools/ai_notes.py --commits RANGE  authors, committers and messages of a commit range (CI)
    python3 tools/ai_notes.py --text           a pull request title and description from stdin (CI)

Attribution is a trailer naming an AI (Co-authored-by and the like), a "Generated with ..." line or a link to an AI session.
Human co-authors stay, and naming an AI in ordinary text is fine.
Exit code: 0 clean, 1 attribution found, 2 the check could not run.
"""
import argparse
import re
import subprocess
import sys

MODEL = r"(?:[ -](?:opus|sonnet|haiku|fable))?(?: [\d.]+)?"
TOOL = (r"(?:claude(?: code)?|github copilot|copilot|openai codex|codex(?: cli)?|chatgpt|gemini(?: code assist| cli)?"
        r"|cursor(?: agent)?|devin(?: ai)?|aider|google antigravity|antigravity)")

# whole names only: a person called Claude Martin is not a tool
AI_NAME = re.compile(
    rf"(?i)^(?:(?:claude(?: code)?|github copilot|copilot|openai codex|codex(?: cli)?|chatgpt|gemini(?: code assist| cli)?"
    rf"|google antigravity|antigravity){MODEL}(?::\S+)?(?: \([^)]*\))?|claude (?:code|opus|sonnet|haiku|fable)\b.*"
    r"|(?:claude|copilot|copilot-swe-agent|devin-ai-integration|google-labs-jules|gemini-code-assist|openai-codex)\[bot\]"
    r"|cursor agent|devin ai|aider\b.*|.*\(aider\))$")
AI_MAIL = re.compile(
    r"(?i)^(?:noreply@(?:anthropic|openai)\.com|cursoragent@cursor\.com|copilot@github\.com|[^@]*@aider\.chat"
    r"|(?:\d+\+)?(?:copilot|claude\[bot\]|cursoragent|devin-ai-integration\[bot\]|google-labs-jules\[bot\]"
    r"|gemini-code-assist\[bot\])@users\.noreply\.github\.com)$")

TRAILER = re.compile(r"(?i)^\s*(?:co-authored-by|co-developed-by|assisted-by|generated-by|signed-off-by)\s*:\s*"
                     r"([^<]*?)\s*(?:<([^>]*)>)?\s*$")
GENERATED = re.compile(
    r"(?i)^\W*(?:this (?:commit|pr|pull request|change) was )?(?:generated|created|written|authored|made) (?:with|by|using) "
    rf"\[?{TOOL}{MODEL}(?:\]\([^)]*\)|\])?(?: \(https?://[^)]*\))?[\s.!]*$")
SESSION_TRAILER = re.compile(r"(?i)^\s*(?:claude|copilot|codex|gemini|cursor)-session(?:-url|-id)?\s*:")
LINK = (r"https?://(?:claude\.ai/(?:code/session_\w+|(?:share|chat)/[\w-]{8,})"
        r"|(?:chatgpt\.com|chat\.openai\.com)/(?:share|c|codex/tasks)/[\w-]{8,}"
        r"|gemini\.google\.com/(?:share|app)/\w{6,}|g\.co/gemini/share/\w+"
        r"|github\.com/(?:copilot|[\w.-]+/[\w.-]+)/(?:tasks|agents)/[\w-]{8,})[^\s)>\]]*")
SESSION_LINK = re.compile(rf"(?i){LINK}")
LINK_LINE = re.compile(rf"(?i)^\W*(?:(?:claude|copilot|codex|gemini)?(?: code)? ?(?:session|chat|conversation)\s*:?\s*)?"
                       rf"[<(\[]?{LINK}[>)\]]?\s*$")


def is_ai(name, mail=""):
    return bool(AI_NAME.match(name.strip()) or AI_MAIL.match(mail.strip()))


def _removable(line):
    """A line that is nothing but attribution."""
    trailer = TRAILER.match(line)
    if trailer and is_ai(trailer.group(1), trailer.group(2) or ""):
        return True
    return bool(GENERATED.match(line) or SESSION_TRAILER.match(line) or LINK_LINE.match(line))


def has_note(line):
    """Also a session link inside a sentence, which only a person can take out."""
    return _removable(line) or bool(SESSION_LINK.search(line))


def strip(message):
    """The message without attribution lines. What follows git's scissors line is not part of the message."""
    head, scissors, tail = message.partition("\n# ------------------------ >8 ------------------------")
    lines = head.split("\n")
    kept = [line for line in lines if not _removable(line)]
    if len(kept) == len(lines):
        return message
    text = "\n".join(kept).rstrip() + "\n"
    return text + (scissors + tail if scissors else "")


def _git(*args):
    res = subprocess.run(["git", *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if res.returncode:
        raise RuntimeError(f"git {args[0]}: {res.stderr.strip()[:300]}")
    return res.stdout


def check_commits(revisions):
    if revisions.startswith("-"):
        raise RuntimeError("expected a commit range")
    fields = _git("log", revisions, "--format=%H%x00%an%x00%ae%x00%cn%x00%ce%x00%B%x00", "--").split("\0")
    found = []
    for n in range(0, len(fields) - 1, 6):
        commit, author, mail, committer, cmail, body = fields[n:n + 6]
        where = f"Commit {commit.strip()[:10]}"
        found += [f"{where}: the {role} is an AI" for role, who in (("author", (author, mail)), ("committer", (committer, cmail)))
                  if is_ai(*who)]
        found += [f"{where}, message line {no}: AI attribution" for no, line in enumerate(body.split("\n"), 1) if has_note(line)]
    return found


def run_hook(path):
    with open(path, encoding="utf-8", errors="surrogateescape", newline="") as f:
        message = f.read()
    clean = strip(message)
    if clean != message:
        with open(path, "w", encoding="utf-8", errors="surrogateescape", newline="") as f:
            f.write(clean)
        print("Removed AI attribution from the commit message.", file=sys.stderr)
    found = []
    for role in ("AUTHOR", "COMMITTER"):
        ident = re.match(r"(.*) <(.*)>", _git("var", f"GIT_{role}_IDENT"))
        if ident and is_ai(*ident.groups()):
            found.append(f"The {role.lower()} of this commit is an AI. Commit under your own name (git config user.name).")
    return found


def main(argv=None):
    parser = argparse.ArgumentParser(description="Keeps AI attribution out of commits and pull requests.")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--hook", metavar="FILE", help="clean a commit message file")
    mode.add_argument("--commits", metavar="RANGE", help="check the commits of a range")
    mode.add_argument("--text", action="store_true", help="check text from stdin")
    args = parser.parse_args(argv)
    try:
        if args.hook:
            found = run_hook(args.hook)
        elif args.commits:
            found = check_commits(args.commits)
        else:
            found = [f"Line {no}: AI attribution" for no, line in enumerate(sys.stdin.read().splitlines(), 1) if has_note(line)]
    except (OSError, RuntimeError) as e:
        print(f"Check not possible: {e}", file=sys.stderr)
        return 2
    for line in found:
        print(line)
    if found:
        print("AI tools are never authors or co-authors here (see AGENTS.md).", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

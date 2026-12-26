// The rules for entries and plugin files that a machine can check. It reads the files and never runs them.
//   node tools/check.mjs                the entries and the files
//   node tools/check.mjs --base REF     also what changed since REF (CI)
// FROM_OTHERS=true: the change is not the maintainer's, so it may not set "verified".
// These are filters for mistakes, not a proof: a person still reads every new version.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const problems = [];

// The same forms the app accepts.
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
const LANGUAGES = ['de', 'en', 'fr', 'es'];
const PROVIDES = ['positions', 'transactions', 'documents'];
const MAX_LINE = 500;
const MAX_BYTES = 1_000_000;

const text = (v) => typeof v === 'string' && v.trim() !== '';
const listOf = (ok) => (v) => Array.isArray(v) && v.length > 0 && v.every((x) => text(x) && ok(x));
const FIELDS = {
  id: (v) => text(v) && ID.test(v),
  name: text,
  monogram: (v) => text(v) && v.length >= 2 && v.length <= 3,
  color: (v) => text(v) && /^#[0-9a-f]{6}$/i.test(v),
  author: text,
  version: (v) => text(v) && /^\d+\.\d+\.\d+$/.test(v),
  api: (v) => v === 1,
  status: (v) => v === 'verified' || v === 'unverified',
  description: (v) => !!v && Object.keys(v).sort().join() === [...LANGUAGES].sort().join() && LANGUAGES.every((l) => text(v[l])),
  provides: listOf((x) => PROVIDES.includes(x)),
  hosts: listOf((x) => HOST.test(x)),
};
const OPTIONAL = {
  resources: listOf((x) => HOST.test(x)),
  statements: listOf((x) => x === x.toLowerCase()),
};

const LOADED = [
  [/\beval\b|\bFunction\b/, 'code built from text (eval, Function)'],
  [/\bimport\s*\(|(?:^|;)\s*import\b[^(]*['"]|\bimportScripts\b|\brequire\s*\(/m, 'code loaded from elsewhere (import, require)'],
  [/createElement\s*\(\s*['"`]script|<script\b|\.src\s*=/i, 'a script or resource added to a page'],
  [/\bWebAssembly\b|\batob\s*\(|\bfromCharCode\b|(\\x[0-9a-f]{2}){4}|[A-Za-z0-9+/]{200}/i, 'packed or encoded content'],
  [/\bset(Timeout|Interval)\s*\(\s*['"`]/, 'code built from text (timer with a string)'],
];

function checkCode(id, code, hosts) {
  const file = `plugins/${id}.js`;
  if (Buffer.byteLength(code) > MAX_BYTES) problems.push(`${file}: larger than the app accepts`);
  const long = code.split('\n').findIndex((line) => line.length > MAX_LINE);
  if (long >= 0) problems.push(`${file}:${long + 1}: line longer than ${MAX_LINE} characters, is it minified?`);
  for (const [pattern, what] of LOADED) if (pattern.test(code)) problems.push(`${file}: ${what}`);

  const allowed = (host) => hosts.some((h) => host === h || host.endsWith(`.${h}`));
  // every address written out, also in comments; "//host" only at the start of a string;
  // slashes may be escaped
  for (const [, scheme, authority] of code.matchAll(/(?:\b(https?|wss?|ftp):|(?<=['"`]))(?:\\?\/){2}([^/?#'"`\s<>()\\,;]*)/gi)) {
    const host = authority.replace(/:\d+$/, '').toLowerCase();
    if (scheme && scheme.toLowerCase() !== 'https') problems.push(`${file}: only https, not ${scheme}://${authority}`);
    else if (!HOST.test(host)) problems.push(`${file}: the host of an address must be written out, not "${authority}"`);
    else if (!allowed(host)) problems.push(`${file}: ${host} is not in "hosts" of the entry`);
  }
}

const parts = (version) => String(version).split('.').map(Number);
const higher = (a, b) => {
  const [x, y] = [parts(a), parts(b)];
  const i = [0, 1, 2].find((n) => x[n] !== y[n]);
  return i !== undefined && x[i] > y[i];
};
// what a plugin does or may do: a change of it is a new version that nobody has read
const behaviour = (e) => JSON.stringify([e.api, e.provides, e.hosts, e.resources, e.statements]);

function checkChanges(ref, entries) {
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const base = git('merge-base', ref, 'HEAD').trim();
  const there = new Set(git('ls-tree', '-r', '--name-only', base).split('\n'));
  const before = there.has('plugins.json') ? JSON.parse(git('show', `${base}:plugins.json`)) : [];
  for (const e of entries) {
    const old = before.find((o) => o.id === e.id);
    const file = `plugins/${e.id}.js`;
    const changed = !old || !there.has(file) || git('show', `${base}:${file}`) !== read(file) || behaviour(old) !== behaviour(e);
    if (old && higher(old.version, e.version)) problems.push(`${e.id}: the version went down from ${old.version}`);
    if (changed) {
      if (old && !higher(e.version, old.version)) problems.push(`${e.id}: changed, so it needs a higher version than ${old.version}`);
      if (e.status !== 'unverified') problems.push(`${e.id}: changed, so "status" must be "unverified"`);
    } else {
      if (e.version !== old.version && e.status !== 'unverified') problems.push(`${e.id}: a new version starts as "unverified"`);
      if (process.env.FROM_OTHERS === 'true' && e.status === 'verified' && old.status !== 'verified') {
        problems.push(`${e.id}: only the maintainer sets "verified"`);
      }
    }
  }
}

const entries = JSON.parse(read('plugins.json'));
const ids = new Set();
for (const e of entries) {
  const name = e.id ?? '(entry without id)';
  for (const [key, ok] of Object.entries(FIELDS)) if (!ok(e[key])) problems.push(`${name}: "${key}" is missing or wrong`);
  for (const [key, ok] of Object.entries(OPTIONAL)) if (key in e && !ok(e[key])) problems.push(`${name}: "${key}" is wrong`);
  for (const key of Object.keys(e)) if (!Object.hasOwn(FIELDS, key) && !Object.hasOwn(OPTIONAL, key)) problems.push(`${name}: unknown field "${key}"`);
  if (ids.has(e.id)) problems.push(`${name}: listed twice`);
  ids.add(e.id);
}
for (const file of readdirSync(new URL('../plugins', import.meta.url))) {
  if (!(file.endsWith('.js') && ids.has(file.slice(0, -3)))) problems.push(`plugins/${file}: no entry in plugins.json names it`);
}
if (!problems.length) {
  for (const e of entries) {
    const code = read(`plugins/${e.id}.js`);
    // the phone hashes the decoded text: a byte order mark or a broken character would never match the checksum
    const raw = readFileSync(new URL(`../plugins/${e.id}.js`, import.meta.url));
    if (code.startsWith('\uFEFF') || !Buffer.from(code).equals(raw)) problems.push(`plugins/${e.id}.js: must be UTF-8 without a byte order mark`);
    checkCode(e.id, code, e.hosts);
  }
  const at = process.argv.indexOf('--base');
  if (at >= 0) {
    const ref = process.argv[at + 1];
    if (!ref || ref.startsWith('-')) problems.push('--base needs a commit');
    else checkChanges(ref, entries);
  }
}
for (const problem of problems) console.error(problem);
process.exit(problems.length ? 1 : 0);

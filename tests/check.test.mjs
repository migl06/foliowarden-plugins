// The rules of tools/check.mjs, run on a throwaway repository with an invented plugin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ENTRY = {
  id: 'muster', name: 'Muster', monogram: 'MU', color: '#123456', author: 'Alice', version: '1.0.0', api: 1, status: 'unverified',
  description: { de: 'x', en: 'x', fr: 'x', es: 'x' }, provides: ['positions'], hosts: ['broker.example'],
};
const CODE = "definePlugin({\n  async fetch(fw) { await fw.page.open('https://www.broker.example/login'); },\n});\n";

const repo = (t, entry = {}, code = CODE) => {
  const dir = mkdtempSync(join(tmpdir(), 'check-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const sub of ['tools', 'plugins']) mkdirSync(join(dir, sub));
  copyFileSync(fileURLToPath(new URL('../tools/check.mjs', import.meta.url)), join(dir, 'tools/check.mjs'));
  const write = (e = {}, c = code) => {
    writeFileSync(join(dir, 'plugins.json'), JSON.stringify([{ ...ENTRY, ...entry, ...e }]));
    writeFileSync(join(dir, 'plugins/muster.js'), c);
  };
  write();
  const git = (...args) => spawnSync('git', ['-C', dir, '-c', 'user.name=Alice', '-c', 'user.email=alice@example.com',
    '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', ...args]);
  const commit = () => { git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'base'); };
  const run = (args = [], env = {}) => spawnSync(process.execPath, [join(dir, 'tools/check.mjs'), ...args],
    { encoding: 'utf8', env: { ...process.env, FROM_OTHERS: '', ...env } });
  return { dir, write, commit, run };
};

const passes = (result) => assert.equal(result.status, 0, result.stderr);
const fails = (result, error) => { assert.equal(result.status, 1); assert.match(result.stderr, error); };

test('a plain plugin passes', (t) => passes(repo(t).run()));

for (const [name, entry, error] of [
  ['unknown field', { extra: 1 }, /unknown field "extra"/],
  ['unknown field named like a built-in', { constructor: 1 }, /unknown field "constructor"/],
  ['missing language', { description: { de: 'x', en: 'x' } }, /"description"/],
  ['host as address', { hosts: ['https://broker.example'] }, /"hosts"/],
  ['other status', { status: 'trusted' }, /"status"/],
  ['orders', { provides: ['orders'] }, /"provides"/],
  ['id as path', { id: '../x' }, /"id"/],
]) {
  test(`entry refused: ${name}`, (t) => fails(repo(t, entry).run(), error));
}

for (const [name, code, error] of [
  ['another host', "x('https://evil.example/a');", /evil\.example is not in "hosts"/],
  ['a host ending alike', "x('https://evilbroker.example');", /not in "hosts"/],
  ['a host starting alike', "x('https://broker.example.evil.test');", /not in "hosts"/],
  ['a user part', "x('https://broker.example@evil.test/');", /must be written out/],
  ['a computed host', 'x(`https://${host}/a`);', /must be written out/],
  ['a computed ending', 'x(`https://broker.example${more}`);', /must be written out/],
  ['no encryption', "x('http://broker.example');", /only https/],
  ['no scheme', "x('//evil.example/a');", /not in "hosts"/],
  ['eval', 'eval(a);', /code built from text/],
  ['indirect eval', '(0, eval)(a);', /code built from text/],
  ['Function under another name', 'const F = Function; F(a)();', /code built from text/],
  ['an import behind other code', "a(); import b from 'c';", /loaded from elsewhere/],
  ['another host with escaped slashes', String.raw`x('https:\/\/evil.example/a');`, /evil\.example is not in "hosts"/],
  ['a loaded module', 'await import(a);', /loaded from elsewhere/],
  ['a script tag', "document.createElement('script');", /added to a page/],
  ['encoded text', 'atob(a);', /packed or encoded/],
  ['minified code', `const a=1;${'a+=1;'.repeat(120)}`, /minified/],
]) {
  test(`code refused: ${name}`, (t) => fails(repo(t, {}, code).run(), error));
}

test('a file that is not plain UTF-8 is refused: the phone could not verify it', (t) => {
  fails(repo(t, {}, `\uFEFF${CODE}`).run(), /must be UTF-8/);
  fails(repo(t, {}, Buffer.concat([Buffer.from(`${CODE}// `), Buffer.from([0xfc])])).run(), /must be UTF-8/);
  passes(repo(t, {}, `${CODE}// ü €\n`).run());
});

test('a file without an entry is refused', (t) => {
  const { dir, run } = repo(t);
  writeFileSync(join(dir, 'plugins/helper.js'), '');
  fails(run(), /no entry/);
});

test('changed code needs a higher version and "unverified"', (t) => {
  const { write, commit, run } = repo(t, { status: 'verified' });
  commit();
  passes(run(['--base', 'HEAD']));
  write({}, `${CODE}// more\n`);
  fails(run(['--base', 'HEAD']), /higher version/);
  fails(run(['--base', 'HEAD']), /must be "unverified"/);
  write({ version: '1.0.1' }, `${CODE}// more\n`);
  fails(run(['--base', 'HEAD']), /must be "unverified"/);
  write({ version: '1.0.1', status: 'unverified' }, `${CODE}// more\n`);
  passes(run(['--base', 'HEAD']));
});

test('more hosts are a new version, a new description is not', (t) => {
  const { write, commit, run } = repo(t, { status: 'verified' });
  commit();
  write({ hosts: ['broker.example', 'other.example'] });
  fails(run(['--base', 'HEAD']), /higher version/);
  write({ description: { de: 'y', en: 'y', fr: 'y', es: 'y' } });
  passes(run(['--base', 'HEAD']));
});

test('versions never go down, a new one starts unverified', (t) => {
  const { write, commit, run } = repo(t);
  commit();
  write({ version: '0.9.0' });
  fails(run(['--base', 'HEAD']), /went down/);
  write({ version: '1.1.0', status: 'verified' });
  fails(run(['--base', 'HEAD']), /starts as "unverified"/);
});

test('only the maintainer sets verified', (t) => {
  const { write, commit, run } = repo(t);
  commit();
  write({ status: 'verified' });
  passes(run(['--base', 'HEAD']));
  fails(run(['--base', 'HEAD'], { FROM_OTHERS: 'true' }), /only the maintainer/);
});

test('a base that does not exist is an error', (t) => {
  const { commit, run } = repo(t);
  commit();
  assert.notEqual(run(['--base', '0'.repeat(40)]).status, 0);
});

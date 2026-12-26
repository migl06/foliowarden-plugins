// The checks of tools/release.mjs, run on a copy with an invented plugin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CODE = 'definePlugin({});\n';

const repo = (t, { entry = {}, code = CODE } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'release-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const sub of ['tools', 'plugins']) mkdirSync(join(dir, sub));
  copyFileSync(fileURLToPath(new URL('../tools/release.mjs', import.meta.url)), join(dir, 'tools/release.mjs'));
  const sha256 = createHash('sha256').update(code).digest('hex');
  const plugin = { id: 'muster', version: '1.2.0', size: Buffer.byteLength(code), sha256, ...entry };
  writeFileSync(join(dir, 'index.json'), JSON.stringify({ format: 1, plugins: [plugin] }));
  writeFileSync(join(dir, 'plugins/muster.js'), code);
  const run = (...args) => spawnSync(process.execPath, [join(dir, 'tools/release.mjs'), ...args], { encoding: 'utf8' });
  const taken = (lines) => {
    writeFileSync(join(dir, 'taken'), lines);
    return run('muster', '--taken', join(dir, 'taken'));
  };
  return { dir, run, taken };
};

test('a matching file gives the tag', (t) => {
  const { run } = repo(t);
  const result = run('muster');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, 'muster-1.2.0\n');
});

test('a changed file, an unknown id and a path as id are refused', (t) => {
  const { dir, run } = repo(t);
  for (const id of ['other', '../muster', '']) assert.equal(run(id).status, 1, id);
  writeFileSync(join(dir, 'plugins/muster.js'), CODE.replace('{}', '[]'));  // same size, other checksum
  assert.match(run('muster').stderr, /does not match index\.json/);
});

test('a bad version or a file the app would not install is refused', (t) => {
  assert.equal(repo(t, { entry: { version: '1.2' } }).run('muster').status, 1);
  assert.equal(repo(t, { code: 'x'.repeat(1_000_001) }).run('muster').status, 1);
});

test('an existing tag or release is never replaced', (t) => {
  const { taken } = repo(t);
  for (const lines of ['refs/tags/muster-1.2.0\n', 'muster-1.1.0\nmuster-1.2.0\n']) {
    const result = taken(lines);
    assert.equal(result.status, 1, lines);
    assert.equal(result.stdout, '');
  }
  assert.equal(taken('refs/tags/muster-1.2.01\nmuster-1.1.0\n').status, 0);
  assert.equal(taken('').status, 0);
});

test('the workflow runs plugin code only without write access', () => {
  const workflow = readFileSync(new URL('../.github/workflows/release.yml', import.meta.url), 'utf8');
  const [top, check, draft] = workflow.split(/^  (?:check|draft):$/m);
  assert.match(top, /^permissions:\n  contents: read$/m);
  assert.match(check, /node --test/);
  assert.doesNotMatch(check, /contents: write|github\.token|secrets\./);
  assert.match(draft, /needs: check/);
  assert.match(draft, /contents: write/);
  assert.doesNotMatch(draft, /node --test/);
});

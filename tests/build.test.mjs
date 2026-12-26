// The checks of tools/build.mjs, run on a copy with an invented plugin and generated images.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Only the header the build reads, not an image a viewer would open.
const png = (width, height, size = 33) => {
  const body = Buffer.alloc(size);
  body.write('\x89PNG\r\n\x1a\n\0\0\0\x0dIHDR', 'latin1');
  body.writeUInt32BE(width, 16);
  body.writeUInt32BE(height, 20);
  return body;
};

const repo = (t, { entry = {}, icon } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'build-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const sub of ['tools', 'plugins', 'icons']) mkdirSync(join(dir, sub));
  copyFileSync(fileURLToPath(new URL('../tools/build.mjs', import.meta.url)), join(dir, 'tools/build.mjs'));
  writeFileSync(join(dir, 'plugins.json'), JSON.stringify([{ id: 'muster', hosts: ['broker.example'], ...entry }]));
  writeFileSync(join(dir, 'plugins/muster.js'), 'definePlugin({});\n');
  if (icon) writeFileSync(join(dir, 'icons/muster.png'), icon);
  const run = (...args) => spawnSync(process.execPath, [join(dir, 'tools/build.mjs'), ...args], { encoding: 'utf8' });
  const built = () => JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')).plugins[0];
  return { dir, run, built };
};

test('no logo, no resources: neither field', (t) => {
  const { run, built } = repo(t);
  assert.equal(run().status, 0);
  assert.equal('icon' in built(), false);
  assert.equal('resources' in built(), false);
});

test('a square PNG of up to 100 KB is listed with its checksum', (t) => {
  const icon = png(64, 64, 100_000);
  const { dir, run, built } = repo(t, { icon });
  assert.equal(run().status, 0);
  assert.deepEqual(built().icon, { path: 'icons/muster.png', sha256: createHash('sha256').update(icon).digest('hex') });
  assert.equal(run('--check').status, 0);
  writeFileSync(join(dir, 'icons/muster.png'), png(32, 32));
  assert.match(run('--check').stderr, /out of date/);
});

for (const [name, icon, error] of [
  ['another format', Buffer.from('GIF89a, not a PNG at all'), /not a PNG/],
  ['a cut off file', png(64, 64).subarray(0, 20), /not a PNG/],
  ['too large', png(64, 64, 100_001), /larger than 100 KB/],
  ['not square', png(64, 32), /not square/],
  ['without size', png(0, 0), /not square/],
]) {
  test(`logo refused: ${name}`, (t) => {
    const { run } = repo(t, { icon });
    const result = run();
    assert.equal(result.status, 1);
    assert.match(result.stderr, error);
  });
}

test('a hand-written icon is refused', (t) => {
  const { run } = repo(t, { entry: { icon: { path: 'icons/other.png', sha256: '0'.repeat(64) } } });
  assert.match(run().stderr, /do not write "icon"/);
});

test('resources are passed through', (t) => {
  const resources = ['cdn.broker.example', 'static-1.example'];
  const { run, built } = repo(t, { entry: { resources } });
  assert.equal(run().status, 0);
  assert.deepEqual(built().resources, resources);
});

test('resources that are not host names are refused', (t) => {
  for (const resources of ['broker.example', [], null, [1], [['broker.example']], ['https://broker.example'], ['broker.example/x'],
    ['*.broker.example'], ['Broker.example'], ['localhost'], ['broker.example\n']]) {
    const { run } = repo(t, { entry: { resources } });
    assert.match(run().stderr, /list of host names/, JSON.stringify(resources));
  }
});

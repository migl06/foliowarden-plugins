// Writes index.json, what the shop of the app reads: the entries of plugins.json with the checksum and size of each file.
//   node tools/build.mjs           write it
//   node tools/build.mjs --check   fail if it is out of date
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root));
const plugins = JSON.parse(read('plugins.json')).map((p) => {
  const body = read(`plugins/${p.id}.js`);
  return { ...p, size: body.length, sha256: createHash('sha256').update(body).digest('hex') };
});
const out = `${JSON.stringify({ format: 1, plugins }, null, 2)}\n`;
if (process.argv.includes('--check')) {
  if (read('index.json').toString() !== out) { console.error('index.json is out of date: node tools/build.mjs'); process.exit(1); }
} else writeFileSync(new URL('index.json', root), out);

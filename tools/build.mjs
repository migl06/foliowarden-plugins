// Writes index.json, what the shop of the app reads: the entries of plugins.json with the checksum and size of each file,
// and path and checksum of the logo icons/<id>.png if there is one.
//   node tools/build.mjs           write it
//   node tools/build.mjs --check   fail if it is out of date
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root));
const sha256 = (body) => createHash('sha256').update(body).digest('hex');
const fail = (message) => { console.error(message); process.exit(1); };
// The same form the app accepts for hosts.
const HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
const MAX_ICON = 100_000;
const PNG = Buffer.from('\x89PNG\r\n\x1a\n\0\0\0\x0dIHDR', 'latin1');  // signature and start of the first chunk

const iconOf = (id) => {
  const path = `icons/${id}.png`;
  if (!existsSync(new URL(path, root))) return undefined;
  const body = read(path);
  if (body.length < 24 || !body.subarray(0, PNG.length).equals(PNG)) fail(`${path} is not a PNG`);
  if (body.length > MAX_ICON) fail(`${path} is larger than 100 KB`);
  const [width, height] = [body.readUInt32BE(16), body.readUInt32BE(20)];
  if (!width || width !== height) fail(`${path} is not square: ${width}x${height}`);
  return { path, sha256: sha256(body) };
};

const plugins = JSON.parse(read('plugins.json')).map((p) => {
  if ('icon' in p) fail(`${p.id}: do not write "icon" into plugins.json, add icons/${p.id}.png`);
  const { resources } = p;
  if (resources !== undefined && !(Array.isArray(resources) && resources.length
      && resources.every((h) => typeof h === 'string' && HOST.test(h)))) {
    fail(`${p.id}: "resources" must be a list of host names`);
  }
  const body = read(`plugins/${p.id}.js`);
  const icon = iconOf(p.id);
  return { ...p, size: body.length, sha256: sha256(body), ...(icon && { icon }) };
});
const out = `${JSON.stringify({ format: 1, plugins }, null, 2)}\n`;
if (process.argv.includes('--check')) {
  if (read('index.json').toString() !== out) { console.error('index.json is out of date: node tools/build.mjs'); process.exit(1); }
} else writeFileSync(new URL('index.json', root), out);

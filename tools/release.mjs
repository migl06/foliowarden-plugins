// Checks that a plugin can be released and prints the tag of the release, <id>-<version>. Run by the release workflow.
//   node tools/release.mjs <id>                  check plugins/<id>.js against index.json
//   node tools/release.mjs <id> --taken <file>   also fail if the tag is listed in the file, one tag or ref per line
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const fail = (message) => { console.error(message); process.exit(1); };
// The same forms and limit as in backend/plugins.py of the app.
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const VERSION = /^\d+\.\d+\.\d+$/;
const MAX_BYTES = 1_000_000;

const [id = '', option, taken] = process.argv.slice(2);
if (!ID.test(id)) fail(`not a plugin id: ${JSON.stringify(id)}`);
const entries = JSON.parse(readFileSync(new URL('index.json', root))).plugins.filter((p) => p.id === id);
if (entries.length !== 1) fail(`${id}: index.json has ${entries.length} entries, expected 1`);
const [{ version, size, sha256 }] = entries;
if (!VERSION.test(version)) fail(`${id}: not a version: ${JSON.stringify(version)}`);
const body = readFileSync(new URL(`plugins/${id}.js`, root));
if (body.length > MAX_BYTES) fail(`${id}: the app does not install more than ${MAX_BYTES} bytes`);
if (body.length !== size || createHash('sha256').update(body).digest('hex') !== sha256) {
  fail(`${id}: plugins/${id}.js does not match index.json: node tools/build.mjs`);
}
const tag = `${id}-${version}`;
if (option !== undefined) {
  if (option !== '--taken' || !taken) fail('usage: node tools/release.mjs <id> [--taken <file>]');
  const names = readFileSync(taken, 'utf8').split('\n').map((line) => line.trim().replace(/^refs\/tags\//, ''));
  if (names.includes(tag)) fail(`${tag} already has a tag or a release. It is never replaced: raise the version.`);
}
console.log(tag);

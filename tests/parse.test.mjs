// What the plugins make of the texts on a page. All data is invented.   node --test 'tests/*.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const load = (id) => {
  const box = { module: { exports: {} }, definePlugin: (p) => { box.plugin = p; } };
  vm.runInNewContext(readFileSync(new URL(`../plugins/${id}.js`, import.meta.url), 'utf8'), box);
  assert.equal(typeof box.plugin.fetch, 'function');
  return box.module.exports;
};
const plain = (v) => JSON.parse(JSON.stringify(v));

test('ING: rows of the depot page', () => {
  const { positionsOf } = load('ing');
  assert.deepEqual(plain(positionsOf([{ id: 'XX0000000001', isIsin: true, text: 'Muster ETF\nISIN XX0000000001\n12,5 Stück\nEinstand 80,00 EUR\nWert 1.250,00 EUR' },
    { id: 'ABC123', isIsin: false, text: 'WKN: ABC123\nohne Zahl' }])),
  [{ isin: 'XX0000000001', wkn: '', name: 'Muster ETF', shares: 12.5, price: 100, buy_price: 80 }]);
});

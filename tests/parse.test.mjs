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

test('Traders Place: bookings', () => {
  const { transactionsOf } = load('traders-place');
  const rows = [['05.01.2026', 'MUSTER AG NA O.N. XX0000000001', '1.010,5 Stk. 100,25', '1,20 EUR 0,99 EUR', '1.000,00 EUR -1.234,56 EUR', 'Verkauf 111.222'],
    ['Datum', 'Name', 'Stk', '', '', ''], ['05.01.2026', 'ohne ISIN', '1 Stk. 1,00', '', '', 'Kauf 1']];
  assert.deepEqual(plain(transactionsOf(rows)), [{ isin: 'XX0000000001', name: 'MUSTER AG NA', type: 'SELL', shares: 1010.5, price: 100.25, total_amount: 1234.56, fees: 0.99,
    taxes: 1.2, date: '05.01.2026', order_no: '111222', source: 'Depotumsätze' }]);
});
test('Traders Place: positions with the purchase price out of the gain', () => {
  const { positionsOf } = load('traders-place');
  assert.deepEqual(plain(positionsOf([{ name: 'Muster AG', shares: '10 Stk.', value: '1.200,00 EUR', gain: '20,00 %' }, { name: 'x', shares: '0', value: '', gain: '' }])),
    [{ name: 'Muster AG', shares: 10, price: 120, buy_price: 100 }]);
});
test('Traders Place: country code of the mobile number', () => {
  const { mobile } = load('traders-place');
  assert.deepEqual(['0170 1234567', '+49 170-1234567', '0043 660 123'].map((n) => plain(mobile(n))),
    [{ country: '0049', number: '01701234567' }, { country: '0049', number: '1701234567' }, { country: '0043', number: '660123' }]);
});
test('ING: rows of the depot page', () => {
  const { positionsOf } = load('ing');
  assert.deepEqual(plain(positionsOf([{ id: 'XX0000000001', isIsin: true, text: 'Muster ETF\nISIN XX0000000001\n12,5 Stück\nEinstand 80,00 EUR\nWert 1.250,00 EUR' },
    { id: 'ABC123', isIsin: false, text: 'WKN: ABC123\nohne Zahl' }])),
  [{ isin: 'XX0000000001', wkn: '', name: 'Muster ETF', shares: 12.5, price: 100, buy_price: 80 }]);
});

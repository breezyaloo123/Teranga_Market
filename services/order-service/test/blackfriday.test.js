'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { applyPromotionToLines } = require('../src/utils/discounts');

test('PCT_OFF applique la remise Black Friday sur chaque ligne', () => {
  const lines = [
    { id: '1', product_id: '1001', quantity: 2, unit: 5000 }, // 10000
    { id: '2', product_id: '1002', quantity: 1, unit: 3000 }, // 3000
  ];
  const res = applyPromotionToLines(lines, { promo_id: 'BF2026', promo_type: 'PCT_OFF', discount_value: 30 });
  assert.strictEqual(res.grossTotal, 13000);
  assert.strictEqual(res.discountTotal, 3900);
  assert.strictEqual(res.netTotal, 9100);
  assert.strictEqual(res.lines[0].promo_id, 'BF2026');
  assert.strictEqual(res.lines[0].discount, 3000);
  assert.strictEqual(res.lines[1].discount, 900);
});

test('FLAT_OFF ne dépasse jamais (grossTotal - 1) centime', () => {
  const lines = [{ id: '1', product_id: '1001', quantity: 1, unit: 1000 }];
  const res = applyPromotionToLines(lines, { promo_id: 'BF-FLAT', promo_type: 'FLAT_OFF', discount_value: 20 });
  assert.strictEqual(res.discountTotal, 999);
  assert.strictEqual(res.netTotal, 1);
});

test('Sans promo active, remise à zéro', () => {
  const lines = [{ id: '1', product_id: '1001', quantity: 1, unit: 4500 }];
  const res = applyPromotionToLines(lines, null);
  assert.strictEqual(res.discountTotal, 0);
  assert.strictEqual(res.netTotal, 4500);
});

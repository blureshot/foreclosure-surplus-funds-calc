'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const s = require('../src/surplus.js');
const csv = fs.readFileSync(path.join(__dirname, '..', 'examples', 'claims.csv'), 'utf8');

test('money and csv parsing', () => {
  assert.strictEqual(s.money('$148,900.00'), 148900);
  assert.strictEqual(s.money('(250)'), -250);
  assert.throws(() => s.money('abc'));
  assert.deepStrictEqual(s.parseCSV('a,"b, c","d ""q"""\n# skip\n\n1,2,3'), [['a', 'b, c', 'd "q"'], ['1', '2', '3']]);
  assert.strictEqual(s.fmtMoney(1234567.5), '$1,234,567.50');
});

test('claims with header, per diem interest', () => {
  const { claims, errors } = s.parseClaims(csv);
  assert.strictEqual(errors.length, 0);
  assert.strictEqual(claims.length, 6);
  assert.strictEqual(claims[1].amount, 150933); // 148900 + 21.40 x 95
  assert.strictEqual(claims[1].interest, 2033);
});

test('claims without a header: claimant,position,amount', () => {
  const r = s.parseClaims('Bank,1,100000\nbad,1,x\nHOA,2,2500');
  assert.strictEqual(r.claims.length, 2); assert.strictEqual(r.errors.length, 1); assert.strictEqual(r.errors[0].line, 2);
});

test('surplus when the sale beats all claims', () => {
  const w = s.waterfall(s.parseClaims(csv).claims, 240000, { costs: 3500 });
  assert.strictEqual(w.netProceeds, 236500);
  assert.strictEqual(w.totalClaims, 215242.5);
  assert.strictEqual(w.surplus, 21257.5);
  assert.strictEqual(w.breakEven, 218742.5);
  assert.ok(w.claims.every((c) => c.status === 'paid in full'));
});

test('juniors wiped out, equal position pro rata', () => {
  const claims = s.parseClaims(csv).claims;
  const w = s.waterfall(claims, 200000, { costs: 3500 });
  assert.strictEqual(w.surplus, 0);
  const second = w.claims.find((c) => c.name === 'Second mortgage');
  assert.strictEqual(second.paid, 34837); assert.strictEqual(second.status, 'partly paid');
  assert.strictEqual(w.claims.filter((c) => c.status === 'wiped out').length, 2);
  const p = s.waterfall(claims, 215000, { costs: 3500 }).claims.filter((c) => c.position === 4);
  assert.strictEqual(p[0].paid, 6754.5); assert.strictEqual(p[1].paid, 4503);
  // a third-way split stays exact to the cent
  const t = s.waterfall(s.parseClaims('A,1,100\nB,1,100\nC,1,100').claims, 100);
  assert.strictEqual(t.claims.reduce((a, c) => a + c.paid, 0), 100);
});

test('costs larger than the sale and clearing bids', () => {
  const w = s.waterfall(s.parseClaims('Bank,1,1000').claims, 500, { costs: 800 });
  assert.strictEqual(w.netProceeds, 0); assert.strictEqual(w.claims[0].status, 'wiped out');
  const b = s.clearingBids(s.parseClaims(csv).claims, 3500);
  assert.deepStrictEqual(b.map((x) => x.bidToClear), [9980, 160913, 165163, 203742.5, 218742.5]);
});

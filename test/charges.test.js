import test from 'node:test'; import assert from 'node:assert/strict';
import { catalog, chargeItems, chargeErrors, changeFor, findItem, KINDS } from '../src/charges.js';

test('every charge kind has priced items', () => {
  for (const k of KINDS) {
    const items = catalog(k);
    assert.ok(items.length > 0, k);
    assert.ok(items.every((x) => x.name && x.price > 0), k);
  }
  assert.equal(findItem('lab', 'a1c').price, 220);
  assert.equal(findItem('lab', 'a1c', 'ar').name, 'السكر التراكمي');
  assert.equal(findItem('nope', 'a1c'), null);
});

test('the charge line and the doctor fee become separate invoice lines', () => {
  const items = chargeItems({ name: 'Fasting glucose', qty: 2, price: 40, fee: 300 });
  assert.deepEqual(items, [{ desc: 'Fasting glucose', qty: 2, price: 40 }, { desc: "Doctor's fee", qty: 1, price: 300 }]);
  assert.equal(chargeItems({ name: 'X', qty: 0, price: 10, fee: 0 }).length, 1);
  assert.equal(chargeItems({ name: 'X', qty: 1, price: 10, fee: 0 })[0].qty, 1);
  assert.equal(chargeItems({ name: 'X', price: 10, fee: 0 }).length, 1);
  assert.deepEqual(chargeItems({ name: '', price: 10, fee: 0 }), []);
});

test('the guard stops a charge that cannot be recorded', () => {
  const ok = { patientId: 'p1', name: 'X-ray', qty: 1, price: 150, received: 150, total: 171 };
  assert.deepEqual(chargeErrors(ok), []);
  assert.deepEqual(chargeErrors({ ...ok, patientId: '' }), ['Choose a patient first.']);
  assert.deepEqual(chargeErrors({ ...ok, name: '' }), ['Pick what you are charging for.']);
  assert.deepEqual(chargeErrors({ ...ok, qty: 0 }), ['The quantity has to be at least one.']);
  assert.deepEqual(chargeErrors({ ...ok, received: 200 }), ['The amount received is more than the total.']);
  assert.deepEqual(chargeErrors({ ...ok, received: -5 }).includes('The amount received cannot be negative.'), true);
});

test('change is the difference, never negative, to the piastre', () => {
  assert.equal(changeFor(200, 171), 29);
  assert.equal(changeFor(171, 171), 0);
  assert.equal(changeFor(100, 171), 0);
  assert.equal(changeFor(200.55, 171.3), 29.25);
});

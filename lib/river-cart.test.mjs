import test from 'node:test';
import assert from 'node:assert/strict';
import { addRiverCartItem, normalizeRiverCart, updateRiverCartQuantity, removeRiverCartItem, riverCartSubtotal, readRiverCart, readRiverCartFromStorages, writeRiverCart, canIncreaseRiverCartItem } from './river-cart.mjs';

test('normalizes invalid items and quantities', () => {
  assert.deepEqual(normalizeRiverCart([{ id: 'a', quantity: 0, price: '2' }, null, { price: 3 }, { id: 'b', quantity: 2.7, price: 'bad' }]), [
    { id: 'a', quantity: 1, price: 2, title: 'Prodotto', variantName: null },
    { id: 'b', quantity: 2, price: 0, title: 'Prodotto', variantName: null },
  ]);
});

test('adds and merges same item, but keeps variants separate', () => {
  const next = addRiverCartItem([{ id: 'a', quantity: 1, price: 10 }], { id: 'a', quantity: 2, price: 10 });
  assert.equal(next[0].quantity, 3);
  const variants = addRiverCartItem(next, { id: 'a', variantName: 'Blu', quantity: 1, price: 10 });
  assert.equal(variants.length, 2);
});

test('caps merged and edited quantity at stock', () => {
  const next = addRiverCartItem([{ id: 'a', quantity: 2, stock: 3 }], { id: 'a', quantity: 2, stock: 3 });
  assert.equal(next[0].quantity, 3);
  assert.equal(updateRiverCartQuantity(next, 'a', null, 9)[0].quantity, 3);
});

test('does not allow increasing zero-stock items, allows unknown stock, and respects limits', () => {
  assert.equal(canIncreaseRiverCartItem({ quantity: 1, stock: 0 }), false);
  assert.equal(canIncreaseRiverCartItem({ quantity: 1, stock: '0' }), false);
  assert.equal(canIncreaseRiverCartItem({ quantity: 1, stock: 2 }), true);
  assert.equal(canIncreaseRiverCartItem({ quantity: 2, stock: 2 }), false);
  assert.equal(canIncreaseRiverCartItem({ quantity: 1, stock: null }), true);
  assert.equal(canIncreaseRiverCartItem({ quantity: 1 }), true);
});

test('removes only the requested variant', () => {
  const items = [{ id: 'a', variantName: 'Blu' }, { id: 'a', variantName: 'Rosso' }];
  assert.deepEqual(removeRiverCartItem(items, 'a', 'Blu').map((x) => x.variantName), ['Rosso']);
});


test('reads the primary cart and falls back to session storage when empty or unavailable', () => {
  const storage = (value) => ({ getItem: () => JSON.stringify(value) });
  const primaryEmpty = storage([]);
  const fallback = storage([{ id: 'session-item', price: 3, quantity: 2 }]);
  assert.equal(readRiverCartFromStorages(primaryEmpty, fallback)[0].id, 'session-item');
  const primary = storage([{ id: 'local-item', price: 2, quantity: 1 }]);
  assert.equal(readRiverCartFromStorages(primary, fallback)[0].id, 'local-item');
  const unavailable = { getItem() { throw new Error('storage blocked'); } };
  assert.equal(readRiverCartFromStorages(unavailable, fallback)[0].id, 'session-item');
  assert.deepEqual(readRiverCartFromStorages(storage([]), storage([])), []);
});

test('calculates subtotal and reads/writes storage safely', () => {
  const items = [{ id: 'a', price: 2.5, quantity: 2 }, { id: 'b', price: 4, quantity: 1 }];
  assert.equal(riverCartSubtotal(items), 9);
  const data = new Map();
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  writeRiverCart(storage, items);
  assert.equal(readRiverCart(storage).length, 2);
  storage.setItem('riverspend-cart', '{bad');
  assert.deepEqual(readRiverCart(storage), []);
});

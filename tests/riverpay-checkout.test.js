'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { euroToCents, sellerOwnsWholeOrder, calculateSellerQuote } = require('../lib/riverpay-checkout');

const sellerId = 'seller-1';
const items = [
  { product_id: 'p1', seller_id: null, quantity: 2, unit_price: 10.25, subtotal: 20.50 },
  { product_id: 'p2', seller_id: sellerId, quantity: 1, unit_price: 4.50, subtotal: 4.50 }
];
const products = [
  { id: 'p1', seller_id: sellerId },
  { id: 'p2', seller_id: sellerId }
];
const order = {
  status: 'pending_shipping_quote',
  payment_status: 'unpaid',
  subtotal: 25,
  donation_total: 1.25
};

test('converte euro in centesimi senza errori floating point', () => {
  assert.equal(euroToCents(10.01) + euroToCents(0.09), 1010);
  assert.equal(euroToCents('0'), 0);
});

test('accetta un preventivo solo quando tutti gli articoli appartengono allo stesso venditore', () => {
  assert.equal(sellerOwnsWholeOrder({ items, products, sellerId }), true);
  assert.equal(sellerOwnsWholeOrder({ items, products, sellerId: 'seller-2' }), false);
  assert.equal(sellerOwnsWholeOrder({ items: [], products, sellerId }), false);
});

test('calcola il totale finale usando centesimi interi', () => {
  assert.deepEqual(calculateSellerQuote({ order, items, products, sellerId, shippingTotal: '3.50' }), {
    subtotal: 25,
    shippingTotal: 3.5,
    donationTotal: 1.25,
    total: 29.75
  });
});

test('rifiuta ordini già confermati o pagati', () => {
  assert.throws(() => calculateSellerQuote({
    order: { ...order, status: 'pending' }, items, products, sellerId, shippingTotal: 3
  }), /non più disponibile/);
});

test('rifiuta ordini con più venditori o importi incoerenti', () => {
  assert.throws(() => calculateSellerQuote({
    order, items: [...items, { product_id: 'p3', quantity: 1, unit_price: 1, subtotal: 1 }],
    products: [...products, { id: 'p3', seller_id: 'seller-2' }], sellerId, shippingTotal: 3
  }), /multi-venditore/);
  assert.throws(() => calculateSellerQuote({
    order, items: [{ ...items[0], subtotal: 20.49 }, items[1]], products, sellerId, shippingTotal: 3
  }), /riga ordine non coerente/);
});

test('rifiuta importi negativi o spedizioni eccessive', () => {
  assert.throws(() => euroToCents(-1), /Importo non valido/);
  assert.throws(() => calculateSellerQuote({ order, items, products, sellerId, shippingTotal: 1001 }), /Importo non valido/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { orderStatusLabel, paymentStatusLabel, formatOrderMoney, formatOrderDate } from './river-orders.mjs';

test('known order and payment statuses are localized', () => {
  assert.equal(orderStatusLabel('pending_shipping_quote'), 'In attesa della conferma spedizione');
  assert.equal(paymentStatusLabel('unpaid'), 'Non pagato');
});

test('unknown status is safely readable and missing status has a fallback', () => {
  assert.equal(orderStatusLabel('waiting_for_seller'), 'waiting for seller');
  assert.equal(paymentStatusLabel(''), 'Da verificare');
});

test('money formatting rejects invalid values and formats EUR', () => {
  assert.match(formatOrderMoney(12.5), /12,50/);
  assert.equal(formatOrderMoney('not-a-number'), '—');
});

test('date formatting handles valid and invalid values', () => {
  assert.notEqual(formatOrderDate('2026-11-29T12:00:00Z'), 'Data non disponibile');
  assert.equal(formatOrderDate('not-a-date'), 'Data non disponibile');
});

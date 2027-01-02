const test = require('node:test');
const assert = require('node:assert/strict');
const { paidOrderDuplicateResult, isCheckoutAmountValid } = require('../lib/riverpay/webhook-idempotency.cjs');

test('acknowledges the same paid Stripe session without reprocessing', () => {
  const result = paidOrderDuplicateResult(
    { id: 'order-1', payment_status: 'paid' },
    { order_reference: 'order-1', status: 'paid', provider: 'stripe' },
    null
  );
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { received: true, duplicate: true });
});

test('rejects a paid order linked to a different order reference', () => {
  const result = paidOrderDuplicateResult(
    { id: 'order-1', payment_status: 'paid' },
    { order_reference: 'order-2', status: 'paid', provider: 'stripe' },
    null
  );
  assert.equal(result.status, 409);
});

test('rejects a recorded payment that is not paid or not Stripe', () => {
  for (const payment of [
    { order_reference: 'order-1', status: 'pending', provider: 'stripe' },
    { order_reference: 'order-1', status: 'paid', provider: 'sandbox' }
  ]) {
    assert.equal(paidOrderDuplicateResult(
      { id: 'order-1', payment_status: 'paid' }, payment, null
    ).status, 409);
  }
});

test('returns 409 when no matching payment record exists', () => {
  assert.equal(paidOrderDuplicateResult(
    { id: 'order-1', payment_status: 'paid' }, null, null
  ).status, 409);
});

test('returns 500 when the payment lookup fails', () => {
  assert.equal(paidOrderDuplicateResult(
    { id: 'order-1', payment_status: 'paid' }, null, { message: 'database unavailable' }
  ).status, 500);
});

test('does not classify an unpaid order as a duplicate', () => {
  assert.equal(paidOrderDuplicateResult(
    { id: 'order-1', payment_status: 'unpaid' },
    { order_reference: 'order-1', status: 'paid', provider: 'stripe' },
    null
  ).status, 409);
});

test('accepts an exact amount and currency match', () => {
  assert.equal(isCheckoutAmountValid(
    { amount_total: 1299, currency: 'eur' },
    { total: 12.99, currency: 'EUR' }
  ), true);
});

test('rejects an amount mismatch', () => {
  assert.equal(isCheckoutAmountValid(
    { amount_total: 1300, currency: 'eur' },
    { total: 12.99, currency: 'EUR' }
  ), false);
});

test('rejects a currency mismatch', () => {
  assert.equal(isCheckoutAmountValid(
    { amount_total: 1299, currency: 'usd' },
    { total: 12.99, currency: 'EUR' }
  ), false);
});

test('rejects a non-finite expected amount', () => {
  assert.equal(isCheckoutAmountValid(
    { amount_total: 1299, currency: 'eur' },
    { total: 'not-a-number', currency: 'EUR' }
  ), false);
});

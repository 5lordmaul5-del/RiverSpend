import test from 'node:test';
import assert from 'node:assert/strict';
import { RIVERSPEND_EVENT_DAYS, normalizeRiverSpendEventDays, isMissingRiverSpendEventDaysColumnError } from '../lib/marketplace/event-days.mjs';

test('RiverSpend exposes the eight supported Event Days identifiers', () => {
  assert.deepEqual(RIVERSPEND_EVENT_DAYS.map((event) => event.id), [
    'valentines', 'womens-day', 'easter', 'mothers-day',
    'fathers-day', 'halloween', 'christmas', 'new-year'
  ]);
});

test('Event Days metadata is normalized, deduplicated and allowlisted', () => {
  assert.deepEqual(normalizeRiverSpendEventDays([
    ' Valentines ', 'halloween', 'HALLOWEEN', 'unknown', 42, null, 'Christmas'
  ]), ['valentines', 'halloween', 'christmas']);
});

test('missing or malformed Event Days metadata safely becomes an empty list', () => {
  assert.deepEqual(normalizeRiverSpendEventDays(undefined), []);
  assert.deepEqual(normalizeRiverSpendEventDays('halloween'), []);
  assert.deepEqual(normalizeRiverSpendEventDays([{}, 'not-an-event']), []);
});

test('catalog fallback is limited to the missing Event Days column', () => {
  assert.equal(isMissingRiverSpendEventDaysColumnError({
    code: '42703',
    message: 'column products.event_days does not exist'
  }), true);
  assert.equal(isMissingRiverSpendEventDaysColumnError({
    code: 'PGRST204',
    message: "Could not find the 'event_days' column in the schema cache"
  }), true);
  assert.equal(isMissingRiverSpendEventDaysColumnError({
    code: '42703',
    message: 'column products.price does not exist'
  }), false);
  assert.equal(isMissingRiverSpendEventDaysColumnError({
    code: '42501',
    message: 'permission denied for table products'
  }), false);
});

'use strict';

const CURRENCY_RE = /^[A-Z]{3}$/;
const SIDES = new Set(['debit', 'credit']);

function assertText(value, label, max = 160) {
  if (typeof value !== 'string' || value.trim() === '' || value.length > max) {
    throw new Error(`${label} non valido.`);
  }
  return value.trim();
}

function normalizePosting(posting, currency) {
  if (!posting || typeof posting !== 'object') throw new Error('Registrazione non valida.');
  const accountId = assertText(posting.accountId, 'Conto');
  const side = String(posting.side || '').toLowerCase();
  if (!SIDES.has(side)) throw new Error('Direzione contabile non valida.');
  if (!Number.isSafeInteger(posting.amountMinor) || posting.amountMinor <= 0) {
    throw new Error('Importo in unità minori non valido.');
  }
  const postingCurrency = String(posting.currency || currency).toUpperCase();
  if (!CURRENCY_RE.test(postingCurrency) || postingCurrency !== currency) {
    throw new Error('Valuta non valida o non uniforme.');
  }
  return Object.freeze({ accountId, side, amountMinor: posting.amountMinor, currency: postingCurrency });
}

/**
 * Builds a balanced, immutable journal proposal for the isolated sandbox.
 * This function does not post to a database, move funds, or create a customer balance.
 */
function buildBalancedJournal(input) {
  if (!input || typeof input !== 'object') throw new Error('Giornale non valido.');
  const idempotencyKey = assertText(input.idempotencyKey, 'Chiave idempotenza', 200);
  const reference = assertText(input.reference, 'Riferimento', 200);
  const currency = String(input.currency || '').toUpperCase();
  if (!CURRENCY_RE.test(currency)) throw new Error('Valuta non valida.');
  if (!Array.isArray(input.postings) || input.postings.length < 2 || input.postings.length > 100) {
    throw new Error('Il giornale deve contenere da 2 a 100 registrazioni.');
  }

  const postings = input.postings.map((posting) => normalizePosting(posting, currency));
  const totals = postings.reduce((acc, posting) => {
    acc[posting.side] += BigInt(posting.amountMinor);
    return acc;
  }, { debit: 0n, credit: 0n });

  if (totals.debit <= 0n || totals.debit !== totals.credit) {
    throw new Error('Giornale sbilanciato: Dare e Avere devono coincidere.');
  }

  return Object.freeze({
    schemaVersion: 1,
    environment: 'sandbox_simulation',
    idempotencyKey,
    reference,
    currency,
    totalMinor: Number(totals.debit),
    postings: Object.freeze(postings)
  });
}

function assertUniqueIdempotencyKeys(journals) {
  if (!Array.isArray(journals)) throw new Error('Elenco giornali non valido.');
  const seen = new Set();
  for (const journal of journals) {
    const key = assertText(journal && journal.idempotencyKey, 'Chiave idempotenza', 200);
    if (seen.has(key)) throw new Error('Chiave idempotenza duplicata nel lotto.');
    seen.add(key);
  }
  return true;
}

module.exports = { buildBalancedJournal, assertUniqueIdempotencyKeys };

'use strict';

function euroToCents(value, { allowZero = true, maxEuros = 1000000 } = {}) {
  const amount = typeof value === 'string' && value.trim() !== '' ? Number(value) : Number(value);
  if (!Number.isFinite(amount) || amount < 0 || (!allowZero && amount === 0) || amount > maxEuros) {
    throw new Error('Importo non valido.');
  }
  return Math.round((amount + Number.EPSILON) * 100);
}

function centsToEuro(cents) {
  if (!Number.isSafeInteger(cents) || cents < 0) throw new Error('Importo in centesimi non valido.');
  return Number((cents / 100).toFixed(2));
}

function sellerOwnsWholeOrder({ items, products, sellerId }) {
  if (!sellerId || !Array.isArray(items) || items.length === 0 || !Array.isArray(products)) return false;
  const byId = new Map(products.map((product) => [String(product.id), product]));
  return items.every((item) => {
    const product = byId.get(String(item.product_id));
    const ownerId = item.seller_id || product?.seller_id;
    return Boolean(product && ownerId && String(ownerId) === String(sellerId));
  });
}

function calculateSellerQuote({ order, items, products, sellerId, shippingTotal }) {
  if (!order) throw new Error('Ordine non trovato.');
  if (order.status !== 'pending_shipping_quote' || order.payment_status !== 'unpaid') {
    throw new Error('Ordine non più disponibile per il preventivo.');
  }
  if (!sellerOwnsWholeOrder({ items, products, sellerId })) {
    throw new Error('Ordine multi-venditore o non appartenente a questo venditore: ripartizione RiverPay non ancora abilitata.');
  }
  const shippingCents = euroToCents(shippingTotal, { maxEuros: 1000 });
  let subtotalCents = 0;
  for (const item of items) {
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Quantità ordine non valida.');
    const unitCents = euroToCents(item.unit_price, { allowZero: false });
    const lineCents = euroToCents(item.subtotal, { allowZero: false });
    if (unitCents * quantity !== lineCents) throw new Error('Totale riga ordine non coerente.');
    subtotalCents += lineCents;
  }
  const storedSubtotal = euroToCents(order.subtotal, { allowZero: false });
  if (subtotalCents !== storedSubtotal) throw new Error('Il totale dei prodotti non coincide con l’ordine.');
  const donationCents = euroToCents(order.donation_total || 0);
  const totalCents = subtotalCents + shippingCents + donationCents;
  return {
    subtotal: centsToEuro(subtotalCents),
    shippingTotal: centsToEuro(shippingCents),
    donationTotal: centsToEuro(donationCents),
    total: centsToEuro(totalCents)
  };
}

module.exports = { euroToCents, centsToEuro, sellerOwnsWholeOrder, calculateSellerQuote };

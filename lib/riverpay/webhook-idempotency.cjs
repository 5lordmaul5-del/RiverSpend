function paidOrderDuplicateResult(order, recordedPayment, recordedPaymentError) {
  if (recordedPaymentError) return { status: 500, body: { error: 'Impossibile verificare il pagamento già registrato.' } };
  if (
    order?.payment_status === 'paid' &&
    recordedPayment &&
    String(recordedPayment.order_reference) === String(order.id) &&
    recordedPayment.status === 'paid' &&
    recordedPayment.provider === 'stripe'
  ) {
    return { status: 200, body: { received: true, duplicate: true } };
  }
  return { status: 409, body: { error: 'Ordine già pagato con una sessione Stripe differente o non verificabile.' } };
}

function isCheckoutAmountValid(session, order) {
  const amount = Number(session?.amount_total || 0) / 100;
  const currency = String(session?.currency || '').toUpperCase();
  const expectedAmount = Number(order?.total || 0);
  const expectedCurrency = String(order?.currency || 'EUR').toUpperCase();
  return Number.isFinite(amount) &&
    Math.round(amount * 100) === Math.round(expectedAmount * 100) &&
    currency === expectedCurrency;
}

module.exports = { paidOrderDuplicateResult, isCheckoutAmountValid };

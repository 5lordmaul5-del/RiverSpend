export const ORDER_STATUS_LABELS = Object.freeze({
  pending_shipping_quote: 'In attesa della conferma spedizione',
  pending: 'In attesa',
  confirmed: 'Confermato',
  processing: 'In preparazione',
  shipped: 'Spedito',
  delivered: 'Consegnato',
  cancelled: 'Annullato',
  canceled: 'Annullato',
  refunded: 'Rimborsato',
});

export const PAYMENT_STATUS_LABELS = Object.freeze({
  unpaid: 'Non pagato',
  pending: 'In attesa di verifica',
  paid: 'Pagato',
  failed: 'Non riuscito',
  refunded: 'Rimborsato',
  partially_refunded: 'Rimborso parziale',
});

export function orderStatusLabel(value) {
  const status = String(value || '').trim().toLowerCase();
  return ORDER_STATUS_LABELS[status] || (status ? status.replace(/[_-]+/g, ' ') : 'Da verificare');
}

export function paymentStatusLabel(value) {
  const status = String(value || '').trim().toLowerCase();
  return PAYMENT_STATUS_LABELS[status] || (status ? status.replace(/[_-]+/g, ' ') : 'Da verificare');
}

export function formatOrderMoney(value, currency = 'EUR') {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  const code = /^[A-Z]{3}$/.test(String(currency || '').toUpperCase()) ? String(currency).toUpperCase() : 'EUR';
  return new Intl.NumberFormat('it-IT', { style: 'currency', currency: code }).format(amount);
}

export function formatOrderDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Data non disponibile';
  return new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

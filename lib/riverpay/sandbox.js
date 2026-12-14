function calculateRiverPaySandbox(input = {}) {
  const itemSubtotal = Number(input.itemSubtotal);
  const shipping = Number(input.shipping ?? 0);
  const sellerPercent = Number(input.sellerPercent);
  const riverPercent = Number(input.riverPercent);
  const reservePercent = Number(input.reservePercent);

  const values = [itemSubtotal, shipping, sellerPercent, riverPercent, reservePercent];
  if (!values.every(Number.isFinite)) throw new Error("Inserisci solo valori numerici validi.");
  if (itemSubtotal <= 0 || shipping < 0) throw new Error("Il subtotale deve essere positivo e la spedizione non negativa.");
  if ([sellerPercent, riverPercent, reservePercent].some((value) => value < 0 || value > 100)) {
    throw new Error("Le percentuali devono essere comprese tra 0 e 100.");
  }
  if (Math.abs(sellerPercent + riverPercent + reservePercent - 100) > 0.001) {
    throw new Error("Le percentuali di ripartizione devono sommare esattamente al 100%.");
  }

  const cents = (value) => Math.round(value * 100);
  const subtotalCents = cents(itemSubtotal);
  const shippingCents = cents(shipping);
  const sellerCents = Math.round(subtotalCents * sellerPercent / 100);
  const riverCents = Math.round(subtotalCents * riverPercent / 100);
  // Assign rounding remainder to reserve so the item subtotal always reconciles exactly.
  const reserveCents = subtotalCents - sellerCents - riverCents;

  return Object.freeze({
    currency: "EUR",
    itemSubtotal: subtotalCents / 100,
    shipping: shippingCents / 100,
    gross: (subtotalCents + shippingCents) / 100,
    seller: sellerCents / 100,
    riverSpend: riverCents / 100,
    reserve: reserveCents / 100,
    carrierEarmark: shippingCents / 100,
    percentages: Object.freeze({ seller: sellerPercent, riverSpend: riverPercent, reserve: reservePercent }),
    testOnly: true,
    moneyMoved: false
  });
}

module.exports = { calculateRiverPaySandbox };

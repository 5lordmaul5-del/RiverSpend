// Tariffe BASE configurabili: sono stime di preventivo, non prezzi definitivi.
// Maurizio/CEO potrà aggiornarle quando ci saranno tipografia, costi reali,
// partita IVA e circuiti di pagamento veri. Nessun pagamento è attivo qui.
export const BOOK_RATES = {
  setupPrint: 12,          // preparazione stampa una tantum (€)
  setupEbook: 4.9,         // preparazione PDF/download una tantum (€)
  perPage: { bw: 0.035, color: 0.11 },
  formatMultiplier: { pocket: 0.9, a5: 1, a4: 1.45, square: 1.2 },
  coverPerCopy: { soft: 1.6, hard: 5.8, dust: 7.4 },
  bindingPerCopy: { glue: 0.8, spiral: 1.7, sewn: 2.6 },
  paperMultiplier: { matte: 1, glossy: 1.18, recycled: 1.08, cream: 1.05 },
  paperWeightMultiplier: { 80: 1, 100: 1.08, 120: 1.18, 150: 1.35 },
  coverFinishPerCopy: { none: 0, matte: 0.35, glossy: 0.45, softtouch: 0.85 },
  sponsorPerDay: 2.5,
  authorShare: 0.6,        // autore 60% / RiverSpend 40%, come creatori
};

export function volumeDiscount(qty) {
  if (qty >= 100) return 0.22;
  if (qty >= 50) return 0.16;
  if (qty >= 25) return 0.11;
  if (qty >= 10) return 0.06;
  if (qty >= 5) return 0.03;
  return 0;
}

export function estimateBook({ qty = 1, pages = 100, format = 'a5', color = 'bw', cover = 'soft', binding = 'glue', paper = 'matte', paperWeight = 80, coverFinish = 'matte', ebook = false, sponsorDays = 0 }) {
  const q = Math.min(100, Math.max(1, Number(qty) || 1));
  const p = Math.min(1000, Math.max(1, Number(pages) || 1));
  const pageCost = p * BOOK_RATES.perPage[color] * BOOK_RATES.formatMultiplier[format] * (BOOK_RATES.paperMultiplier[paper] || 1) * (BOOK_RATES.paperWeightMultiplier[paperWeight] || 1);
  const finishCost = BOOK_RATES.coverFinishPerCopy[coverFinish] || 0;
  const perCopyRaw = pageCost + BOOK_RATES.coverPerCopy[cover] + BOOK_RATES.bindingPerCopy[binding] + finishCost;
  const discount = volumeDiscount(q);
  const perCopy = perCopyRaw * (1 - discount);
  const printTotal = BOOK_RATES.setupPrint + perCopy * q;
  const ebookTotal = ebook ? BOOK_RATES.setupEbook : 0;
  const sponsorTotal = Math.max(0, Number(sponsorDays) || 0) * BOOK_RATES.sponsorPerDay;
  return {
    qty: q, pages: p, pageCost, finishCost, perCopyRaw, perCopy, discount,
    setupPrint: BOOK_RATES.setupPrint, printTotal, ebookTotal, sponsorTotal,
    total: printTotal + ebookTotal + sponsorTotal,
  };
}

export const eur = (n) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(Number(n) || 0);

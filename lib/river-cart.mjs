export function cartItemKey(item) {
  return `${String(item?.id ?? '')}::${String(item?.variantName || '')}`;
}

export function normalizeRiverCart(items) {
  if (!Array.isArray(items)) return [];
  const normalized = [];
  const seen = new Map();
  for (const item of items) {
    if (!item || item.id == null || String(item.id).trim() === '') continue;
    const quantity = Math.max(1, Math.floor(Number(item.quantity ?? item.qty ?? 1) || 1));
    const price = Number(item.price ?? 0);
    const safe = {
      ...item,
      id: String(item.id),
      title: String(item.title || 'Prodotto'),
      price: Number.isFinite(price) ? price : 0,
      quantity,
      variantName: item.variantName ? String(item.variantName) : null,
    };
    const key = cartItemKey(safe);
    const index = seen.get(key);
    if (index === undefined) {
      seen.set(key, normalized.length);
      normalized.push(safe);
    } else {
      normalized[index].quantity += quantity;
    }
  }
  return normalized.map((item) => {
    const stock = Number(item.stock);
    return Number.isFinite(stock) && stock > 0 ? { ...item, quantity: Math.min(item.quantity, stock) } : item;
  });
}

export function addRiverCartItem(items, item) {
  const current = normalizeRiverCart(items);
  const incoming = normalizeRiverCart([item])[0];
  if (!incoming) return current;
  const key = cartItemKey(incoming);
  const existing = current.find((entry) => cartItemKey(entry) === key);
  if (!existing) return normalizeRiverCart([...current, incoming]);
  const next = current.map((entry) => {
    if (cartItemKey(entry) !== key) return entry;
    const stock = Number(incoming.stock ?? entry.stock);
    const quantity = entry.quantity + incoming.quantity;
    return { ...entry, ...incoming, quantity: Number.isFinite(stock) && stock > 0 ? Math.min(stock, quantity) : quantity };
  });
  return normalizeRiverCart(next);
}

export function updateRiverCartQuantity(items, id, variantName, quantity) {
  const key = `${String(id)}::${String(variantName || '')}`;
  const current = normalizeRiverCart(items);
  if (quantity <= 0) return current.filter((item) => cartItemKey(item) !== key);
  return normalizeRiverCart(current.map((item) => {
    if (cartItemKey(item) !== key) return item;
    const stock = Number(item.stock);
    const requested = Math.max(1, Math.floor(Number(quantity) || 1));
    return { ...item, quantity: Number.isFinite(stock) && stock > 0 ? Math.min(stock, requested) : requested };
  }));
}

export function removeRiverCartItem(items, id, variantName = null) {
  const key = `${String(id)}::${String(variantName || '')}`;
  return normalizeRiverCart(items).filter((item) => cartItemKey(item) !== key);
}

export function riverCartSubtotal(items) {
  return normalizeRiverCart(items).reduce((sum, item) => sum + item.price * item.quantity, 0);
}

export function canIncreaseRiverCartItem(item) {
  if (item?.stock === null || item?.stock === undefined || item?.stock === '') return true;
  const stock = Number(item.stock);
  if (!Number.isFinite(stock)) return true;
  return stock > 0 && Number(item.quantity || 1) < stock;
}

export function readRiverCart(storage) {
  try { return normalizeRiverCart(JSON.parse(storage?.getItem('riverspend-cart') || '[]')); }
  catch { return []; }
}

export function readRiverCartFromStorages(primary, fallback) {
  const preferred = readRiverCart(primary);
  return preferred.length ? preferred : readRiverCart(fallback);
}

export function writeRiverCart(storage, items) {
  const normalized = normalizeRiverCart(items);
  storage?.setItem('riverspend-cart', JSON.stringify(normalized));
  return normalized;
}

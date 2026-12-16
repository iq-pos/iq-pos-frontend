/**
 * Shared stock-availability and `/api/stocks/validate` helpers for the web app.
 */

export function isTrackStockEnabled(value) {
  return (
    value === true ||
    value === 1 ||
    value === '1' ||
    String(value ?? '').trim().toLowerCase() === 'true'
  );
}

export function isVariationOutOfStock(variation) {
  if (!variation || variation.status === 'Inactive') return true;
  if (isTrackStockEnabled(variation.track_stock)) {
    return variation.stock == null || Number(variation.stock) <= 0;
  }
  return variation.stock_status === 'OutOfStock';
}

export function isProductOutOfStock(product) {
  if (!product || product.status === 'Inactive') return true;
  if (
    product.has_variations &&
    Array.isArray(product.variations) &&
    product.variations.length > 0
  ) {
    const active = product.variations.filter((v) => v.status !== 'Inactive');
    if (active.length === 0) return true;
    return active.every((v) => isVariationOutOfStock(v));
  }
  if (isTrackStockEnabled(product.track_stock)) {
    return product.stock == null || Number(product.stock) <= 0;
  }
  return product.stock_status === 'OutOfStock';
}

/**
 * Builds the `POST /api/stocks/validate` request items array strictly for
 * Track-Stock-enabled cart items, aggregating quantities per `(product_id, variation_id)`.
 * Returns an empty array when zero items have Track Stock enabled (so the caller
 * MUST skip calling the validation API).
 */
export function buildTrackedValidationPayload(cartItems = [], productsCatalog = []) {
  const byProductId = new Map();
  for (const p of productsCatalog || []) {
    if (p && p.id) byProductId.set(Number(p.id), p);
  }

  const aggregated = new Map();
  for (const item of cartItems || []) {
    if (!item) continue;
    const pid = Number(item.product_id ?? item.id) || 0;
    const qty = parseInt(item.quantity, 10) || 0;
    if (pid <= 0 || qty <= 0) continue;

    const rawVid = Number(item.variation_id) || 0;
    const cleanVid = rawVid > 0 ? rawVid : null;

    const catalogProd = byProductId.get(pid);
    const catalogVar =
      cleanVid && Array.isArray(catalogProd?.variations)
        ? catalogProd.variations.find((v) => Number(v.id) === cleanVid)
        : null;

    const rawTrack = catalogVar
      ? catalogVar.track_stock
      : catalogProd
        ? catalogProd.track_stock
        : item.track_stock;

    if (!isTrackStockEnabled(rawTrack)) {
      continue;
    }

    const key = `${pid}:${cleanVid || 0}`;
    const prev = aggregated.get(key);
    aggregated.set(key, {
      product_id: pid,
      ...(cleanVid ? { variation_id: cleanVid } : {}),
      stock: (prev ? prev.stock : 0) + qty,
    });
  }

  return Array.from(aggregated.values());
}

export function isOutOfStockResponse(data) {
  if (!data || typeof data !== 'object') return false;
  return (
    data.code === 'OUT_OF_STOCK' ||
    data.status === 409 ||
    Array.isArray(data.insufficient_items) && data.insufficient_items.length > 0 && data.valid === false
  );
}

export function formatOutOfStockError(data) {
  const list = Array.isArray(data?.insufficient_items) ? data.insufficient_items : [];
  if (list.length > 0) {
    const details = list.map((it) => {
      const label = it.variation_label ? `${it.product_name} (${it.variation_label})` : it.product_name;
      const req = it.requested_stock ?? it.requested_qty ?? it.stock ?? '?';
      const avail = it.available_stock ?? 0;
      return `${label || `Product #${it.product_id}`}: only ${avail} available (requested ${req})`;
    });
    return `Out of stock — ${details.join('; ')}`;
  }
  return data?.message || 'Some items are out of stock or have insufficient stock.';
}

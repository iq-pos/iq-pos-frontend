/**
 * Unit tests for centralized stocks web frontend helpers (`src/utils/stockValidation.js`).
 * Run: node --test tests/stockValidation.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isTrackStockEnabled,
  isVariationOutOfStock,
  isProductOutOfStock,
  buildTrackedValidationPayload,
  isOutOfStockResponse,
  formatOutOfStockError,
} from '../src/utils/stockValidation.js';

test('isProductOutOfStock & isVariationOutOfStock derive availability strictly from stocks when tracked', () => {
  // Stale stock_status='OutOfStock' on tracked item with stock=5 should NOT block sale
  assert.equal(
    isProductOutOfStock({ id: 1, status: 'Active', track_stock: true, stock: 5, stock_status: 'OutOfStock' }),
    false
  );
  // Stale stock_status='InStock' on tracked item with stock=0 or null MUST block sale
  assert.equal(
    isProductOutOfStock({ id: 1, status: 'Active', track_stock: 1, stock: 0, stock_status: 'InStock' }),
    true
  );
  assert.equal(
    isProductOutOfStock({ id: 1, status: 'Active', track_stock: true, stock: null, stock_status: 'InStock' }),
    true
  );
  // Untracked item uses stock_status even when stock=0
  assert.equal(
    isProductOutOfStock({ id: 2, status: 'Active', track_stock: false, stock: 0, stock_status: 'InStock' }),
    false
  );
  assert.equal(
    isProductOutOfStock({ id: 2, status: 'Active', track_stock: 0, stock: 0, stock_status: 'OutOfStock' }),
    true
  );

  // Variable product: OOS only when ALL active variations are OOS
  assert.equal(
    isVariationOutOfStock({ id: 101, status: 'Active', track_stock: true, stock: 3, stock_status: 'InStock' }),
    false
  );
  assert.equal(
    isProductOutOfStock({
      id: 4,
      status: 'Active',
      has_variations: true,
      variations: [
        { id: 101, status: 'Active', track_stock: true, stock: 0, stock_status: 'OutOfStock' },
        { id: 102, status: 'Active', track_stock: true, stock: 4, stock_status: 'OutOfStock' },
      ],
    }),
    false
  );
  assert.equal(
    isProductOutOfStock({
      id: 4,
      status: 'Active',
      has_variations: true,
      variations: [
        { id: 101, status: 'Active', track_stock: true, stock: 0 },
        { id: 102, status: 'Active', track_stock: true, stock: 0 },
      ],
    }),
    true
  );
});

test('buildTrackedValidationPayload filters out untracked items, aggregates duplicates, and skips empty carts', () => {
  const catalog = [
    { id: 1, track_stock: true, stock: 5 },
    { id: 2, track_stock: false, stock: 0 },
    {
      id: 3,
      track_stock: false,
      has_variations: true,
      variations: [
        { id: 301, track_stock: true, stock: 4 },
        { id: 302, track_stock: false, stock: 0 },
      ],
    },
  ];

  // All untracked items -> empty array (API must be skipped)
  assert.deepEqual(
    buildTrackedValidationPayload(
      [
        { product_id: 2, quantity: 3 },
        { product_id: 3, variation_id: 302, quantity: 2 },
      ],
      catalog
    ),
    []
  );

  // Mixed cart -> excludes untracked, aggregates tracked lines by (product_id, variation_id)
  const payload = buildTrackedValidationPayload(
    [
      { product_id: 1, quantity: 2 },
      { product_id: 1, quantity: 3 },
      { product_id: 2, quantity: 10 },
      { product_id: 3, variation_id: 301, quantity: 2 },
      { product_id: 3, variation_id: 302, quantity: 5 },
    ],
    catalog
  );
  assert.deepEqual(payload, [
    { product_id: 1, stock: 5 },
    { product_id: 3, variation_id: 301, stock: 2 },
  ]);
});

test('isOutOfStockResponse & formatOutOfStockError format 409 insufficient items clearly', () => {
  const resp409 = {
    success: false,
    valid: false,
    code: 'OUT_OF_STOCK',
    status: 409,
    insufficient_items: [
      {
        product_id: 3,
        product_name: 'T-Shirt',
        variation_label: 'Size: M',
        requested_stock: 5,
        available_stock: 2,
      },
    ],
  };
  assert.equal(isOutOfStockResponse(resp409), true);
  assert.match(formatOutOfStockError(resp409), /T-Shirt \(Size: M\): only 2 available \(requested 5\)/);
  assert.equal(isTrackStockEnabled('1'), true);
  assert.equal(isTrackStockEnabled('false'), false);
});

import React, { useMemo, useState } from 'react';
import { HiXMark, HiCheck } from 'react-icons/hi2';
import { formatCurrency } from '../utils/modifierSelection';

/**
 * Customer storefront modal for selecting product variations (e.g. Size, Colour)
 * before adding the item (or continuing to modifiers).
 */
export default function VariationModal({ product, onClose, onSelectVariation }) {
  const variations = useMemo(
    () => (Array.isArray(product?.variations) ? product.variations : []).filter((v) => v.status !== 'Inactive'),
    [product]
  );

  const groups = useMemo(() => {
    const byAttr = new Map();
    for (const a of product?.variation_attributes || []) {
      const aId = Number(a.attribute_id || a.id);
      if (aId > 0) {
        byAttr.set(aId, { attribute_id: aId, name: a.name || `Option ${aId}`, options: [] });
      }
    }
    for (const v of variations) {
      for (const o of v.options || []) {
        const aId = Number(o.attribute_id);
        const oId = Number(o.option_id || o.id);
        if (!byAttr.has(aId)) {
          byAttr.set(aId, { attribute_id: aId, name: o.attribute_name || `Option ${aId}`, options: [] });
        }
        const g = byAttr.get(aId);
        if (!g.options.some((ex) => ex.option_id === oId)) {
          g.options.push({
            attribute_id: aId,
            option_id: oId,
            option_name: o.option_name || o.name || '',
            color_hex: o.color_hex || null,
          });
        }
      }
    }
    return Array.from(byAttr.values()).filter((g) => g.options.length > 0);
  }, [product, variations]);

  const [selectedByAttr, setSelectedByAttr] = useState(() => {
    const def = variations.find((v) => v.is_default && v.stock_status !== 'OutOfStock') || variations[0];
    const init = {};
    if (def && Array.isArray(def.options)) {
      for (const o of def.options) {
        init[Number(o.attribute_id)] = Number(o.option_id || o.id);
      }
    }
    for (const g of groups) {
      if (!init[g.attribute_id] && g.options.length > 0) {
        init[g.attribute_id] = g.options[0].option_id;
      }
    }
    return init;
  });

  const matchedVariation = useMemo(() => {
    if (groups.length === 0) return variations[0] || null;
    return (
      variations.find((v) =>
        groups.every((g) => {
          const picked = selectedByAttr[g.attribute_id];
          return (v.options || []).some(
            (o) => Number(o.attribute_id) === g.attribute_id && Number(o.option_id || o.id) === picked
          );
        })
      ) || null
    );
  }, [groups, variations, selectedByAttr]);

  const isOutOfStock =
    !matchedVariation ||
    matchedVariation.stock_status === 'OutOfStock' ||
    (Boolean(matchedVariation.track_stock) && (Number(matchedVariation.stock) || 0) <= 0);

  if (!product) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet animate-slide-up" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '460px' }}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title">{product.name}</h3>
            <p className="modal-subtitle">Select your preferred variation</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <HiXMark size={20} />
          </button>
        </div>

        <div className="modal-body" style={{ padding: '14px 18px', maxHeight: '62vh', overflowY: 'auto' }}>
          {groups.map((g) => (
            <div key={g.attribute_id} style={{ marginBottom: '14px' }}>
              <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', marginBottom: '8px' }}>
                {g.name}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {g.options.map((o) => {
                  const active = selectedByAttr[g.attribute_id] === o.option_id;
                  return (
                    <button
                      key={o.option_id}
                      type="button"
                      onClick={() =>
                        setSelectedByAttr((prev) => ({
                          ...prev,
                          [g.attribute_id]: o.option_id,
                        }))
                      }
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 13px',
                        borderRadius: '10px',
                        fontSize: '13px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: active ? '1.5px solid #6d28d9' : '1px solid #d1d5db',
                        background: active ? '#7c3aed' : '#ffffff',
                        color: active ? '#ffffff' : '#0f172a',
                      }}
                    >
                      {o.color_hex ? (
                        <span
                          style={{
                            width: '12px',
                            height: '12px',
                            borderRadius: '50%',
                            background: o.color_hex,
                            border: active ? '1.5px solid #ffffff' : '1px solid rgba(0,0,0,0.2)',
                          }}
                        />
                      ) : null}
                      <span>{o.option_name}</span>
                      {active ? <HiCheck size={14} /> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div
            style={{
              padding: '12px',
              borderRadius: '12px',
              border: isOutOfStock ? '1px solid #fecaca' : '1px solid #bbf7d0',
              background: isOutOfStock ? '#fef2f2' : '#f0fdf4',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
            }}
          >
            {matchedVariation ? (
              <>
                <div>
                  <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#0f172a' }}>
                    {matchedVariation.combination_label}
                  </div>
                  <div style={{ fontSize: '11.5px', color: isOutOfStock ? '#b91c1c' : '#15803d' }}>
                    {isOutOfStock
                      ? 'Currently Out of Stock'
                      : matchedVariation.track_stock
                      ? `${matchedVariation.stock ?? 0} in stock`
                      : 'In Stock'}
                  </div>
                </div>
                <div style={{ fontSize: '17px', fontWeight: 800, color: '#059669' }}>
                  ₹{formatCurrency(matchedVariation.price || 0)}
                </div>
              </>
            ) : (
              <div style={{ fontSize: '13px', fontWeight: 600, color: '#b91c1c' }}>
                This combination is currently unavailable.
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer" style={{ padding: '12px 18px', borderTop: '1px solid #e2e8f0' }}>
          <button
            type="button"
            className="btn-primary-full"
            disabled={!matchedVariation || isOutOfStock}
            onClick={() => matchedVariation && !isOutOfStock && onSelectVariation(product, matchedVariation)}
            style={{
              width: '100%',
              padding: '13px 16px',
              borderRadius: '12px',
              border: 'none',
              background: !matchedVariation || isOutOfStock ? '#cbd5e1' : '#7c3aed',
              color: '#ffffff',
              fontSize: '14.5px',
              fontWeight: 700,
              cursor: !matchedVariation || isOutOfStock ? 'not-allowed' : 'pointer',
            }}
          >
            {matchedVariation && !isOutOfStock
              ? `Add (${matchedVariation.combination_label}) — ₹${formatCurrency(matchedVariation.price || 0)}`
              : 'Unavailable'}
          </button>
        </div>
      </div>
    </div>
  );
}

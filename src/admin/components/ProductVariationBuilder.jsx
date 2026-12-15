import React, { useEffect, useState } from 'react';
import { FiHash, FiLayers, FiPlus, FiRefreshCw, FiTrash2 } from 'react-icons/fi';
import { AdminApi } from '../adminApi';
import { useAdminFeedback } from '../adminUi';

/**
 * Deterministic variation key matching backend `buildVariationKeyAndLabel`.
 */
export function buildVariationKeyClient(options = []) {
  const byAttr = new Map();
  (options || []).forEach((o) => {
    const aid = parseInt(o.attribute_id, 10);
    const oid = parseInt(o.option_id, 10);
    if (aid > 0 && oid > 0) byAttr.set(aid, oid);
  });
  return Array.from(byAttr.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([aid, oid]) => `${aid}:${oid}`)
    .join('|');
}

/**
 * Shared React Variation Attribute + Combination Matrix builder used inside
 * ProductsPage (Add/Edit Product) and VariationProductsPage (Search & Attach).
 */
export default function ProductVariationBuilder({
  productId = null,
  basePrice = 0,
  selectedAttributes = [], // [{ attribute_id, display_order }]
  selectedOptionIds = {}, // { [attrId]: number[] }
  variations = [],
  onChange, // ({ variation_attributes, selectedOptionIds, variations }) => void
  onAttributesReloaded,
}) {
  const { toast } = useAdminFeedback();
  const [allAttributes, setAllAttributes] = useState([]);
  const [loadingAttrs, setLoadingAttrs] = useState(false);
  const [generatingCodes, setGeneratingCodes] = useState(false);

  // Quick-add attribute / option inline helpers
  const [quickAttrName, setQuickAttrName] = useState('');
  const [quickAttrOptionsText, setQuickAttrOptionsText] = useState('');
  const [addingQuickAttr, setAddingQuickAttr] = useState(false);
  const [quickOptByAttr, setQuickOptByAttr] = useState({});

  const [bulkPrice, setBulkPrice] = useState('');

  const loadAttributes = async () => {
    setLoadingAttrs(true);
    try {
      const res = await AdminApi.get('/api/variations/attributes?include_inactive=false');
      const list = Array.isArray(res?.attributes) ? res.attributes : [];
      setAllAttributes(list);
      if (onAttributesReloaded) onAttributesReloaded(list);
    } catch (err) {
      toast(err.message || 'Could not load variation attributes.', 'error');
    } finally {
      setLoadingAttrs(false);
    }
  };

  useEffect(() => {
    loadAttributes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emitChange = (nextAttrs, nextOptMap, nextVars) => {
    onChange({
      variation_attributes: nextAttrs,
      selectedOptionIds: nextOptMap,
      variations: nextVars,
    });
  };

  const isAttrSelected = (attrId) =>
    selectedAttributes.some((a) => Number(a.attribute_id ?? a.id) === Number(attrId));

  const toggleAttribute = (attr) => {
    const aid = Number(attr.id);
    if (isAttrSelected(aid)) {
      const nextAttrs = selectedAttributes
        .filter((a) => Number(a.attribute_id ?? a.id) !== aid)
        .map((a, i) => ({ ...a, attribute_id: Number(a.attribute_id ?? a.id), display_order: i }));
      const nextOptMap = { ...selectedOptionIds };
      delete nextOptMap[aid];
      emitChange(nextAttrs, nextOptMap, variations);
    } else {
      const nextAttrs = [
        ...selectedAttributes.map((a, i) => ({
          attribute_id: Number(a.attribute_id ?? a.id),
          name: a.name,
          display_order: i,
        })),
        { attribute_id: aid, name: attr.name, display_order: selectedAttributes.length },
      ];
      const preselectIds = (attr.options || []).map((o) => Number(o.id));
      const nextOptMap = { ...selectedOptionIds, [aid]: preselectIds };
      emitChange(nextAttrs, nextOptMap, variations);
    }
  };

  const toggleOption = (attrId, optionId) => {
    const aid = Number(attrId);
    const oid = Number(optionId);
    const cur = Array.isArray(selectedOptionIds[aid]) ? selectedOptionIds[aid].map(Number) : [];
    const next = cur.includes(oid) ? cur.filter((x) => x !== oid) : [...cur, oid];
    emitChange(selectedAttributes, { ...selectedOptionIds, [aid]: next }, variations);
  };

  const handleGenerateCombinations = () => {
    const orderedSelected = selectedAttributes
      .map((sa, idx) => {
        const aid = Number(sa.attribute_id ?? sa.id);
        const attrMeta = allAttributes.find((a) => Number(a.id) === aid);
        if (!attrMeta) return null;
        const pickedIds = Array.isArray(selectedOptionIds[aid]) ? selectedOptionIds[aid].map(Number) : [];
        const chosenOpts = (attrMeta.options || []).filter((o) => pickedIds.includes(Number(o.id)));
        if (chosenOpts.length === 0) return null;
        return { attr: attrMeta, display_order: idx, options: chosenOpts };
      })
      .filter(Boolean);

    if (orderedSelected.length === 0) {
      toast('Select at least one attribute and check at least one option.', 'error');
      return;
    }

    // Cartesian product
    let matrix = [[]];
    for (const group of orderedSelected) {
      const nextMatrix = [];
      for (const prefix of matrix) {
        for (const opt of group.options) {
          nextMatrix.push([
            ...prefix,
            {
              attribute_id: Number(group.attr.id),
              attribute_name: group.attr.name,
              option_id: Number(opt.id),
              option_name: opt.name,
              color_hex: opt.color_hex || null,
            },
          ]);
        }
      }
      matrix = nextMatrix;
    }

    const existingByKey = new Map();
    (variations || []).forEach((v) => {
      const key = v.variation_key || buildVariationKeyClient(v.options);
      if (key) existingByKey.set(key, v);
    });

    const parsedBase = Number.isFinite(Number(basePrice)) ? Number(basePrice) : 0;
    const nextVars = matrix.map((opts, idx) => {
      const key = buildVariationKeyClient(opts);
      const label = opts.map((o) => o.option_name).join(' - ');
      const existing = existingByKey.get(key);
      if (existing) {
        return {
          ...existing,
          variation_key: key,
          combination_label: label,
          options: opts,
        };
      }
      return {
        id: null,
        variation_key: key,
        combination_label: label,
        sku: '',
        barcode: '',
        price: String(parsedBase > 0 ? parsedBase : 0),
        track_stock: false,
        stock: '0',
        stock_status: 'InStock',
        status: 'Active',
        is_default: idx === 0 && !variations.some((v) => v.is_default),
        options: opts,
      };
    });

    emitChange(selectedAttributes, selectedOptionIds, nextVars);
    toast(`Generated ${nextVars.length} combination(s).`, 'success');
  };

  const handleAutoGenerateCodes = async () => {
    if (!variations.length) {
      toast('Generate variation combinations first.', 'error');
      return;
    }
    setGeneratingCodes(true);
    try {
      const res = await AdminApi.post('/api/variations/generate-codes', {
        product_id: productId || null,
        combinations: variations.map((v) => ({
          variation_key: v.variation_key || buildVariationKeyClient(v.options),
          sku: v.sku || '',
          barcode: v.barcode || '',
          options: v.options || [],
        })),
      });
      const codes = Array.isArray(res?.codes) ? res.codes : [];
      const nextVars = variations.map((v, idx) => ({
        ...v,
        sku: v.sku?.trim() ? v.sku : codes[idx]?.sku || v.sku,
        barcode: v.barcode?.trim() ? v.barcode : codes[idx]?.barcode || v.barcode,
      }));
      emitChange(selectedAttributes, selectedOptionIds, nextVars);
      toast('Unique Code-39 SKU & Barcode assigned.', 'success');
    } catch (err) {
      toast(err.message || 'Could not auto-generate codes.', 'error');
    } finally {
      setGeneratingCodes(false);
    }
  };

  const handleQuickCreateAttribute = async () => {
    const name = quickAttrName.trim();
    if (!name) return toast('Enter an attribute name (e.g., Size).', 'error');
    const options = quickAttrOptionsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((n, idx) => ({ name: n, display_order: idx }));

    setAddingQuickAttr(true);
    try {
      const res = await AdminApi.post('/api/variations/attributes', { name, options });
      const created = res?.attribute;
      await loadAttributes();
      setQuickAttrName('');
      setQuickAttrOptionsText('');
      if (created) {
        const aid = Number(created.id);
        const nextAttrs = [
          ...selectedAttributes,
          { attribute_id: aid, name: created.name, display_order: selectedAttributes.length },
        ];
        const nextOptMap = {
          ...selectedOptionIds,
          [aid]: (created.options || []).map((o) => Number(o.id)),
        };
        emitChange(nextAttrs, nextOptMap, variations);
      }
      toast(`Attribute "${name}" created.`, 'success');
    } catch (err) {
      toast(err.message || 'Could not create attribute.', 'error');
    } finally {
      setAddingQuickAttr(false);
    }
  };

  const handleQuickAddOption = async (attrId) => {
    const name = String(quickOptByAttr[attrId] || '').trim();
    if (!name) return;
    try {
      const res = await AdminApi.post(`/api/variations/attributes/${attrId}/options`, { name });
      const created = res?.option;
      await loadAttributes();
      setQuickOptByAttr((p) => ({ ...p, [attrId]: '' }));
      if (created) {
        const aid = Number(attrId);
        const cur = Array.isArray(selectedOptionIds[aid]) ? selectedOptionIds[aid] : [];
        emitChange(selectedAttributes, { ...selectedOptionIds, [aid]: [...cur, Number(created.id)] }, variations);
      }
    } catch (err) {
      toast(err.message || 'Could not add option.', 'error');
    }
  };

  const updateRow = (idx, patch) => {
    const nextVars = variations.map((r, i) => (i === idx ? { ...r, ...patch } : r));
    emitChange(selectedAttributes, selectedOptionIds, nextVars);
  };

  const removeRow = (idx) => {
    const nextVars = variations.filter((_, i) => i !== idx);
    emitChange(selectedAttributes, selectedOptionIds, nextVars);
  };

  const applyPriceToAll = () => {
    const n = Number(bulkPrice);
    if (!Number.isFinite(n) || n < 0) return toast('Enter a valid price first.', 'error');
    const nextVars = variations.map((r) => ({ ...r, price: String(n) }));
    emitChange(selectedAttributes, selectedOptionIds, nextVars);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Quick Add Attribute Bar */}
      <div
        style={{
          padding: 12,
          borderRadius: 10,
          border: '1px dashed #cbd5e1',
          background: '#ffffff',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          alignItems: 'center',
        }}
      >
        <input
          type="text"
          className="adm-input"
          style={{ flex: '1 1 150px', minWidth: 140 }}
          placeholder="New attribute (e.g. Size)"
          value={quickAttrName}
          onChange={(e) => setQuickAttrName(e.target.value)}
        />
        <input
          type="text"
          className="adm-input"
          style={{ flex: '2 1 220px', minWidth: 180 }}
          placeholder="Options comma-separated (e.g. Small, Medium, Large)"
          value={quickAttrOptionsText}
          onChange={(e) => setQuickAttrOptionsText(e.target.value)}
        />
        <button
          type="button"
          className="adm-btn adm-btn-secondary"
          disabled={addingQuickAttr}
          onClick={handleQuickCreateAttribute}
        >
          <FiPlus /> {addingQuickAttr ? 'Adding…' : 'Create Attribute'}
        </button>
      </div>

      {/* Attribute Selector Chips */}
      <div>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
          1. Select Attributes for this Product
        </div>
        {loadingAttrs ? (
          <div style={{ fontSize: 12.5, color: '#64748b' }}>Loading attributes…</div>
        ) : allAttributes.length === 0 ? (
          <div style={{ fontSize: 12.5, color: '#64748b' }}>
            No variation attributes yet. Create one above (e.g. Size, Colour).
          </div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {allAttributes.map((attr) => {
              const active = isAttrSelected(attr.id);
              return (
                <button
                  key={attr.id}
                  type="button"
                  onClick={() => toggleAttribute(attr)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 999,
                    border: active ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                    background: active ? '#eff6ff' : '#ffffff',
                    color: active ? '#1d4ed8' : '#334155',
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {attr.name} ({(attr.options || []).length})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Attribute Options Picker */}
      {selectedAttributes.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
            2. Select Options per Attribute & Generate Combinations
          </div>
          {selectedAttributes.map((sa) => {
            const aid = Number(sa.attribute_id ?? sa.id);
            const attrMeta = allAttributes.find((a) => Number(a.id) === aid);
            if (!attrMeta) return null;
            const picked = Array.isArray(selectedOptionIds[aid]) ? selectedOptionIds[aid].map(Number) : [];
            return (
              <div
                key={aid}
                style={{
                  padding: 10,
                  borderRadius: 8,
                  border: '1px solid #e2e8f0',
                  background: '#ffffff',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a', marginBottom: 8 }}>
                  {attrMeta.name}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  {(attrMeta.options || []).map((opt) => {
                    const checked = picked.includes(Number(opt.id));
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleOption(aid, opt.id)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '4px 10px',
                          borderRadius: 8,
                          border: checked ? '1.5px solid #059669' : '1px solid #e2e8f0',
                          background: checked ? '#ecfdf5' : '#f8fafc',
                          color: checked ? '#065f46' : '#475569',
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {opt.color_hex ? (
                          <span
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: '50%',
                              background: opt.color_hex,
                              border: '1px solid rgba(0,0,0,0.18)',
                            }}
                          />
                        ) : null}
                        {opt.name}
                      </button>
                    );
                  })}
                  <div style={{ display: 'inline-flex', gap: 4, marginLeft: 4 }}>
                    <input
                      type="text"
                      className="adm-input"
                      style={{ height: 28, width: 125, fontSize: 12, padding: '2px 8px' }}
                      placeholder={`+ Add ${attrMeta.name}`}
                      value={quickOptByAttr[aid] || ''}
                      onChange={(e) => setQuickOptByAttr((p) => ({ ...p, [aid]: e.target.value }))}
                    />
                    <button
                      type="button"
                      className="adm-btn adm-btn-secondary"
                      style={{ height: 28, padding: '0 8px', fontSize: 11.5 }}
                      onClick={() => handleQuickAddOption(aid)}
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <button
              type="button"
              className="adm-btn adm-btn-primary"
              onClick={handleGenerateCombinations}
            >
              <FiLayers /> Generate Combinations
            </button>
            {variations.length > 0 ? (
              <>
                <button
                  type="button"
                  className="adm-btn adm-btn-secondary"
                  disabled={generatingCodes}
                  onClick={handleAutoGenerateCodes}
                >
                  <FiHash /> {generatingCodes ? 'Generating…' : 'Auto-Generate SKU & Barcode'}
                </button>
                <div style={{ display: 'inline-flex', gap: 4, alignItems: 'center', marginLeft: 'auto' }}>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="adm-input"
                    style={{ width: 110, height: 32 }}
                    placeholder="All price"
                    value={bulkPrice}
                    onChange={(e) => setBulkPrice(e.target.value)}
                  />
                  <button
                    type="button"
                    className="adm-btn adm-btn-secondary"
                    style={{ height: 32 }}
                    onClick={applyPriceToAll}
                  >
                    <FiRefreshCw size={12} /> Apply All
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Combinations Matrix Table */}
      {variations.length > 0 ? (
        <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: 10, background: '#ffffff' }}>
          <table className="adm-table" style={{ fontSize: 12.5, minWidth: 760 }}>
            <thead>
              <tr>
                <th>Variation Combination</th>
                <th>SKU *</th>
                <th>Unique Barcode *</th>
                <th>Price *</th>
                <th>Track</th>
                <th>Stock</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Remove</th>
              </tr>
            </thead>
            <tbody>
              {variations.map((v, idx) => {
                const key = v.variation_key || buildVariationKeyClient(v.options) || idx;
                const tracked = Boolean(v.track_stock);
                return (
                  <tr key={key}>
                    <td>
                      <div style={{ fontWeight: 700, color: '#0f172a' }}>{v.combination_label}</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 3 }}>
                        {(v.options || []).map((o, oi) => (
                          <span
                            key={oi}
                            style={{
                              fontSize: 10.5,
                              padding: '1px 6px',
                              borderRadius: 999,
                              background: '#f1f5f9',
                              color: '#334155',
                              border: '1px solid #e2e8f0',
                            }}
                          >
                            {o.attribute_name ? `${o.attribute_name}: ` : ''}
                            {o.option_name || o.name}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <input
                        className="adm-input"
                        style={{ minWidth: 115, height: 32 }}
                        placeholder="e.g. TS-S-BLK"
                        value={v.sku || ''}
                        onChange={(e) => updateRow(idx, { sku: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        className="adm-input"
                        style={{ minWidth: 125, height: 32 }}
                        placeholder="e.g. 8901001"
                        value={v.barcode || ''}
                        onChange={(e) => updateRow(idx, { barcode: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="adm-input"
                        style={{ width: 92, height: 32 }}
                        value={v.price ?? ''}
                        onChange={(e) => updateRow(idx, { price: e.target.value })}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={tracked}
                        onChange={(e) => updateRow(idx, { track_stock: e.target.checked })}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        className="adm-input"
                        style={{ width: 76, height: 32, background: tracked ? '#fff' : '#f1f5f9' }}
                        disabled={!tracked}
                        placeholder={tracked ? '0' : '∞'}
                        value={tracked ? (v.stock ?? '0') : ''}
                        onChange={(e) => updateRow(idx, { stock: e.target.value })}
                      />
                    </td>
                    <td>
                      <select
                        className="adm-input"
                        style={{ width: 92, height: 32 }}
                        value={v.status === 'Inactive' ? 'Inactive' : 'Active'}
                        onChange={(e) => updateRow(idx, { status: e.target.value })}
                      >
                        <option value="Active">Active</option>
                        <option value="Inactive">Inactive</option>
                      </select>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="adm-act-btn delete"
                        onClick={() => removeRow(idx)}
                        title="Remove combination"
                      >
                        <FiTrash2 size={13} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

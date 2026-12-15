import React, { useEffect, useState } from 'react';
import { FiBox, FiCheckCircle, FiLayers, FiPlus, FiSave, FiSearch } from 'react-icons/fi';
import { AdminApi, useAdminLocation } from '../adminApi';
import { AdminSelect, LocationPicker, useAdminFeedback } from '../adminUi';
import ProductVariationBuilder from '../components/ProductVariationBuilder';

/**
 * Dedicated "Add Variation Product" page in Product Management:
 *  - Mode 1: Search any existing product -> click "Add / Attach Variations" -> generate Size/Colour combos & SKUs/barcodes
 *  - Mode 2: Create a brand new Product with Variations in one screen
 */
export default function VariationProductsPage({ onNavigate }) {
  const { toast } = useAdminFeedback();
  const { writeLocationId, version: locVersion } = useAdminLocation();

  const [mode, setMode] = useState('attach'); // 'attach' | 'create'
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const [selectedProduct, setSelectedProduct] = useState(null);
  const [categories, setCategories] = useState([]);
  const [newProd, setNewProd] = useState({ name: '', price: '', category_id: '', subtitle: '', brand: '' });
  const [newLocationIds, setNewLocationIds] = useState(() => (writeLocationId ? [writeLocationId] : []));

  const [selectedAttrs, setSelectedAttrs] = useState([]);
  const [selectedOptMap, setSelectedOptMap] = useState({});
  const [variations, setVariations] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    AdminApi.get('/api/categories?status=Active')
      .then((res) => setCategories(Array.isArray(res?.categories) ? res.categories : []))
      .catch(() => {});
  }, [locVersion]);

  const runSearch = async (term = searchQuery) => {
    setSearching(true);
    try {
      const qs = new URLSearchParams({
        page: '1',
        limit: '25',
        product_type_not: 'combo',
      });
      if (term.trim()) qs.set('search', term.trim());
      const res = await AdminApi.get(`/api/products?${qs.toString()}`);
      setSearchResults(Array.isArray(res?.products) ? res.products : []);
    } catch (err) {
      toast(err.message || 'Could not search products.', 'error');
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => runSearch(searchQuery), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, locVersion]);

  const handleSelectExistingProduct = async (prod) => {
    try {
      const res = await AdminApi.get(`/api/products/${prod.id}`);
      const full = res?.product || prod;
      setSelectedProduct(full);
      const attrs = Array.isArray(full.variation_attributes)
        ? full.variation_attributes.map((a, i) => ({
            attribute_id: Number(a.attribute_id ?? a.id),
            name: a.name,
            display_order: a.display_order ?? i,
          }))
        : [];
      const optMap = {};
      (full.variation_attributes || []).forEach((a) => {
        const aid = Number(a.attribute_id ?? a.id);
        optMap[aid] = (a.options || []).map((o) => Number(o.option_id ?? o.id));
      });
      const vars = Array.isArray(full.variations)
        ? full.variations.map((v) => ({
            ...v,
            price: v.price != null ? String(v.price) : '0',
            stock: v.stock != null ? String(v.stock) : '0',
            track_stock: Boolean(v.track_stock),
          }))
        : [];
      vars.forEach((v) => {
        (v.options || []).forEach((o) => {
          const aid = Number(o.attribute_id);
          const oid = Number(o.option_id);
          if (aid > 0 && oid > 0) {
            if (!optMap[aid]) optMap[aid] = [];
            if (!optMap[aid].includes(oid)) optMap[aid].push(oid);
          }
        });
      });
      setSelectedAttrs(attrs);
      setSelectedOptMap(optMap);
      setVariations(vars);
    } catch (err) {
      toast(err.message || 'Failed to load product variations.', 'error');
    }
  };

  const handleSave = async () => {
    if (variations.length === 0) {
      return toast('Generate at least one variation combination before saving.', 'error');
    }
    for (let i = 0; i < variations.length; i += 1) {
      const v = variations[i];
      if (!Number.isFinite(Number(v.price)) || Number(v.price) < 0) {
        return toast(`${v.combination_label}: Valid non-negative price is required.`, 'error');
      }
      if (!String(v.sku || '').trim() && !String(v.barcode || '').trim()) {
        return toast(`${v.combination_label}: Assign a unique SKU or Barcode (use Auto-Generate if needed).`, 'error');
      }
    }

    setSaving(true);
    try {
      const formattedVars = variations.map((v) => ({
        ...(v.id ? { id: v.id } : {}),
        sku: String(v.sku || '').trim() || null,
        barcode: String(v.barcode || '').trim() || null,
        price: Number(v.price),
        track_stock: Boolean(v.track_stock),
        stock: v.track_stock ? Math.max(0, parseInt(v.stock, 10) || 0) : 0,
        stock_status: v.track_stock && (parseInt(v.stock, 10) || 0) <= 0 ? 'OutOfStock' : 'InStock',
        status: v.status === 'Inactive' ? 'Inactive' : 'Active',
        is_default: Boolean(v.is_default),
        options: (v.options || []).map((o) => ({
          attribute_id: Number(o.attribute_id),
          option_id: Number(o.option_id),
        })),
      }));

      if (mode === 'attach') {
        if (!selectedProduct) return toast('Search and select a product first.', 'error');
        await AdminApi.put(`/api/variations/products/${selectedProduct.id}`, {
          attributes: selectedAttrs.map((a, idx) => ({
            attribute_id: Number(a.attribute_id ?? a.id),
            display_order: idx,
          })),
          variations: formattedVars,
        });
        toast(`Saved ${formattedVars.length} variations to "${selectedProduct.name}".`, 'success');
        await handleSelectExistingProduct(selectedProduct);
      } else {
        if (!newProd.name.trim()) return toast('Product name is required.', 'error');
        const parsedP = Number(newProd.price || variations[0]?.price || 0);
        if (!Number.isFinite(parsedP) || parsedP < 0) return toast('Valid base price is required.', 'error');
        if (!newLocationIds.length) return toast('Select at least one business location.', 'error');

        const createdRes = await AdminApi.post('/api/products', {
          name: newProd.name.trim(),
          subtitle: newProd.subtitle.trim() || null,
          brand: newProd.brand.trim() || null,
          category_id: newProd.category_id ? parseInt(newProd.category_id, 10) : null,
          price: parsedP,
          product_type: 'normal',
          has_variations: true,
          location_ids: newLocationIds,
          variation_attributes: selectedAttrs.map((a, idx) => ({
            attribute_id: Number(a.attribute_id ?? a.id),
            display_order: idx,
          })),
          variations: formattedVars,
        });
        toast(`Created "${createdRes?.product?.name || newProd.name}" with ${formattedVars.length} variations.`, 'success');
        setNewProd({ name: '', price: '', category_id: '', subtitle: '', brand: '' });
        setSelectedAttrs([]);
        setSelectedOptMap({});
        setVariations([]);
      }
      runSearch(searchQuery);
    } catch (err) {
      toast(err.message || 'Failed to save variation product.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>Add Variation Product</h1>
          <p>
            Search an existing product and click <strong>Add / Select</strong> to attach Size & Colour combinations with unique SKUs/barcodes, or create a new variable product directly.
          </p>
        </div>
        {onNavigate ? (
          <button type="button" className="adm-btn adm-btn-secondary" onClick={() => onNavigate('products')}>
            <FiBox /> Back to Inventory
          </button>
        ) : null}
      </div>

      {/* Mode Switcher */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
        <button
          type="button"
          className={`adm-btn ${mode === 'attach' ? 'adm-btn-primary' : 'adm-btn-secondary'}`}
          onClick={() => setMode('attach')}
        >
          <FiSearch /> Attach to Existing Product
        </button>
        <button
          type="button"
          className={`adm-btn ${mode === 'create' ? 'adm-btn-primary' : 'adm-btn-secondary'}`}
          onClick={() => {
            setMode('create');
            setSelectedProduct(null);
            setSelectedAttrs([]);
            setSelectedOptMap({});
            setVariations([]);
          }}
        >
          <FiPlus /> Create New Variation Product
        </button>
      </div>

      {mode === 'attach' ? (
        <div className="adm-card" style={{ marginBottom: 18 }}>
          <div className="adm-card-head">
            <h3>Step 1: Search Product & Click Add / Select Variations</h3>
            <div className="adm-search-box">
              <FiSearch className="adm-search-icon" />
              <input
                type="text"
                placeholder="Search product name, SKU or barcode…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="adm-table-wrap" style={{ maxHeight: 280, overflowY: 'auto' }}>
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Product Name</th>
                  <th>Category</th>
                  <th>Base Price</th>
                  <th>Variations</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {searching ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: '#64748b' }}>Searching…</td>
                  </tr>
                ) : searchResults.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: '#64748b' }}>No products found.</td>
                  </tr>
                ) : (
                  searchResults.map((p) => {
                    const isPicked = selectedProduct && Number(selectedProduct.id) === Number(p.id);
                    const varCount = Array.isArray(p.variations) ? p.variations.length : 0;
                    return (
                      <tr key={p.id} style={isPicked ? { background: '#eff6ff' } : undefined}>
                        <td>
                          <strong>{p.name}</strong>
                          {p.sku ? <div style={{ fontSize: 11, color: '#64748b' }}>SKU: {p.sku}</div> : null}
                        </td>
                        <td>{p.category_name || '—'}</td>
                        <td>₹{Number(p.price || 0).toFixed(2)}</td>
                        <td>
                          {varCount > 0 ? (
                            <span className="adm-badge adm-badge-blue">{varCount} Variations</span>
                          ) : (
                            <span className="adm-badge adm-badge-gray">Standard</span>
                          )}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className={`adm-btn ${isPicked ? 'adm-btn-primary' : 'adm-btn-secondary'}`}
                            style={{ height: 30, fontSize: 12 }}
                            onClick={() => handleSelectExistingProduct(p)}
                          >
                            {isPicked ? <><FiCheckCircle /> Selected</> : <><FiPlus /> Select / Add Variations</>}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="adm-card" style={{ marginBottom: 18, padding: 18 }}>
          <h3 style={{ marginTop: 0, marginBottom: 14 }}>Step 1: New Product Details</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 14 }}>
            <div className="adm-field" style={{ marginBottom: 0 }}>
              <label className="adm-label">Product Name *</label>
              <input
                className="adm-input"
                placeholder="e.g. Classic Polo T-Shirt"
                value={newProd.name}
                onChange={(e) => setNewProd((p) => ({ ...p, name: e.target.value }))}
              />
            </div>
            <div className="adm-field" style={{ marginBottom: 0 }}>
              <label className="adm-label">Default Price *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="adm-input"
                placeholder="499.00"
                value={newProd.price}
                onChange={(e) => setNewProd((p) => ({ ...p, price: e.target.value }))}
              />
            </div>
            <div className="adm-field" style={{ marginBottom: 0 }}>
              <label className="adm-label">Category</label>
              <AdminSelect
                value={newProd.category_id}
                onChange={(val) => setNewProd((p) => ({ ...p, category_id: val }))}
                options={[
                  { value: '', label: 'Select Category…' },
                  ...categories.map((c) => ({ value: String(c.id), label: c.name })),
                ]}
              />
            </div>
            <div className="adm-field" style={{ marginBottom: 0 }}>
              <label className="adm-label">Brand</label>
              <input
                className="adm-input"
                placeholder="Optional"
                value={newProd.brand}
                onChange={(e) => setNewProd((p) => ({ ...p, brand: e.target.value }))}
              />
            </div>
          </div>
          <LocationPicker
            selectedIds={newLocationIds}
            onChange={setNewLocationIds}
            label="Visible in Locations *"
          />
        </div>
      )}

      {(mode === 'create' || selectedProduct) ? (
        <div className="adm-card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <FiLayers />
                {mode === 'attach'
                  ? `Step 2: Configure Variations — ${selectedProduct.name}`
                  : 'Step 2: Configure Variation Combinations'}
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#64748b' }}>
                Assign a unique SKU & Barcode per combination so hardware barcode scans add that exact SKU & variation straight to cart.
              </p>
            </div>
            <button
              type="button"
              className="adm-btn adm-btn-primary"
              disabled={saving}
              onClick={handleSave}
            >
              <FiSave /> {saving ? 'Saving…' : 'Save Variation Product'}
            </button>
          </div>

          <ProductVariationBuilder
            productId={mode === 'attach' ? selectedProduct?.id : null}
            basePrice={mode === 'attach' ? selectedProduct?.price : newProd.price}
            selectedAttributes={selectedAttrs}
            selectedOptionIds={selectedOptMap}
            variations={variations}
            onChange={({ variation_attributes, selectedOptionIds, variations: nextVars }) => {
              setSelectedAttrs(variation_attributes);
              setSelectedOptMap(selectedOptionIds);
              setVariations(nextVars);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { FiEdit2, FiPlus, FiSearch, FiSliders, FiTrash2, FiX } from 'react-icons/fi';
import { AdminApi, useAdminLocation } from '../adminApi';
import { AdminModal, AdminSelect, useAdminFeedback } from '../adminUi';

function emptyAttributeDraft() {
  return {
    id: null,
    name: '',
    display_order: 0,
    status: 'Active',
    options: [{ name: '', color_hex: '', display_order: 0, status: 'Active' }],
  };
}

export default function VariationsPage() {
  const { toast, confirm } = useAdminFeedback();
  const { version: locVersion } = useAdminLocation();

  const [attributes, setAttributes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState(() => emptyAttributeDraft());
  const [saving, setSaving] = useState(false);
  const [quickPresets] = useState([
    { name: 'Size', options: ['Small', 'Medium', 'Large'] },
    { name: 'Colour', options: ['Black', 'Blue', 'Red'] },
  ]);

  const loadAttributes = async (q = search) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ include_inactive: 'true' });
      if (q.trim()) qs.set('search', q.trim());
      const res = await AdminApi.get(`/api/variations/attributes?${qs.toString()}`);
      setAttributes(Array.isArray(res?.attributes) ? res.attributes : []);
    } catch (err) {
      toast(err.message || 'Failed to load variations.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAttributes(search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locVersion]);

  useEffect(() => {
    const t = setTimeout(() => loadAttributes(search), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const openCreateModal = (preset = null) => {
    if (preset) {
      setDraft({
        id: null,
        name: preset.name,
        display_order: attributes.length,
        status: 'Active',
        options: preset.options.map((n, i) => ({ name: n, color_hex: '', display_order: i, status: 'Active' })),
      });
    } else {
      setDraft({ ...emptyAttributeDraft(), display_order: attributes.length });
    }
    setModalOpen(true);
  };

  const openEditModal = (attr) => {
    setDraft({
      id: attr.id,
      name: attr.name || '',
      display_order: attr.display_order || 0,
      status: attr.status || 'Active',
      options:
        Array.isArray(attr.options) && attr.options.length > 0
          ? attr.options.map((o, i) => ({
              id: o.id,
              name: o.name || '',
              color_hex: o.color_hex || '',
              display_order: o.display_order ?? i,
              status: o.status || 'Active',
            }))
          : [{ name: '', color_hex: '', display_order: 0, status: 'Active' }],
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    const cleanName = draft.name.trim();
    if (!cleanName) return toast('Attribute name is required.', 'error');

    const cleanOptions = (draft.options || [])
      .filter((o) => String(o.name || '').trim() !== '')
      .map((o, idx) => ({
        ...(o.id ? { id: o.id } : {}),
        name: String(o.name).trim(),
        color_hex: String(o.color_hex || '').trim() || null,
        display_order: idx,
        status: o.status || 'Active',
      }));

    if (cleanOptions.length === 0) {
      return toast('Add at least one variation option value.', 'error');
    }

    setSaving(true);
    try {
      const payload = {
        name: cleanName,
        display_order: Number(draft.display_order) || 0,
        status: draft.status,
        options: cleanOptions,
      };
      if (draft.id) {
        await AdminApi.put(`/api/variations/attributes/${draft.id}`, payload);
        toast('Variation attribute updated.', 'success');
      } else {
        await AdminApi.post('/api/variations/attributes', payload);
        toast('Variation attribute created.', 'success');
      }
      setModalOpen(false);
      await loadAttributes(search);
    } catch (err) {
      toast(err.message || 'Could not save variation attribute.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (attr) => {
    const ok = await confirm({
      title: `Delete "${attr.name}"?`,
      message: 'This variation attribute and its options will be removed.',
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await AdminApi.del(`/api/variations/attributes/${attr.id}`);
      toast('Variation attribute deleted.', 'success');
      await loadAttributes(search);
    } catch (err) {
      toast(err.message || 'Could not delete variation attribute.', 'error');
    }
  };

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>Create Variation</h1>
          <p>
            Define reusable product variation attributes (such as Size and Colour) and their values to attach onto products.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {quickPresets.map((p) => (
            <button
              key={p.name}
              type="button"
              className="adm-btn adm-btn-secondary"
              onClick={() => openCreateModal(p)}
            >
              <FiPlus /> Preset: {p.name}
            </button>
          ))}
          <button type="button" className="adm-btn adm-btn-primary" onClick={() => openCreateModal(null)}>
            <FiPlus /> Create Variation
          </button>
        </div>
      </div>

      <div className="adm-card">
        <div className="adm-card-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FiSliders />
            <h3>Variation Attributes ({attributes.length})</h3>
          </div>
          <div className="adm-search-box">
            <FiSearch className="adm-search-icon" />
            <input
              type="text"
              placeholder="Search variation or option…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div style={{ padding: 24, textAlign: 'center', color: '#64748b' }}>Loading variations…</div>
        ) : attributes.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: '#64748b' }}>
            No variation attributes configured yet. Click <strong>Create Variation</strong> above to add Size (Small, Medium, Large) or Colour (Black, Blue, Red).
          </div>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Attribute Name</th>
                  <th>Options / Values</th>
                  <th>Linked Products</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {attributes.map((attr) => (
                  <tr key={attr.id}>
                    <td>
                      <strong>{attr.name}</strong>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {(attr.options || []).map((o) => (
                          <span
                            key={o.id}
                            className={`adm-badge ${o.status === 'Inactive' ? 'adm-badge-gray' : 'adm-badge-blue'}`}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                          >
                            {o.color_hex ? (
                              <span
                                style={{
                                  width: 9,
                                  height: 9,
                                  borderRadius: '50%',
                                  background: o.color_hex,
                                  border: '1px solid rgba(0,0,0,0.2)',
                                }}
                              />
                            ) : null}
                            {o.name}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>{attr.linked_product_count || 0} product(s)</td>
                    <td>
                      <span className={`adm-badge ${attr.status === 'Inactive' ? 'adm-badge-gray' : 'adm-badge-green'}`}>
                        {attr.status}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button type="button" className="adm-act-btn edit" onClick={() => openEditModal(attr)}>
                          <FiEdit2 size={13} /> Edit
                        </button>
                        <button type="button" className="adm-act-btn delete" onClick={() => handleDelete(attr)}>
                          <FiTrash2 size={13} /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <AdminModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={draft.id ? `Edit Variation — ${draft.name}` : 'Create Variation'}
        icon={<FiSliders />}
        size="md"
        footer={
          <>
            <button type="button" className="adm-btn adm-btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="button" className="adm-btn adm-btn-primary" disabled={saving} onClick={handleSave}>
              {saving ? 'Saving…' : 'Save Variation'}
            </button>
          </>
        }
      >
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
            <div className="adm-field" style={{ marginBottom: 0 }}>
              <label className="adm-label">Attribute Name *</label>
              <input
                className="adm-input"
                placeholder="e.g. Size, Colour"
                value={draft.name}
                onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
              />
            </div>
            <div className="adm-field" style={{ marginBottom: 0 }}>
              <label className="adm-label">Status</label>
              <AdminSelect
                value={draft.status}
                onChange={(val) => setDraft((p) => ({ ...p, status: val }))}
                options={[
                  { value: 'Active', label: 'Active' },
                  { value: 'Inactive', label: 'Inactive' },
                ]}
              />
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <label className="adm-label" style={{ margin: 0 }}>Variation Option Values *</label>
              <button
                type="button"
                className="adm-btn adm-btn-secondary"
                style={{ height: 30, fontSize: 12 }}
                onClick={() =>
                  setDraft((p) => ({
                    ...p,
                    options: [
                      ...p.options,
                      { name: '', color_hex: '', display_order: p.options.length, status: 'Active' },
                    ],
                  }))
                }
              >
                <FiPlus size={12} /> Add Value
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {draft.options.map((opt, idx) => (
                <div key={idx} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    className="adm-input"
                    style={{ flex: 2 }}
                    placeholder="Value name (e.g. Small, Black)"
                    value={opt.name}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        options: p.options.map((o, i) => (i === idx ? { ...o, name: e.target.value } : o)),
                      }))
                    }
                  />
                  <input
                    type="text"
                    className="adm-input"
                    style={{ flex: 1, maxWidth: 110 }}
                    placeholder="#hex (opt)"
                    value={opt.color_hex || ''}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        options: p.options.map((o, i) => (i === idx ? { ...o, color_hex: e.target.value } : o)),
                      }))
                    }
                  />
                  {draft.options.length > 1 ? (
                    <button
                      type="button"
                      className="adm-act-btn delete"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          options: p.options.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      <FiX size={13} />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </form>
      </AdminModal>
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import {
  FiCheck,
  FiCheckCircle,
  FiCopy,
  FiEdit2,
  FiExternalLink,
  FiPhone,
  FiPlus,
  FiRefreshCw,
  FiSave,
  FiSearch,
  FiTrash2,
  FiTruck,
  FiUser,
  FiX,
  FiXCircle,
} from 'react-icons/fi';
import { AdminApi, useAdminLocation } from '../adminApi';
import { AdminModal, AdminSelect, useAdminFeedback } from '../adminUi';
import './SmartOrderingPages.css';

const EMPTY_FORM = {
  name: '',
  phone: '',
  status: 'Active',
};

export default function DeliveryPartnersPage({ businessId }) {
  const { toast, confirm } = useAdminFeedback();
  const { locations, writeLocationId, version: locVersion } = useAdminLocation();

  const [partners, setPartners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErr, setFormErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [copiedPortalUrl, setCopiedPortalUrl] = useState(false);

  const activeLocObj = useMemo(
    () => locations.find((l) => Number(l.id) === Number(writeLocationId)) || null,
    [locations, writeLocationId]
  );

  const partnerPortalUrl = useMemo(() => {
    if (typeof window === 'undefined' || !businessId || !writeLocationId) return '';
    return `${window.location.origin}/delivery/partner/${encodeURIComponent(businessId)}/${encodeURIComponent(writeLocationId)}`;
  }, [businessId, writeLocationId]);

  const handleCopyPortalUrl = async () => {
    if (!partnerPortalUrl) return;
    try {
      await navigator.clipboard.writeText(partnerPortalUrl);
      setCopiedPortalUrl(true);
      setTimeout(() => setCopiedPortalUrl(false), 1800);
    } catch {
      toast('Copy the URL manually from the bar.', 'error');
    }
  };

  const loadPartners = async () => {
    if (!writeLocationId) {
      setPartners([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (businessId) qs.set('business_id', businessId);
      qs.set('location_id', String(writeLocationId));
      const res = await AdminApi.get(`/api/delivery/partners?${qs.toString()}`, {
        locationId: writeLocationId,
      });
      setPartners(Array.isArray(res.partners) ? res.partners : []);
    } catch (err) {
      toast(err.message || 'Failed to load delivery partners.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPartners();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessId, writeLocationId, locVersion]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return partners.filter((p) => {
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.phone || '').toLowerCase().includes(q)
      );
    });
  }, [partners, search, statusFilter]);

  const stats = useMemo(() => {
    const total = partners.length;
    const active = partners.filter((p) => p.status === 'Active').length;
    return { total, active, inactive: total - active };
  }, [partners]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormErr('');
    setModalOpen(true);
  };

  const openEdit = (partner) => {
    setEditingId(partner.id);
    setForm({
      name: partner.name || '',
      phone: partner.phone || '',
      status: partner.status === 'Inactive' ? 'Inactive' : 'Active',
    });
    setFormErr('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    setFormErr('');
    if (!writeLocationId) {
      return setFormErr('Please select a business location first.');
    }
    const name = form.name.trim();
    const phone = form.phone.trim();
    if (!name) return setFormErr('Delivery partner name is required.');
    if (!phone) return setFormErr('Contact phone number is required.');

    setSaving(true);
    try {
      const payload = {
        business_id: businessId,
        location_id: writeLocationId,
        name,
        phone,
        status: form.status === 'Inactive' ? 'Inactive' : 'Active',
      };
      if (editingId) {
        await AdminApi.put(`/api/delivery/partners/${editingId}`, payload, {
          locationId: writeLocationId,
        });
        toast('Delivery partner updated successfully.', 'success');
      } else {
        await AdminApi.post('/api/delivery/partners', payload, {
          locationId: writeLocationId,
        });
        toast('Delivery partner added successfully.', 'success');
      }
      setModalOpen(false);
      await loadPartners();
    } catch (err) {
      setFormErr(err.message || 'Failed to save delivery partner.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (partner) => {
    const nextStatus = partner.status === 'Active' ? 'Inactive' : 'Active';
    setTogglingId(partner.id);
    try {
      await AdminApi.patch(
        `/api/delivery/partners/${partner.id}/status`,
        { status: nextStatus, location_id: writeLocationId },
        { locationId: writeLocationId }
      );
      toast(`${partner.name} marked ${nextStatus}.`, 'success');
      await loadPartners();
    } catch (err) {
      toast(err.message || 'Failed to update partner status.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (partner) => {
    const ok = await confirm({
      title: 'Delete Delivery Partner',
      message: `Remove delivery partner "${partner.name}" (${partner.phone})? Existing orders will preserve historical records cleanly.`,
      confirmText: 'Delete Partner',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await AdminApi.del(
        `/api/delivery/partners/${partner.id}?location_id=${encodeURIComponent(writeLocationId)}`,
        { locationId: writeLocationId }
      );
      toast('Delivery partner deleted.', 'success');
      await loadPartners();
    } catch (err) {
      toast(err.message || 'Failed to delete delivery partner.', 'error');
    }
  };

  return (
    <div className="so-page">
      <header className="so-head">
        <div className="so-head-left">
          <div className="so-head-icon">
            <FiTruck />
          </div>
          <div>
            <h1>Delivery Partners</h1>
            <p>
              Manage branch-specific delivery riders for{' '}
              <strong>{activeLocObj?.name || (writeLocationId ? `Location #${writeLocationId}` : 'Selected Location')}</strong>.
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="adm-btn adm-btn-secondary" onClick={loadPartners} disabled={loading}>
            <FiRefreshCw /> Refresh
          </button>
          <button type="button" className="adm-btn adm-btn-primary" onClick={openCreate}>
            <FiPlus /> Add Delivery Partner
          </button>
        </div>
      </header>

      {partnerPortalUrl && (
        <section className="so-card" style={{ marginBottom: 16, padding: '14px 18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0, flex: '1 1 320px' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 4 }}>
                Delivery Partner Login URL ({activeLocObj?.name || `Location #${writeLocationId}`})
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', wordBreak: 'break-all' }}>
                {partnerPortalUrl}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button type="button" className="adm-btn adm-btn-secondary" onClick={handleCopyPortalUrl}>
                {copiedPortalUrl ? <FiCheck /> : <FiCopy />}
                <span>{copiedPortalUrl ? 'Copied' : 'Copy URL'}</span>
              </button>
              <a
                href={partnerPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="adm-btn adm-btn-primary"
                style={{ textDecoration: 'none' }}
              >
                <FiExternalLink />
                <span>Open</span>
              </a>
            </div>
          </div>
        </section>
      )}

      <div className="so-summary-grid">
        <div className="so-summary-card">
          <div className="so-head-icon" style={{ background: '#dcfce7', color: '#15803d' }}>
            <FiTruck />
          </div>
          <div>
            <div style={{ fontSize: 12.5, color: '#64748b', fontWeight: 600 }}>Total Partners</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: '#0f172a' }}>{stats.total}</div>
          </div>
        </div>

        <div className="so-summary-card">
          <div className="so-head-icon" style={{ background: '#dbeafe', color: '#1d4ed8' }}>
            <FiCheckCircle />
          </div>
          <div>
            <div style={{ fontSize: 12.5, color: '#64748b', fontWeight: 600 }}>Active Partners</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: '#1d4ed8' }}>{stats.active}</div>
          </div>
        </div>

        <div className="so-summary-card">
          <div className="so-head-icon" style={{ background: '#ffedd5', color: '#c2410c' }}>
            <FiXCircle />
          </div>
          <div>
            <div style={{ fontSize: 12.5, color: '#64748b', fontWeight: 600 }}>Inactive Partners</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: '#c2410c' }}>{stats.inactive}</div>
          </div>
        </div>
      </div>

      <section className="so-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 360 }}>
            <FiSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              className="am-input"
              style={{ paddingLeft: 36 }}
              placeholder="Search partner name or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <AdminSelect
              value={statusFilter}
              onChange={(v) => setStatusFilter(v)}
              options={[
                { value: 'All', label: 'All Statuses' },
                { value: 'Active', label: 'Active Only' },
                { value: 'Inactive', label: 'Inactive Only' },
              ]}
            />
          </div>
        </div>

        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>Loading delivery partners…</div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: 44, textAlign: 'center', color: '#64748b' }}>
            <FiTruck size={34} style={{ opacity: 0.45, marginBottom: 10 }} />
            <div style={{ fontWeight: 700, fontSize: 15, color: '#0f172a', marginBottom: 4 }}>
              {partners.length === 0 ? 'No delivery partners added for this location' : 'No matching delivery partners'}
            </div>
            <div style={{ fontSize: 13, marginBottom: 16 }}>
              {partners.length === 0
                ? 'Add riders here so POS staff can assign them to incoming Food Delivery orders.'
                : 'Try adjusting your search query or status filter.'}
            </div>
            {partners.length === 0 && (
              <button type="button" className="adm-btn adm-btn-primary" onClick={openCreate}>
                <FiPlus /> Add First Delivery Partner
              </button>
            )}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="adm-data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '1.5px solid #e2e8f0', textAlign: 'left', fontSize: 12, color: '#64748b', textTransform: 'uppercase' }}>
                  <th style={{ padding: '12px 10px' }}>Partner Name</th>
                  <th style={{ padding: '12px 10px' }}>Phone Number</th>
                  <th style={{ padding: '12px 10px' }}>Status</th>
                  <th style={{ padding: '12px 10px' }}>Active Toggle</th>
                  <th style={{ padding: '12px 10px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const isActive = p.status === 'Active';
                  return (
                    <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '14px 10px', fontWeight: 700, color: '#0f172a' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <FiUser color="#16a34a" />
                          <span>{p.name}</span>
                        </div>
                      </td>
                      <td style={{ padding: '14px 10px', color: '#334155', fontWeight: 600 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <FiPhone size={13} color="#64748b" />
                          <span>{p.phone}</span>
                        </div>
                      </td>
                      <td style={{ padding: '14px 10px' }}>
                        <span className={`adm-badge ${isActive ? 'adm-badge-green' : 'adm-badge-gray'}`}>
                          {isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td style={{ padding: '14px 10px' }}>
                        <label className="adm-switch" title={isActive ? 'Disable Partner' : 'Enable Partner'}>
                          <input
                            type="checkbox"
                            checked={isActive}
                            disabled={togglingId === p.id}
                            onChange={() => handleToggleStatus(p)}
                          />
                          <span className="adm-switch-slider" />
                        </label>
                      </td>
                      <td style={{ padding: '14px 10px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 8 }}>
                          <button type="button" className="adm-act-btn edit" onClick={() => openEdit(p)}>
                            <FiEdit2 /> Edit
                          </button>
                          <button type="button" className="adm-act-btn delete" onClick={() => handleDelete(p)}>
                            <FiTrash2 /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <AdminModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Delivery Partner' : 'Add Delivery Partner'}
        subtitle={`Assigns strictly to ${activeLocObj?.name || `Location #${writeLocationId}`}.`}
        icon={<FiTruck />}
        iconColor="green"
        size="sm"
        footer={
          <>
            <button type="button" className="adm-btn adm-btn-secondary" onClick={() => setModalOpen(false)}>
              <FiX /> Cancel
            </button>
            <button type="button" className="adm-btn adm-btn-primary" onClick={handleSave} disabled={saving}>
              <FiSave /> {saving ? 'Saving…' : editingId ? 'Update Partner' : 'Save Partner'}
            </button>
          </>
        }
      >
        <form onSubmit={handleSave}>
          {formErr && (
            <div style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 12px', fontSize: 13, marginBottom: 14 }}>
              {formErr}
            </div>
          )}
          <div className="am-form-group">
            <label className="am-label">Partner Name *</label>
            <input
              type="text"
              className="am-input"
              placeholder="e.g. Rahul Verma"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
          </div>
          <div className="am-form-group">
            <label className="am-label">Phone Number *</label>
            <input
              type="text"
              className="am-input"
              placeholder="e.g. +91 9876543210"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              required
            />
          </div>
          <div className="am-form-group" style={{ marginBottom: 0 }}>
            <label className="am-label">Status</label>
            <AdminSelect
              value={form.status}
              onChange={(v) => setForm((f) => ({ ...f, status: v }))}
              options={[
                { value: 'Active', label: 'Active' },
                { value: 'Inactive', label: 'Inactive' },
              ]}
            />
          </div>
        </form>
      </AdminModal>
    </div>
  );
}

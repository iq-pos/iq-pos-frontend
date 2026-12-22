import React, { useEffect, useMemo, useState } from 'react';
import {
  FiCheckCircle,
  FiCopy,
  FiEdit2,
  FiEye,
  FiEyeOff,
  FiKey,
  FiLock,
  FiPhone,
  FiPlus,
  FiRefreshCw,
  FiSave,
  FiSearch,
  FiShield,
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
  password: '',
  status: 'Active',
};

const EMPTY_RESET_FORM = {
  newPassword: '',
  confirmPassword: '',
  adminPassword: '',
};

function PasswordField({
  label,
  value,
  onChange,
  placeholder,
  visible,
  onToggleVisible,
  required = false,
  autoComplete = 'new-password',
}) {
  return (
    <div className="am-form-group">
      <label className="am-label">{label}</label>
      <div style={{ position: 'relative' }}>
        <input
          type={visible ? 'text' : 'password'}
          className="am-input"
          style={{ paddingRight: 40 }}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          required={required}
          autoComplete={autoComplete}
        />
        <button
          type="button"
          onClick={onToggleVisible}
          aria-label={visible ? 'Hide password' : 'Show password'}
          style={{
            position: 'absolute',
            right: 8,
            top: '50%',
            transform: 'translateY(-50%)',
            width: 28,
            height: 28,
            border: 'none',
            background: 'transparent',
            color: '#64748b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            borderRadius: 6,
          }}
        >
          {visible ? <FiEyeOff size={16} /> : <FiEye size={16} />}
        </button>
      </div>
    </div>
  );
}

function formatDateTime(val) {
  if (!val) return 'Never logged in';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString();
}

export default function DeliveryPartnersPage({ businessId }) {
  const { toast, confirm } = useAdminFeedback();
  const { locations, writeLocationId, version: locVersion } = useAdminLocation();

  const [partners, setPartners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  // Add / Edit partner modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPartner, setEditingPartner] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  // View partner details modal
  const [viewingPartner, setViewingPartner] = useState(null);
  const [revealed, setRevealed] = useState({ partnerId: null, password: '', visible: true });

  // Verify admin password modal (for View Password)
  const [verifyTarget, setVerifyTarget] = useState(null);
  const [verifyAdminPassword, setVerifyAdminPassword] = useState('');
  const [showVerifyAdminPassword, setShowVerifyAdminPassword] = useState(false);
  const [verifyErr, setVerifyErr] = useState('');
  const [verifying, setVerifying] = useState(false);

  // Reset password modal (requires New Password, Confirm Password, and Admin Password)
  const [resetTarget, setResetTarget] = useState(null);
  const [resetForm, setResetForm] = useState(EMPTY_RESET_FORM);
  const [showResetNew, setShowResetNew] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showResetAdmin, setShowResetAdmin] = useState(false);
  const [resetErr, setResetErr] = useState('');
  const [resetting, setResetting] = useState(false);

  const activeLocObj = useMemo(
    () => locations.find((l) => Number(l.id) === Number(writeLocationId)) || null,
    [locations, writeLocationId]
  );

  const clearRevealed = () => setRevealed({ partnerId: null, password: '', visible: true });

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
      const list = Array.isArray(res.partners) ? res.partners : [];
      setPartners(list);
      setViewingPartner((prev) => (prev ? list.find((p) => p.id === prev.id) || null : null));
      setEditingPartner((prev) => (prev ? list.find((p) => p.id === prev.id) || null : null));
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
    setEditingPartner(null);
    setForm(EMPTY_FORM);
    setShowCreatePassword(false);
    setFormErr('');
    setModalOpen(true);
  };

  const openEdit = (partner) => {
    clearRevealed();
    setEditingPartner(partner);
    setForm({
      name: partner.name || '',
      phone: partner.phone || '',
      password: '',
      status: partner.status === 'Inactive' ? 'Inactive' : 'Active',
    });
    setFormErr('');
    setModalOpen(true);
  };

  const openView = (partner) => {
    clearRevealed();
    setViewingPartner(partner);
  };

  const closeView = () => {
    clearRevealed();
    setViewingPartner(null);
  };

  const openVerifyPassword = (partner) => {
    setVerifyTarget(partner);
    setVerifyAdminPassword('');
    setShowVerifyAdminPassword(false);
    setVerifyErr('');
  };

  const openResetPassword = (partner) => {
    setResetTarget(partner);
    setResetForm(EMPTY_RESET_FORM);
    setShowResetNew(false);
    setShowResetConfirm(false);
    setShowResetAdmin(false);
    setResetErr('');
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
      if (editingPartner) {
        // Normal edits (name, phone, status) never require admin password or alter password.
        const payload = {
          business_id: businessId,
          location_id: writeLocationId,
          name,
          phone,
          status: form.status === 'Inactive' ? 'Inactive' : 'Active',
        };
        await AdminApi.put(`/api/delivery/partners/${editingPartner.id}`, payload, {
          locationId: writeLocationId,
        });
        toast('Delivery partner updated successfully.', 'success');
      } else {
        const trimmedPassword = form.password.trim();
        if (trimmedPassword && trimmedPassword.length < 4) {
          setSaving(false);
          return setFormErr('Password must be at least 4 characters.');
        }
        const payload = {
          business_id: businessId,
          location_id: writeLocationId,
          name,
          phone,
          status: form.status === 'Inactive' ? 'Inactive' : 'Active',
          ...(trimmedPassword ? { password: trimmedPassword } : {}),
        };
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

  const handleVerifyAndViewPassword = async (e) => {
    e?.preventDefault();
    if (!verifyTarget) return;
    setVerifyErr('');
    if (!verifyAdminPassword) {
      return setVerifyErr('Please enter your admin password to continue.');
    }
    setVerifying(true);
    try {
      const res = await AdminApi.post(
        `/api/delivery/partners/${verifyTarget.id}/view-password`,
        {
          business_id: businessId,
          location_id: writeLocationId,
          admin_password: verifyAdminPassword,
        },
        { locationId: writeLocationId }
      );
      const target = verifyTarget;
      setVerifyTarget(null);
      setVerifyAdminPassword('');
      if (viewingPartner?.id !== target.id) {
        setViewingPartner(target);
      }
      setRevealed({
        partnerId: target.id,
        password: String(res.password ?? ''),
        visible: true,
      });
    } catch (err) {
      setVerifyErr(err.message || 'Unable to verify admin password.');
    } finally {
      setVerifying(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e?.preventDefault();
    if (!resetTarget) return;
    setResetErr('');

    const newPassword = resetForm.newPassword.trim();
    const confirmPassword = resetForm.confirmPassword.trim();
    const adminPassword = resetForm.adminPassword;

    if (!newPassword) {
      return setResetErr('New password is required.');
    }
    if (newPassword.length < 4) {
      return setResetErr('New password must be at least 4 characters.');
    }
    if (!confirmPassword) {
      return setResetErr('Please confirm the new password.');
    }
    if (newPassword !== confirmPassword) {
      return setResetErr('New password and confirm password do not match.');
    }
    if (!adminPassword) {
      return setResetErr('Please enter your admin password to verify this reset.');
    }

    setResetting(true);
    try {
      const res = await AdminApi.post(
        `/api/delivery/partners/${resetTarget.id}/reset-password`,
        {
          business_id: businessId,
          location_id: writeLocationId,
          new_password: newPassword,
          confirm_password: confirmPassword,
          admin_password: adminPassword,
        },
        { locationId: writeLocationId }
      );
      if (revealed.partnerId === resetTarget.id) {
        clearRevealed();
      }
      if (res.partner) {
        setPartners((prev) => prev.map((p) => (p.id === res.partner.id ? res.partner : p)));
        setViewingPartner((prev) => (prev && prev.id === res.partner.id ? res.partner : prev));
        setEditingPartner((prev) => (prev && prev.id === res.partner.id ? res.partner : prev));
      } else {
        await loadPartners();
      }
      setResetTarget(null);
      setResetForm(EMPTY_RESET_FORM);
      toast('Delivery partner password reset successfully.', 'success');
    } catch (err) {
      setResetErr(err.message || 'Failed to reset delivery partner password.');
    } finally {
      setResetting(false);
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
      if (viewingPartner?.id === partner.id) closeView();
      toast('Delivery partner deleted.', 'success');
      await loadPartners();
    } catch (err) {
      toast(err.message || 'Failed to delete delivery partner.', 'error');
    }
  };

  const renderPasswordActions = (partner) => {
    const isRevealedHere = revealed.partnerId === partner.id && revealed.password !== '';
    return (
      <div
        style={{
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: 12,
          padding: 14,
          marginTop: 4,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            marginBottom: isRevealedHere || (partner.has_password && !partner.can_view_password) ? 10 : 0,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
              <FiLock size={14} color="#16a34a" />
              <span>Partner Login Password</span>
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
              {partner.has_password
                ? 'Password is configured. Admin password verification is required to view or reset it.'
                : 'No password set yet. Reset password to enable Partner App login.'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {partner.has_password && (
              <button
                type="button"
                className="adm-btn adm-btn-secondary"
                style={{ height: 34, padding: '0 12px', fontSize: 12.5 }}
                onClick={() => openVerifyPassword(partner)}
              >
                <FiEye size={14} /> View Password
              </button>
            )}
            <button
              type="button"
              className="adm-btn adm-btn-primary"
              style={{ height: 34, padding: '0 12px', fontSize: 12.5 }}
              onClick={() => openResetPassword(partner)}
            >
              <FiKey size={14} /> Reset Password
            </button>
          </div>
        </div>

        {partner.has_password && !partner.can_view_password && (
          <div
            style={{
              background: '#fffbeb',
              border: '1px solid #fde68a',
              color: '#92400e',
              borderRadius: 8,
              padding: '8px 10px',
              fontSize: 12,
              lineHeight: 1.4,
            }}
          >
            This password was created before viewable password storage was enabled. Click{' '}
            <strong>Reset Password</strong> to store a new viewable password.
          </div>
        )}

        {isRevealedHere && (
          <div
            style={{
              background: '#f0fdf4',
              border: '1px solid #bbf7d0',
              borderRadius: 10,
              padding: '10px 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#15803d', textTransform: 'uppercase', letterSpacing: 0.4 }}>
                Verified Partner Password
              </div>
              <div
                style={{
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  fontSize: 15,
                  fontWeight: 700,
                  color: '#0f172a',
                  marginTop: 2,
                  wordBreak: 'break-all',
                }}
              >
                {revealed.visible ? revealed.password : '•'.repeat(Math.max(revealed.password.length, 6))}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="adm-btn adm-btn-secondary"
                style={{ height: 32, padding: '0 10px', fontSize: 12 }}
                onClick={() => setRevealed((r) => ({ ...r, visible: !r.visible }))}
              >
                {revealed.visible ? <FiEyeOff size={13} /> : <FiEye size={13} />}{' '}
                {revealed.visible ? 'Hide' : 'Show'}
              </button>
              <button
                type="button"
                className="adm-btn adm-btn-secondary"
                style={{ height: 32, padding: '0 10px', fontSize: 12 }}
                onClick={() => {
                  navigator.clipboard?.writeText(revealed.password).catch(() => {});
                  toast('Partner password copied to clipboard.', 'success');
                }}
              >
                <FiCopy size={13} /> Copy
              </button>
              <button
                type="button"
                className="adm-btn adm-btn-secondary"
                style={{ height: 32, padding: '0 10px', fontSize: 12 }}
                onClick={clearRevealed}
              >
                <FiLock size={13} /> Lock
              </button>
            </div>
          </div>
        )}
      </div>
    );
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
        {businessId && writeLocationId && (
          <div
            style={{
              background: '#f0fdf4',
              border: '1px solid #bbf7d0',
              borderRadius: 10,
              padding: '10px 14px',
              marginBottom: 14,
              fontSize: 12.5,
              color: '#166534',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <span>
              <strong>Delivery Partner Login URL:</strong>{' '}
              <code>{`${typeof window !== 'undefined' ? window.location.origin : ''}/delivery-partner/${businessId}/${writeLocationId}`}</code>
            </span>
            <button
              type="button"
              className="adm-btn adm-btn-secondary"
              style={{ height: 30, padding: '0 10px', fontSize: 12 }}
              onClick={() => {
                const url = `${window.location.origin}/delivery-partner/${businessId}/${writeLocationId}`;
                navigator.clipboard?.writeText(url).catch(() => {});
                toast('Delivery Partner login URL copied.', 'success');
              }}
            >
              Copy URL
            </button>
          </div>
        )}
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
                  <th style={{ padding: '12px 10px' }}>Password</th>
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
                        <span className={`adm-badge ${p.has_password ? 'adm-badge-green' : 'adm-badge-gray'}`}>
                          {p.has_password ? 'Set' : 'Not Set'}
                        </span>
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
                        <div style={{ display: 'inline-flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <button type="button" className="adm-act-btn" onClick={() => openView(p)}>
                            <FiEye /> View
                          </button>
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

      {/* Add / Edit Delivery Partner Modal */}
      <AdminModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPartner ? 'Edit Delivery Partner' : 'Add Delivery Partner'}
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
              <FiSave /> {saving ? 'Saving…' : editingPartner ? 'Update Partner' : 'Save Partner'}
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
          {!editingPartner && (
            <PasswordField
              label="Password (Optional)"
              placeholder="Min 4 characters for Partner App login"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              visible={showCreatePassword}
              onToggleVisible={() => setShowCreatePassword((v) => !v)}
            />
          )}
          <div className="am-form-group" style={{ marginBottom: editingPartner ? 14 : 0 }}>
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
          {editingPartner && renderPasswordActions(editingPartner)}
        </form>
      </AdminModal>

      {/* View Delivery Partner Details Modal */}
      <AdminModal
        open={Boolean(viewingPartner)}
        onClose={closeView}
        title="Delivery Partner Details"
        subtitle={viewingPartner ? `${viewingPartner.name} • Location #${viewingPartner.location_id}` : ''}
        icon={<FiUser />}
        iconColor="green"
        size="sm"
        footer={
          <>
            <button type="button" className="adm-btn adm-btn-secondary" onClick={closeView}>
              <FiX /> Close
            </button>
            {viewingPartner && (
              <button
                type="button"
                className="adm-btn adm-btn-primary"
                onClick={() => {
                  const p = viewingPartner;
                  closeView();
                  openEdit(p);
                }}
              >
                <FiEdit2 /> Edit Partner
              </button>
            )}
          </>
        }
      >
        {viewingPartner && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 10,
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: 14,
              }}
            >
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Partner Name</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>{viewingPartner.name}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Phone Number</div>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#0f172a', marginTop: 2 }}>{viewingPartner.phone}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Status</div>
                <div style={{ marginTop: 4 }}>
                  <span className={`adm-badge ${viewingPartner.status === 'Active' ? 'adm-badge-green' : 'adm-badge-gray'}`}>
                    {viewingPartner.status}
                  </span>
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Password Status</div>
                <div style={{ marginTop: 4 }}>
                  <span className={`adm-badge ${viewingPartner.has_password ? 'adm-badge-green' : 'adm-badge-gray'}`}>
                    {viewingPartner.has_password ? 'Set' : 'Not Set'}
                  </span>
                </div>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Last Login</div>
                <div style={{ fontSize: 13, fontWeight: 500, color: '#334155', marginTop: 2 }}>
                  {formatDateTime(viewingPartner.last_login_at)}
                </div>
              </div>
            </div>

            {renderPasswordActions(viewingPartner)}
          </div>
        )}
      </AdminModal>

      {/* Verify Admin Password Modal (for View Password) */}
      <AdminModal
        open={Boolean(verifyTarget)}
        onClose={() => !verifying && setVerifyTarget(null)}
        title="Verify Admin Password"
        subtitle={
          verifyTarget
            ? `Enter your logged-in admin password to view ${verifyTarget.name}'s password.`
            : ''
        }
        icon={<FiShield />}
        iconColor="green"
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="adm-btn adm-btn-secondary"
              disabled={verifying}
              onClick={() => setVerifyTarget(null)}
            >
              <FiX /> Cancel
            </button>
            <button
              type="button"
              className="adm-btn adm-btn-primary"
              disabled={verifying}
              onClick={handleVerifyAndViewPassword}
            >
              <FiEye /> {verifying ? 'Verifying…' : 'Verify & View'}
            </button>
          </>
        }
      >
        <form onSubmit={handleVerifyAndViewPassword}>
          {verifyErr && (
            <div style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 12px', fontSize: 13, marginBottom: 14 }}>
              {verifyErr}
            </div>
          )}
          <PasswordField
            label="Your Admin Password *"
            placeholder="Enter currently logged-in admin password"
            value={verifyAdminPassword}
            onChange={(e) => setVerifyAdminPassword(e.target.value)}
            visible={showVerifyAdminPassword}
            onToggleVisible={() => setShowVerifyAdminPassword((v) => !v)}
            required
            autoComplete="current-password"
          />
        </form>
      </AdminModal>

      {/* Reset Partner Password Modal */}
      <AdminModal
        open={Boolean(resetTarget)}
        onClose={() => !resetting && setResetTarget(null)}
        title="Reset Partner Password"
        subtitle={
          resetTarget
            ? `Set a new password for ${resetTarget.name} (admin password required).`
            : ''
        }
        icon={<FiKey />}
        iconColor="green"
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="adm-btn adm-btn-secondary"
              disabled={resetting}
              onClick={() => setResetTarget(null)}
            >
              <FiX /> Cancel
            </button>
            <button
              type="button"
              className="adm-btn adm-btn-primary"
              disabled={resetting}
              onClick={handleResetPasswordSubmit}
            >
              <FiSave /> {resetting ? 'Resetting…' : 'Reset Password'}
            </button>
          </>
        }
      >
        <form onSubmit={handleResetPasswordSubmit}>
          {resetErr && (
            <div style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 12px', fontSize: 13, marginBottom: 14 }}>
              {resetErr}
            </div>
          )}
          <PasswordField
            label="New Password *"
            placeholder="Minimum 4 characters"
            value={resetForm.newPassword}
            onChange={(e) => setResetForm((f) => ({ ...f, newPassword: e.target.value }))}
            visible={showResetNew}
            onToggleVisible={() => setShowResetNew((v) => !v)}
            required
          />
          <PasswordField
            label="Confirm Password *"
            placeholder="Re-enter new password"
            value={resetForm.confirmPassword}
            onChange={(e) => setResetForm((f) => ({ ...f, confirmPassword: e.target.value }))}
            visible={showResetConfirm}
            onToggleVisible={() => setShowResetConfirm((v) => !v)}
            required
          />
          <div
            style={{
              borderTop: '1px solid #e2e8f0',
              paddingTop: 14,
              marginTop: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: '#0f172a', marginBottom: 10 }}>
              <FiShield size={14} color="#16a34a" />
              <span>Admin Verification Required</span>
            </div>
            <PasswordField
              label="Your Admin Password *"
              placeholder="Enter currently logged-in admin password"
              value={resetForm.adminPassword}
              onChange={(e) => setResetForm((f) => ({ ...f, adminPassword: e.target.value }))}
              visible={showResetAdmin}
              onToggleVisible={() => setShowResetAdmin((v) => !v)}
              required
              autoComplete="current-password"
            />
          </div>
        </form>
      </AdminModal>
    </div>
  );
}

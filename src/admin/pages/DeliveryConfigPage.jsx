import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FiCheck,
  FiCopy,
  FiEdit2,
  FiExternalLink,
  FiGrid,
  FiImage,
  FiList,
  FiRefreshCw,
  FiSave,
  FiSliders,
  FiTrash2,
  FiTruck,
  FiUpload,
  FiX,
} from 'react-icons/fi';
import { ADMIN_API_BASE, AdminApi, useAdminLocation } from '../adminApi';
import { AdminModal, useAdminFeedback } from '../adminUi';
import './SmartOrderingPages.css';

const SWATCHES_1 = ['#111827', '#000000', '#1e3a8a', '#991b1b', '#0f766e'];
const SWATCHES_2 = ['#16a34a', '#22c55e', '#eab308', '#ef4444', '#8b5cf6'];

function isValidHex(hex) {
  return /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/.test(String(hex || '').trim());
}

function resolveImgSrc(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  return `${ADMIN_API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

export default function DeliveryConfigPage({ businessId }) {
  const { toast, confirm } = useAdminFeedback();
  const { locations, writeLocationId, version: locVersion } = useAdminLocation();

  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState(null);
  const [banners, setBanners] = useState([]);

  // Storefront config form state
  const [deliveryFee, setDeliveryFee] = useState('0');
  const [heading1, setHeading1] = useState('Fresh Food,');
  const [color1, setColor1] = useState('#111827');
  const [heading2, setHeading2] = useState('Delivered Fast');
  const [color2, setColor2] = useState('#16a34a');
  const [productLayout, setProductLayout] = useState('layout_1');
  const [isActive, setIsActive] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);

  // Logo upload
  const logoInputRef = useRef(null);
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Banner upload
  const bannerInputRef = useRef(null);
  const [bannerFile, setBannerFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState('');
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerOrder, setBannerOrder] = useState('0');
  const [uploadingBanner, setUploadingBanner] = useState(false);

  // Banner edit modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState(null);
  const [editForm, setEditForm] = useState({ title: '', display_order: '0', is_active: true });
  const [savingEdit, setSavingEdit] = useState(false);

  const [copiedUrl, setCopiedUrl] = useState(false);

  const activeLocObj = useMemo(
    () => locations.find((l) => Number(l.id) === Number(writeLocationId)) || null,
    [locations, writeLocationId]
  );

  const storefrontUrl = useMemo(() => {
    if (typeof window === 'undefined' || !businessId || !writeLocationId) return '';
    return `${window.location.origin}/?delivery&business_id=${encodeURIComponent(businessId)}&location_id=${encodeURIComponent(writeLocationId)}`;
  }, [businessId, writeLocationId]);

  const applyConfigState = (cfg) => {
    setConfig(cfg || null);
    if (!cfg) return;
    setDeliveryFee(cfg.delivery_fee !== undefined ? String(cfg.delivery_fee) : '0');
    setHeading1(cfg.heading_1 ?? 'Fresh Food,');
    setColor1((cfg.color_1 || '#111827').toUpperCase());
    setHeading2(cfg.heading_2 ?? 'Delivered Fast');
    setColor2((cfg.color_2 || '#16a34a').toUpperCase());
    setProductLayout(cfg.product_layout === 'layout_2' ? 'layout_2' : 'layout_1');
    setIsActive(cfg.is_active !== false);
  };

  const loadAll = async () => {
    if (!writeLocationId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (businessId) qs.set('business_id', businessId);
      qs.set('location_id', String(writeLocationId));
      const [cfgRes, banRes] = await Promise.all([
        AdminApi.get(`/api/delivery/admin/config?${qs.toString()}`, { locationId: writeLocationId }),
        AdminApi.get(`/api/delivery/admin/banners?${qs.toString()}`, { locationId: writeLocationId }),
      ]);
      applyConfigState(cfgRes.config);
      setBanners(Array.isArray(banRes.banners) ? banRes.banners : []);
    } catch (err) {
      toast(err.message || 'Failed to load delivery configurations.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessId, writeLocationId, locVersion]);

  const handleSaveConfig = async (e) => {
    e?.preventDefault();
    if (!writeLocationId) return toast('Please select a location first.', 'error');
    if (!isValidHex(color1)) return toast('Invalid hex color for Heading 1.', 'error');
    if (!isValidHex(color2)) return toast('Invalid hex color for Heading 2.', 'error');
    const feeNum = parseFloat(deliveryFee);
    if (Number.isNaN(feeNum) || feeNum < 0) {
      return toast('Delivery fee must be 0 or greater.', 'error');
    }

    setSavingConfig(true);
    try {
      const res = await AdminApi.post(
        '/api/delivery/admin/config',
        {
          business_id: businessId,
          location_id: writeLocationId,
          delivery_fee: feeNum,
          heading_1: heading1.trim() || 'Fresh Food,',
          color_1: color1.trim(),
          heading_2: heading2.trim() || 'Delivered Fast',
          color_2: color2.trim(),
          product_layout: productLayout,
          is_active: isActive,
        },
        { locationId: writeLocationId }
      );
      if (res.config) applyConfigState(res.config);
      toast(res.message || 'Delivery configuration saved.', 'success');
    } catch (err) {
      toast(err.message || 'Failed to save configuration.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleUploadLogo = async () => {
    if (!logoFile || !writeLocationId) return;
    const fd = new FormData();
    fd.append('image', logoFile);
    fd.append('location_id', String(writeLocationId));
    setUploadingLogo(true);
    try {
      const res = await AdminApi.uploadFormData('/api/delivery/admin/logo', fd, {
        locationId: writeLocationId,
      });
      if (res.config) applyConfigState(res.config);
      setLogoFile(null);
      setLogoPreview('');
      if (logoInputRef.current) logoInputRef.current.value = '';
      toast(res.message || 'Delivery logo updated.', 'success');
    } catch (err) {
      toast(err.message || 'Logo upload failed.', 'error');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    const ok = await confirm({
      title: 'Remove Delivery Logo',
      message: 'Remove the delivery website logo for this location?',
      confirmText: 'Remove Logo',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      const res = await AdminApi.del(
        `/api/delivery/admin/logo?location_id=${encodeURIComponent(writeLocationId)}`,
        { locationId: writeLocationId }
      );
      if (res.config) applyConfigState(res.config);
      toast('Delivery logo removed.', 'success');
    } catch (err) {
      toast(err.message || 'Failed to remove logo.', 'error');
    }
  };

  const handleUploadBanner = async (e) => {
    e.preventDefault();
    if (!bannerFile) return toast('Please choose a banner image first.', 'error');
    if (!writeLocationId) return toast('Please select a location.', 'error');
    const fd = new FormData();
    fd.append('image', bannerFile);
    fd.append('title', bannerTitle.trim());
    fd.append('display_order', String(parseInt(bannerOrder, 10) || 0));
    fd.append('is_active', 'true');
    fd.append('location_id', String(writeLocationId));

    setUploadingBanner(true);
    try {
      const res = await AdminApi.uploadFormData('/api/delivery/admin/banners', fd, {
        locationId: writeLocationId,
      });
      toast(res.message || 'Delivery banner uploaded.', 'success');
      setBannerFile(null);
      setBannerPreview('');
      setBannerTitle('');
      setBannerOrder('0');
      if (bannerInputRef.current) bannerInputRef.current.value = '';
      await loadAll();
    } catch (err) {
      toast(err.message || 'Banner upload failed.', 'error');
    } finally {
      setUploadingBanner(false);
    }
  };

  const openEditBanner = (b) => {
    setEditingBanner(b);
    setEditForm({
      title: b.title || '',
      display_order: String(b.display_order ?? 0),
      is_active: Boolean(b.is_active),
    });
    setEditModalOpen(true);
  };

  const handleSaveBannerEdit = async () => {
    if (!editingBanner) return;
    setSavingEdit(true);
    try {
      await AdminApi.put(
        `/api/delivery/admin/banners/${editingBanner.id}`,
        {
          location_id: writeLocationId,
          title: editForm.title.trim(),
          display_order: parseInt(editForm.display_order, 10) || 0,
          is_active: editForm.is_active,
        },
        { locationId: writeLocationId }
      );
      setEditModalOpen(false);
      setEditingBanner(null);
      toast('Banner updated.', 'success');
      await loadAll();
    } catch (err) {
      toast(err.message || 'Failed to update banner.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleBanner = async (b) => {
    try {
      await AdminApi.patch(
        `/api/delivery/admin/banners/${b.id}/toggle`,
        { is_active: !b.is_active, location_id: writeLocationId },
        { locationId: writeLocationId }
      );
      await loadAll();
    } catch (err) {
      toast(err.message || 'Failed to toggle banner.', 'error');
    }
  };

  const handleDeleteBanner = async (b) => {
    const ok = await confirm({
      title: 'Delete Delivery Banner',
      message: `Delete banner "${b.title || 'Banner'}" permanently?`,
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await AdminApi.del(
        `/api/delivery/admin/banners/${b.id}?location_id=${encodeURIComponent(writeLocationId)}`,
        { locationId: writeLocationId }
      );
      toast('Banner deleted.', 'success');
      await loadAll();
    } catch (err) {
      toast(err.message || 'Failed to delete banner.', 'error');
    }
  };

  const handleCopyUrl = async () => {
    if (!storefrontUrl) return;
    try {
      await navigator.clipboard.writeText(storefrontUrl);
      setCopiedUrl(true);
      toast('Delivery storefront URL copied!', 'success');
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      toast('Could not copy automatically. Please copy from the text box.', 'error');
    }
  };

  const currentLogoSrc = logoPreview || resolveImgSrc(config?.logo_full_url || config?.logo_url);

  return (
    <div className="so-page">
      <header className="so-head">
        <div className="so-head-left">
          <div className="so-head-icon">
            <FiSliders />
          </div>
          <div>
            <h1>Delivery Configurations</h1>
            <p>
              Configure logo, banners, delivery fee, and menu headlines for{' '}
              <strong>{activeLocObj?.name || (writeLocationId ? `Location #${writeLocationId}` : 'Selected Branch')}</strong>.
            </p>
          </div>
        </div>
        <button type="button" className="adm-btn adm-btn-secondary" onClick={loadAll} disabled={loading}>
          <FiRefreshCw /> Refresh
        </button>
      </header>

      {/* Food Delivery Customer URL Box */}
      <div className="so-hero-card">
        <div style={{ flex: '1 1 320px' }}>
          <span className="so-biz-tag">Customer Food Delivery Website</span>
          <div style={{ fontWeight: 700, fontSize: 15, color: '#0f172a', marginBottom: 4 }}>
            Direct Storefront URL (Logo &amp; Banners Only — No Background Image)
          </div>
          <div style={{ fontSize: 12.5, color: '#64748b', wordBreak: 'break-all' }}>
            {storefrontUrl || 'Select a branch to generate the Food Delivery URL.'}
          </div>
        </div>
        {storefrontUrl && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="adm-btn adm-btn-secondary" onClick={handleCopyUrl}>
              {copiedUrl ? <FiCheck color="#16a34a" /> : <FiCopy />}
              <span>{copiedUrl ? 'Copied' : 'Copy Link'}</span>
            </button>
            <a
              href={storefrontUrl}
              target="_blank"
              rel="noreferrer"
              className="adm-btn adm-btn-primary"
              style={{ textDecoration: 'none' }}
            >
              <FiExternalLink />
              <span>Open Delivery Site</span>
            </a>
          </div>
        )}
      </div>

      {/* Logo + General Settings Grid */}
      <div className="so-qr-grid" style={{ marginBottom: 22 }}>
        {/* Delivery Logo Upload */}
        <section className="so-card">
          <h2 style={{ fontSize: 17, fontWeight: 800, margin: '0 0 6px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
            <FiTruck color="#16a34a" /> Delivery Logo
          </h2>
          <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 16px 0' }}>
            Shown in the header and login screen on your Food Delivery website.
          </p>

          <div
            className="so-dropzone"
            onClick={() => logoInputRef.current?.click()}
            style={{ minHeight: 150, marginBottom: 14 }}
          >
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setLogoFile(file);
                setLogoPreview(URL.createObjectURL(file));
              }}
            />
            {currentLogoSrc ? (
              <img
                src={currentLogoSrc}
                alt="Delivery Logo"
                style={{ maxHeight: 110, maxWidth: '100%', objectFit: 'contain', margin: '0 auto' }}
              />
            ) : (
              <div style={{ color: '#64748b', fontSize: 13.5 }}>
                <FiUpload size={26} style={{ marginBottom: 6 }} />
                <div>Click to choose a Delivery Logo image</div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="adm-btn adm-btn-primary"
              disabled={!logoFile || uploadingLogo}
              onClick={handleUploadLogo}
            >
              <FiUpload /> {uploadingLogo ? 'Uploading…' : 'Upload Logo'}
            </button>
            {config?.logo_url && (
              <button type="button" className="adm-btn adm-btn-secondary" onClick={handleRemoveLogo}>
                <FiTrash2 /> Remove Current Logo
              </button>
            )}
          </div>
        </section>

        {/* Delivery Fee, Headlines & Layout */}
        <section className="so-card">
          <form onSubmit={handleSaveConfig}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>Delivery Settings &amp; Display</h2>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: isActive ? '#15803d' : '#64748b' }}>
                  {isActive ? 'Enabled' : 'Disabled'}
                </span>
                <span className="adm-switch">
                  <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                  <span className="adm-switch-slider" />
                </span>
              </label>
            </div>

            <div className="am-form-group">
              <label className="am-label">Default Delivery Fee (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="am-input"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
              />
            </div>

            <div className="am-form-grid" style={{ marginBottom: 14 }}>
              <div className="am-form-group">
                <label className="am-label">Headline Line 1</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    className="am-input"
                    value={heading1}
                    onChange={(e) => setHeading1(e.target.value)}
                  />
                  <input
                    type="color"
                    value={isValidHex(color1) ? color1 : '#111827'}
                    onChange={(e) => setColor1(e.target.value.toUpperCase())}
                    style={{ width: 44, height: 41, borderRadius: 8, border: '1px solid #cbd5e1', cursor: 'pointer' }}
                  />
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                  {SWATCHES_1.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor1(c.toUpperCase())}
                      style={{ width: 18, height: 18, borderRadius: '50%', background: c, border: color1.toUpperCase() === c.toUpperCase() ? '2px solid #0f172a' : 'none', cursor: 'pointer' }}
                    />
                  ))}
                </div>
              </div>

              <div className="am-form-group">
                <label className="am-label">Headline Line 2</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    className="am-input"
                    value={heading2}
                    onChange={(e) => setHeading2(e.target.value)}
                  />
                  <input
                    type="color"
                    value={isValidHex(color2) ? color2 : '#16a34a'}
                    onChange={(e) => setColor2(e.target.value.toUpperCase())}
                    style={{ width: 44, height: 41, borderRadius: 8, border: '1px solid #cbd5e1', cursor: 'pointer' }}
                  />
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                  {SWATCHES_2.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor2(c.toUpperCase())}
                      style={{ width: 18, height: 18, borderRadius: '50%', background: c, border: color2.toUpperCase() === c.toUpperCase() ? '2px solid #0f172a' : 'none', cursor: 'pointer' }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="am-form-group">
              <label className="am-label">Menu Product Layout</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div
                  className={`so-option-card ${productLayout === 'layout_1' ? 'active' : ''}`}
                  onClick={() => setProductLayout('layout_1')}
                  style={{ cursor: 'pointer' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                    <FiGrid /> Grid Layout
                  </div>
                </div>
                <div
                  className={`so-option-card ${productLayout === 'layout_2' ? 'active' : ''}`}
                  onClick={() => setProductLayout('layout_2')}
                  style={{ cursor: 'pointer' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                    <FiList /> List Layout
                  </div>
                </div>
              </div>
            </div>

            <button type="submit" className="adm-btn adm-btn-primary" disabled={savingConfig}>
              <FiSave /> {savingConfig ? 'Saving…' : 'Save Delivery Configuration'}
            </button>
          </form>
        </section>
      </div>

      {/* Delivery Banners Upload & Gallery */}
      <section className="so-card" style={{ marginBottom: 22 }}>
        <h2 style={{ fontSize: 17, fontWeight: 800, margin: '0 0 6px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
          <FiImage color="#16a34a" /> Delivery Banners
        </h2>
        <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 18px 0' }}>
          Upload promotional banners shown in the Food Delivery menu carousel for this branch.
        </p>

        <form onSubmit={handleUploadBanner} className="so-upload-grid" style={{ marginBottom: 24 }}>
          <div
            className="so-dropzone"
            onClick={() => bannerInputRef.current?.click()}
          >
            <input
              ref={bannerInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setBannerFile(f);
                setBannerPreview(URL.createObjectURL(f));
              }}
            />
            {bannerPreview ? (
              <img src={bannerPreview} alt="Preview" style={{ maxHeight: 150, objectFit: 'contain', margin: '0 auto' }} />
            ) : (
              <div style={{ color: '#64748b', fontSize: 13.5 }}>
                <FiUpload size={28} style={{ marginBottom: 8 }} />
                <div>Click to choose a Delivery Banner image</div>
              </div>
            )}
          </div>

          <div>
            <div className="am-form-group">
              <label className="am-label">Banner Title (Optional)</label>
              <input
                type="text"
                className="am-input"
                placeholder="e.g. Free Delivery Weekend Offer"
                value={bannerTitle}
                onChange={(e) => setBannerTitle(e.target.value)}
              />
            </div>
            <div className="am-form-group">
              <label className="am-label">Display Order</label>
              <input
                type="number"
                className="am-input"
                value={bannerOrder}
                onChange={(e) => setBannerOrder(e.target.value)}
              />
            </div>
            <button type="submit" className="adm-btn adm-btn-primary" disabled={!bannerFile || uploadingBanner}>
              <FiUpload /> {uploadingBanner ? 'Uploading Banner…' : 'Upload Delivery Banner'}
            </button>
          </div>
        </form>

        <h3 style={{ fontSize: 15, fontWeight: 800, margin: '0 0 14px 0' }}>
          Uploaded Delivery Banners ({banners.length})
        </h3>
        {banners.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', color: '#64748b', border: '1px dashed #cbd5e1', borderRadius: 12 }}>
            No delivery banners uploaded yet for this location.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 16 }}>
            {banners.map((b) => (
              <div
                key={b.id}
                style={{
                  border: '1.5px solid #e2e8f0',
                  borderRadius: 14,
                  overflow: 'hidden',
                  background: '#ffffff',
                }}
              >
                <div style={{ height: 135, background: '#f8fafc', position: 'relative' }}>
                  <img
                    src={resolveImgSrc(b.full_url || b.image_url)}
                    alt={b.title || 'Delivery Banner'}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                  <span
                    style={{
                      position: 'absolute',
                      top: 8,
                      left: 8,
                      background: 'rgba(15,23,42,0.72)',
                      color: '#fff',
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: 999,
                    }}
                  >
                    Order #{b.display_order || 0}
                  </span>
                </div>
                <div style={{ padding: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: '#0f172a', marginBottom: 10 }}>
                    {b.title || 'Untitled Banner'}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <span className="adm-switch">
                        <input
                          type="checkbox"
                          checked={Boolean(b.is_active)}
                          onChange={() => handleToggleBanner(b)}
                        />
                        <span className="adm-switch-slider" />
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 700, color: b.is_active ? '#15803d' : '#64748b' }}>
                        {b.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="adm-act-btn edit" onClick={() => openEditBanner(b)}>
                        <FiEdit2 />
                      </button>
                      <button type="button" className="adm-act-btn delete" onClick={() => handleDeleteBanner(b)}>
                        <FiTrash2 />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <AdminModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="Edit Delivery Banner"
        subtitle="Update banner title, order, or visibility."
        icon={<FiImage />}
        iconColor="green"
        size="sm"
        footer={
          <>
            <button type="button" className="adm-btn adm-btn-secondary" onClick={() => setEditModalOpen(false)}>
              <FiX /> Cancel
            </button>
            <button type="button" className="adm-btn adm-btn-primary" onClick={handleSaveBannerEdit} disabled={savingEdit}>
              <FiSave /> {savingEdit ? 'Saving…' : 'Save Changes'}
            </button>
          </>
        }
      >
        <div className="am-form-group">
          <label className="am-label">Banner Title</label>
          <input
            type="text"
            className="am-input"
            value={editForm.title}
            onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
          />
        </div>
        <div className="am-form-group">
          <label className="am-label">Display Order</label>
          <input
            type="number"
            className="am-input"
            value={editForm.display_order}
            onChange={(e) => setEditForm((f) => ({ ...f, display_order: e.target.value }))}
          />
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
          <span className="adm-switch">
            <input
              type="checkbox"
              checked={editForm.is_active}
              onChange={(e) => setEditForm((f) => ({ ...f, is_active: e.target.checked }))}
            />
            <span className="adm-switch-slider" />
          </span>
          <span style={{ fontSize: 13.5, fontWeight: 700 }}>Banner Enabled</span>
        </label>
      </AdminModal>
    </div>
  );
}

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FiArrowLeft,
  FiCheckCircle,
  FiLogOut,
  FiMapPin,
  FiNavigation,
  FiPhone,
  FiRefreshCw,
  FiTruck,
} from 'react-icons/fi';
import { API_BASE } from '../api/api';
import './DeliveryPartner.css';

function parsePartnerContextFromUrl() {
  if (typeof window === 'undefined') return { businessId: '', locationId: '' };
  const parts = window.location.pathname.split('/').filter(Boolean);
  // Supports /delivery-partner/:businessId/:locationId OR ?business_id=&location_id=
  const idx = parts.findIndex((p) => p.toLowerCase() === 'delivery-partner');
  const params = new URLSearchParams(window.location.search);
  const businessId =
    (idx !== -1 && parts[idx + 1] ? decodeURIComponent(parts[idx + 1]) : '') ||
    params.get('business_id') ||
    params.get('businessId') ||
    '';
  const locationId =
    (idx !== -1 && parts[idx + 2] ? decodeURIComponent(parts[idx + 2]) : '') ||
    params.get('location_id') ||
    params.get('locationId') ||
    '';
  return {
    businessId: businessId.trim(),
    locationId: locationId.trim(),
  };
}

function hasValidLatLng(order) {
  const lat = order?.delivery_latitude;
  const lng = order?.delivery_longitude;
  if (lat === null || lat === undefined || lat === '') return false;
  if (lng === null || lng === undefined || lng === '') return false;
  const nLat = Number(lat);
  const nLng = Number(lng);
  return (
    Number.isFinite(nLat) &&
    Number.isFinite(nLng) &&
    nLat >= -90 &&
    nLat <= 90 &&
    nLng >= -180 &&
    nLng <= 180
  );
}

/**
 * Google Maps URLs (unlimited, no API key or SDK required).
 * Omitting `origin` automatically uses the driver's live device GPS.
 */
function buildGoogleMapsNavUrl(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${Number(lat)},${Number(lng)}`)}&travelmode=driving`;
}

const NEXT_STATUS_MAP = {
  Pending: { next: 'Accepted', label: 'Accept Order' },
  Accepted: { next: 'Started', label: 'Start Preparing' },
  Started: { next: 'OutForDelivery', label: 'Out for Delivery' },
  OutForDelivery: { next: 'Completed', label: 'Mark Delivered' },
};

function badgeClass(status) {
  if (status === 'Completed') return 'dp-badge dp-badge-done';
  if (status === 'OutForDelivery' || status === 'Started' || status === 'Accepted') {
    return 'dp-badge dp-badge-active';
  }
  return 'dp-badge dp-badge-pending';
}

export default function DeliveryPartnerApp() {
  const { businessId, locationId } = useMemo(parsePartnerContextFromUrl, []);
  const tokenKey = `iqpos_partner_token_${businessId}_${locationId}`;
  const partnerKey = `iqpos_partner_info_${businessId}_${locationId}`;

  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem(tokenKey) || '';
    } catch {
      return '';
    }
  });
  const [partner, setPartner] = useState(() => {
    try {
      const raw = localStorage.getItem(partnerKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [orders, setOrders] = useState([]);
  const [locationMapEnabled, setLocationMapEnabled] = useState(false);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);

  const apiBase = API_BASE.endsWith('/') ? API_BASE.slice(0, -1) : API_BASE;

  const logout = useCallback(() => {
    setToken('');
    setPartner(null);
    setOrders([]);
    setLocationMapEnabled(false);
    setSelectedOrder(null);
    try {
      localStorage.removeItem(tokenKey);
      localStorage.removeItem(partnerKey);
    } catch {
      // ignore
    }
  }, [tokenKey, partnerKey]);

  const fetchOrders = useCallback(
    async (includeDone = showCompleted) => {
      if (!token || !businessId || !locationId) return;
      setLoadingOrders(true);
      setOrdersError('');
      try {
        const res = await fetch(
          `${apiBase}/api/delivery/partner/orders?business_id=${encodeURIComponent(businessId)}&location_id=${encodeURIComponent(locationId)}&include_completed=${includeDone ? 'true' : 'false'}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              'x-business-id': businessId,
              'x-location-id': locationId,
              'ngrok-skip-browser-warning': 'true',
            },
          }
        );
        const data = await res.json();
        if (res.status === 401) {
          logout();
          setLoginError('Your session expired. Please sign in again.');
          return;
        }
        if (!res.ok || !data?.success) {
          setOrdersError(data?.message || 'Unable to load assigned orders.');
          return;
        }
        const list = Array.isArray(data.orders) ? data.orders : [];
        setLocationMapEnabled(Boolean(data.module_location_map));
        setOrders(list);
        setSelectedOrder((prev) =>
          prev ? list.find((o) => o.id === prev.id) || prev : null
        );
      } catch {
        setOrdersError('Network error while loading orders.');
      } finally {
        setLoadingOrders(false);
      }
    },
    [apiBase, businessId, locationId, token, showCompleted, logout]
  );

  useEffect(() => {
    if (token) {
      fetchOrders(showCompleted);
    }
  }, [token, showCompleted, fetchOrders]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    try {
      const res = await fetch(`${apiBase}/api/delivery/partner/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-business-id': businessId,
          'x-location-id': locationId,
          'ngrok-skip-browser-warning': 'true',
        },
        body: JSON.stringify({
          business_id: businessId,
          location_id: Number(locationId),
          phone: phone.trim(),
          password: password.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.token) {
        setLoginError(data?.message || 'Invalid credentials.');
        return;
      }
      setToken(data.token);
      setPartner(data.partner || null);
      setLocationMapEnabled(Boolean(data.module_location_map));
      try {
        localStorage.setItem(tokenKey, data.token);
        localStorage.setItem(partnerKey, JSON.stringify(data.partner || null));
      } catch {
        // ignore
      }
      setPassword('');
    } catch {
      setLoginError('Unable to reach server. Please check your connection.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleAdvanceStatus = async (order, nextStatus) => {
    setStatusBusy(true);
    setOrdersError('');
    try {
      const res = await fetch(
        `${apiBase}/api/delivery/partner/orders/${order.id}/status?business_id=${encodeURIComponent(businessId)}&location_id=${encodeURIComponent(locationId)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'x-business-id': businessId,
            'x-location-id': locationId,
            'ngrok-skip-browser-warning': 'true',
          },
          body: JSON.stringify({ delivery_status: nextStatus }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setOrdersError(data?.message || 'Failed to update status.');
        return;
      }
      if (data.order) {
        setSelectedOrder(nextStatus === 'Completed' && !showCompleted ? null : data.order);
      }
      await fetchOrders(showCompleted);
    } catch {
      setOrdersError('Network error while updating status.');
    } finally {
      setStatusBusy(false);
    }
  };

  if (!businessId || !locationId || !/^\d+$/.test(locationId)) {
    return (
      <div className="dp-login-wrap">
        <div className="dp-login-card" style={{ padding: 28, textAlign: 'center' }}>
          <div className="dp-brand-icon" style={{ margin: '0 auto 14px' }}>
            <FiTruck size={20} />
          </div>
          <h2 style={{ margin: '0 0 8px', fontSize: 19 }}>Invalid Partner Link</h2>
          <p style={{ margin: 0, fontSize: 13.5, color: '#64748b', lineHeight: 1.5 }}>
            Open the Delivery Partner App using your business and location URL:
            <br />
            <code>/delivery-partner/&lt;business_id&gt;/&lt;location_id&gt;</code>
          </p>
        </div>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="dp-login-wrap">
        <div className="dp-login-card">
          <div className="dp-login-head">
            <div className="dp-brand-icon">
              <FiTruck size={20} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Delivery Partner Login</h1>
              <div style={{ fontSize: 12, color: '#475569' }}>
                Business #{businessId} • Location #{locationId}
              </div>
            </div>
          </div>
          <form onSubmit={handleLogin} style={{ padding: 22 }}>
            {loginError && (
              <div
                style={{
                  background: '#fef2f2',
                  color: '#b91c1c',
                  border: '1px solid #fecaca',
                  borderRadius: 10,
                  padding: '10px 12px',
                  fontSize: 13,
                  marginBottom: 14,
                  fontWeight: 600,
                }}
              >
                {loginError}
              </div>
            )}
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
                Phone Number
              </label>
              <input
                type="tel"
                className="dp-input"
                placeholder="Enter registered phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>
            <div style={{ marginBottom: 18 }}>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
                Password
              </label>
              <input
                type="password"
                className="dp-input"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <button
              type="submit"
              className="dp-btn dp-btn-primary"
              style={{ width: '100%', height: 46 }}
              disabled={loginBusy}
            >
              {loginBusy ? 'Signing In…' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="dp-shell">
      <header className="dp-topbar">
        <div className="dp-brand">
          <div className="dp-brand-icon">
            <FiTruck size={18} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 15 }}>
              {partner?.name || 'Delivery Partner'}
            </div>
            <div style={{ fontSize: 11.5, color: '#64748b' }}>
              {partner?.location_name || `Location #${locationId}`} • Biz #{businessId}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="dp-btn dp-btn-outline"
            style={{ height: 36, padding: '0 12px' }}
            onClick={() => fetchOrders(showCompleted)}
            disabled={loadingOrders}
          >
            <FiRefreshCw size={15} />
          </button>
          <button
            type="button"
            className="dp-btn dp-btn-outline"
            style={{ height: 36, padding: '0 12px' }}
            onClick={logout}
          >
            <FiLogOut size={15} /> Logout
          </button>
        </div>
      </header>

      <main className="dp-container">
        {ordersError && (
          <div
            className="dp-card"
            style={{ background: '#fef2f2', borderColor: '#fecaca', color: '#b91c1c', fontSize: 13, fontWeight: 600 }}
          >
            {ordersError}
          </div>
        )}

        {selectedOrder ? (
          <div>
            <button
              type="button"
              className="dp-btn dp-btn-outline"
              style={{ marginBottom: 12, height: 36 }}
              onClick={() => setSelectedOrder(null)}
            >
              <FiArrowLeft size={15} /> Back to Assigned Orders
            </button>

            <div className="dp-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
                <div>
                  <div style={{ fontSize: 18, fontWeight: 800 }}>{selectedOrder.order_number}</div>
                  <div style={{ fontSize: 12.5, color: '#64748b' }}>
                    {selectedOrder.payment_method} • {selectedOrder.payment_status}
                  </div>
                </div>
                <span className={badgeClass(selectedOrder.delivery_status)}>
                  {selectedOrder.delivery_status}
                </span>
              </div>

              <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 12, marginBottom: 12 }}>
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>
                  {selectedOrder.customer_name || 'Customer'}
                </div>
                {selectedOrder.customer_phone && (
                  <a
                    href={`tel:${selectedOrder.customer_phone}`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#15803d', fontWeight: 700, fontSize: 13.5, textDecoration: 'none', marginBottom: 8 }}
                  >
                    <FiPhone size={14} /> {selectedOrder.customer_phone}
                  </a>
                )}
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', color: '#334155', fontSize: 13.5, lineHeight: 1.45 }}>
                  <FiMapPin size={15} style={{ marginTop: 3, flexShrink: 0, color: '#64748b' }} />
                  <span>{selectedOrder.delivery_address}</span>
                </div>
              </div>

              {/* View Location shown ONLY when module_location_map is enabled AND customer coordinates are available */}
              {locationMapEnabled && hasValidLatLng(selectedOrder) && (
                <a
                  href={buildGoogleMapsNavUrl(
                    selectedOrder.delivery_latitude,
                    selectedOrder.delivery_longitude
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dp-btn dp-btn-nav"
                  style={{ width: '100%', height: 46, marginBottom: 12 }}
                >
                  <FiNavigation size={17} /> View Location (Navigate in Google Maps)
                </a>
              )}

              <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 12, marginBottom: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 8 }}>
                  Order Items
                </div>
                {(Array.isArray(selectedOrder.order_items) ? selectedOrder.order_items : []).map((it, i) => (
                  <div
                    key={i}
                    style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: 13.5, borderBottom: '1px dashed #f1f5f9' }}
                  >
                    <span>
                      <strong>{it.quantity}x</strong> {it.product_name}
                    </span>
                    <span style={{ fontWeight: 700 }}>{Number(it.total || 0).toFixed(2)}</span>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontSize: 15.5, fontWeight: 800 }}>
                  <span>Total</span>
                  <span>{Number(selectedOrder.grand_total || 0).toFixed(2)}</span>
                </div>
              </div>

              {NEXT_STATUS_MAP[selectedOrder.delivery_status] && (
                <button
                  type="button"
                  disabled={statusBusy}
                  className="dp-btn dp-btn-primary"
                  style={{ width: '100%', height: 46 }}
                  onClick={() =>
                    handleAdvanceStatus(
                      selectedOrder,
                      NEXT_STATUS_MAP[selectedOrder.delivery_status].next
                    )
                  }
                >
                  <FiCheckCircle size={17} />
                  {statusBusy
                    ? 'Updating…'
                    : NEXT_STATUS_MAP[selectedOrder.delivery_status].label}
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
                Assigned Orders ({orders.length})
              </h2>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600, color: '#475569', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={showCompleted}
                  onChange={(e) => setShowCompleted(e.target.checked)}
                />
                Show Completed
              </label>
            </div>

            {loadingOrders && orders.length === 0 ? (
              <div className="dp-card" style={{ textAlign: 'center', color: '#64748b', padding: 32 }}>
                Loading your assigned deliveries…
              </div>
            ) : orders.length === 0 ? (
              <div className="dp-card" style={{ textAlign: 'center', color: '#64748b', padding: 36 }}>
                <FiTruck size={32} style={{ opacity: 0.4, marginBottom: 8 }} />
                <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>
                  No assigned orders right now
                </div>
                <div style={{ fontSize: 13 }}>
                  Orders assigned to you by the restaurant will appear here.
                </div>
              </div>
            ) : (
              orders.map((ord) => (
                <div
                  key={ord.id}
                  className="dp-card"
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedOrder(ord)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <span style={{ fontWeight: 800, fontSize: 15 }}>{ord.order_number}</span>
                    <span className={badgeClass(ord.delivery_status)}>
                      {ord.delivery_status}
                    </span>
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 4 }}>
                    {ord.customer_name || 'Customer'}
                  </div>
                  <div style={{ fontSize: 13, color: '#475569', marginBottom: 8 }}>
                    {ord.delivery_address}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 800, fontSize: 14.5, color: '#15803d' }}>
                      {Number(ord.grand_total || 0).toFixed(2)} ({ord.payment_status})
                    </span>
                    {locationMapEnabled && hasValidLatLng(ord) && (
                      <span className="dp-badge dp-badge-active">
                        <FiNavigation size={11} /> GPS Ready
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </>
        )}
      </main>
    </div>
  );
}

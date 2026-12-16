import React, { useCallback, useEffect, useState } from 'react';
import {
  HiArrowLeft,
  HiArrowPath,
  HiArrowRightOnRectangle,
  HiOutlineClock,
  HiOutlineExclamationTriangle,
  HiOutlineMapPin,
  HiOutlinePhone,
  HiOutlineShoppingBag,
  HiOutlineTruck,
  HiOutlineUser,
} from 'react-icons/hi2';
import {
  fetchDeliveryPartnerContext,
  fetchDeliveryPartnerMe,
  fetchDeliveryPartnerOrderById,
  fetchDeliveryPartnerOrders,
  loginDeliveryPartner,
} from '../api/api';
import EmbeddedGoogleMap from '../components/EmbeddedGoogleMap';
import { formatLatLng, isValidLatLng } from '../utils/geo';
import { parseDeliveryPartnerRoute } from '../utils/deliveryPartnerRoute';

function getPartnerStorageKey(businessId, locationId) {
  return `iqpos_delivery_partner_session_${String(businessId || '').trim()}_${String(locationId || '').trim()}`;
}

function formatDateTime(raw) {
  if (!raw) return '—';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return String(raw);
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusStyle(status) {
  switch (status) {
    case 'Pending':
      return { bg: '#fef3c7', color: '#92400e', border: '#fde68a', label: 'Pending' };
    case 'Accepted':
      return { bg: '#dbeafe', color: '#1e40af', border: '#bfdbfe', label: 'Accepted' };
    case 'Started':
      return { bg: '#ede9fe', color: '#5b21b6', border: '#ddd6fe', label: 'Started' };
    case 'OutForDelivery':
      return { bg: '#ffedd5', color: '#9a3412', border: '#fed7aa', label: 'Out for Delivery' };
    case 'Completed':
      return { bg: '#dcfce7', color: '#166534', border: '#bbf7d0', label: 'Completed' };
    case 'Cancelled':
      return { bg: '#fee2e2', color: '#991b1b', border: '#fecaca', label: 'Cancelled' };
    default:
      return { bg: '#f1f5f9', color: '#334155', border: '#e2e8f0', label: status || 'Pending' };
  }
}

export default function DeliveryPartnerApp() {
  const routeParams =
    typeof window !== 'undefined' ? parseDeliveryPartnerRoute(window.location.pathname) : null;
  const businessId = routeParams?.businessId || '';
  const locationId = routeParams?.locationId || '';

  const [contextLoading, setContextLoading] = useState(true);
  const [contextError, setContextError] = useState('');
  const [branchInfo, setBranchInfo] = useState(null);

  const [token, setToken] = useState('');
  const [partner, setPartner] = useState(null);

  // Login form state (existing delivery_partners credentials: Name + Phone Number)
  const [loginName, setLoginName] = useState('');
  const [loginPhone, setLoginPhone] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Orders & selected order state
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showMap, setShowMap] = useState(false);

  const clearPartnerSession = useCallback(() => {
    setToken('');
    setPartner(null);
    setOrders([]);
    setSelectedOrder(null);
    setShowMap(false);
    try {
      if (typeof localStorage !== 'undefined' && businessId && locationId) {
        localStorage.removeItem(getPartnerStorageKey(businessId, locationId));
      }
    } catch { }
  }, [businessId, locationId]);

  const loadAssignedOrders = useCallback(
    async (activeToken, { silent = false } = {}) => {
      if (!activeToken || !businessId || !locationId) return;
      if (!silent) setOrdersLoading(true);
      try {
        const res = await fetchDeliveryPartnerOrders(businessId, locationId, activeToken);
        if (res && res.success) {
          setOrders(Array.isArray(res.orders) ? res.orders : []);
          setOrdersError('');
        } else {
          if (res?.status === 401 || res?.status === 403) {
            clearPartnerSession();
            setLoginError(res?.message || 'Your session is no longer valid for this location.');
            return;
          }
          setOrdersError(res?.message || 'Failed to load assigned delivery orders.');
        }
      } catch {
        if (!silent) setOrdersError('Network error while loading assigned delivery orders.');
      } finally {
        if (!silent) setOrdersLoading(false);
      }
    },
    [businessId, locationId, clearPartnerSession]
  );

  // 1. Validate {business_id}/{location_id} from URL and verify stored JWT against backend
  useEffect(() => {
    let active = true;

    async function bootstrap() {
      if (!businessId || !locationId || !/^\d+$/.test(locationId) || Number(locationId) <= 0) {
        if (active) {
          setContextError('Invalid delivery partner URL. Expected /delivery/partner/{business_id}/{location_id}.');
          setContextLoading(false);
        }
        return;
      }

      setContextLoading(true);
      setContextError('');

      try {
        const ctxRes = await fetchDeliveryPartnerContext(businessId, locationId);
        if (!active) return;

        if (!ctxRes || !ctxRes.success) {
          setContextError(ctxRes?.message || 'Unable to validate this business or location.');
          clearPartnerSession();
          setContextLoading(false);
          return;
        }

        setBranchInfo({
          business_id: ctxRes.business_id,
          location_id: ctxRes.location_id,
          business_name: ctxRes.business_name || 'Restaurant',
          location_name: ctxRes.location_name || `Location #${ctxRes.location_id}`,
        });

        // Re-validate any existing session token with backend (never trust localStorage or URL params alone)
        let savedToken = '';
        try {
          if (typeof localStorage !== 'undefined') {
            const raw = localStorage.getItem(getPartnerStorageKey(businessId, locationId));
            if (raw) {
              const parsed = JSON.parse(raw);
              savedToken = parsed?.token || '';
            }
          }
        } catch { }

        if (savedToken) {
          const meRes = await fetchDeliveryPartnerMe(businessId, locationId, savedToken);
          if (!active) return;
          if (meRes && meRes.success && meRes.partner) {
            setToken(savedToken);
            setPartner({
              id: meRes.partner.id,
              name: meRes.partner.name,
              phone: meRes.partner.phone,
            });
            await loadAssignedOrders(savedToken);
          } else {
            clearPartnerSession();
          }
        }
      } catch {
        if (active) {
          setContextError('Unable to reach server to validate this delivery partner link.');
        }
      } finally {
        if (active) setContextLoading(false);
      }
    }

    bootstrap();
    return () => {
      active = false;
    };
  }, [businessId, locationId, clearPartnerSession, loadAssignedOrders]);

  // Pure HTTP polling while authenticated (no Socket.IO)
  useEffect(() => {
    if (!token || !partner) return undefined;
    const timer = setInterval(() => {
      loadAssignedOrders(token, { silent: true });
    }, 15000);
    return () => clearInterval(timer);
  }, [token, partner, loadAssignedOrders]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoginError('');

    const cleanName = loginName.trim();
    const cleanPhone = loginPhone.trim();
    if (!cleanName) {
      setLoginError('Please enter your delivery partner name.');
      return;
    }
    if (!cleanPhone) {
      setLoginError('Please enter your phone number.');
      return;
    }

    setLoginLoading(true);
    try {
      const res = await loginDeliveryPartner({
        businessId,
        locationId,
        name: cleanName,
        phone: cleanPhone,
      });

      if (res && res.success && res.token && res.partner) {
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(
              getPartnerStorageKey(businessId, locationId),
              JSON.stringify({ token: res.token })
            );
          }
        } catch { }
        setToken(res.token);
        setPartner({
          id: res.partner.id,
          name: res.partner.name,
          phone: res.partner.phone,
        });
        setLoginName('');
        setLoginPhone('');
        await loadAssignedOrders(res.token);
      } else {
        setLoginError(res?.message || 'Unable to log in with the provided credentials.');
      }
    } catch {
      setLoginError('Network error while logging in. Please try again.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleOpenOrder = async (ord) => {
    setSelectedOrder(ord);
    setShowMap(false);
    setDetailLoading(true);
    try {
      const res = await fetchDeliveryPartnerOrderById(ord.id, businessId, locationId, token);
      if (res && res.success && res.order) {
        setSelectedOrder(res.order);
      } else if (res?.status === 401 || res?.status === 403) {
        clearPartnerSession();
        setLoginError(res?.message || 'Session expired. Please log in again.');
      }
    } catch {
      // keep initial summary if detail refresh fails temporarily
    } finally {
      setDetailLoading(false);
    }
  };

  if (contextLoading) {
    return (
      <div style={styles.pageBg}>
        <div style={styles.centerCard}>
          <div style={styles.spinner} />
          <div style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a', marginTop: '14px' }}>
            Validating Delivery Partner Portal...
          </div>
        </div>
      </div>
    );
  }

  if (contextError) {
    return (
      <div style={styles.pageBg}>
        <div style={styles.centerCard}>
          <div style={styles.errIconWrap}>
            <HiOutlineExclamationTriangle size={34} color="#dc2626" />
          </div>
          <h2 style={{ margin: '0 0 8px 0', fontSize: '20px', fontWeight: 800, color: '#0f172a' }}>
            Invalid Delivery Partner Link
          </h2>
          <p style={{ margin: 0, fontSize: '14px', color: '#64748b', lineHeight: 1.5 }}>{contextError}</p>
        </div>
      </div>
    );
  }

  // ── Login View ────────────────────────────────────────────────────────────────
  if (!token || !partner) {
    return (
      <div style={styles.pageBg}>
        <div style={styles.loginCard}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '18px' }}>
            <div style={styles.brandIcon}>
              <HiOutlineTruck size={26} color="#059669" />
            </div>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#059669', textTransform: 'uppercase' }}>
                Delivery Partner Portal
              </div>
              <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0f172a' }}>
                {branchInfo?.business_name || 'Restaurant'}
              </h1>
              <div style={{ fontSize: '13px', color: '#64748b', fontWeight: 600 }}>
                Branch: {branchInfo?.location_name}
              </div>
            </div>
          </div>

          {loginError && (
            <div style={styles.errorBanner}>
              <HiOutlineExclamationTriangle size={18} style={{ flexShrink: 0 }} />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLoginSubmit}>
            <div style={{ marginBottom: '14px' }}>
              <label htmlFor="partner-login-name" style={styles.label}>
                Delivery Partner Name
              </label>
              <input
                id="partner-login-name"
                type="text"
                value={loginName}
                onChange={(e) => setLoginName(e.target.value)}
                placeholder="Enter your registered name"
                style={styles.input}
                autoComplete="name"
                required
              />
            </div>

            <div style={{ marginBottom: '20px' }}>
              <label htmlFor="partner-login-phone" style={styles.label}>
                Phone Number
              </label>
              <input
                id="partner-login-phone"
                type="tel"
                value={loginPhone}
                onChange={(e) => setLoginPhone(e.target.value)}
                placeholder="Enter your registered phone number"
                style={styles.input}
                autoComplete="tel"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              style={{
                ...styles.primaryBtn,
                width: '100%',
                opacity: loginLoading ? 0.7 : 1,
                cursor: loginLoading ? 'not-allowed' : 'pointer',
              }}
            >
              {loginLoading ? 'Signing In...' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ── Authenticated Header (Strictly Name & Phone Number Only) ──────────────────
  const headerBar = (
    <header style={styles.topBar}>
      <div style={styles.topBarInner}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
          <div style={styles.brandIcon}>
            <HiOutlineTruck size={22} color="#059669" />
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '15.5px',
                fontWeight: 800,
                color: '#0f172a',
              }}
            >
              <HiOutlineUser size={15} color="#059669" style={{ flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {partner.name}
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '13px',
                fontWeight: 600,
                color: '#475569',
                marginTop: '2px',
              }}
            >
              <HiOutlinePhone size={14} color="#64748b" style={{ flexShrink: 0 }} />
              <span>{partner.phone}</span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={() => loadAssignedOrders(token)}
            disabled={ordersLoading}
            style={styles.secondaryBtn}
            title="Refresh Assigned Orders"
          >
            <HiArrowPath size={16} />
            <span>Refresh</span>
          </button>
          <button type="button" onClick={clearPartnerSession} style={styles.logoutBtn}>
            <HiArrowRightOnRectangle size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );

  // ── Order Details View ────────────────────────────────────────────────────────
  if (selectedOrder) {
    const badge = statusStyle(selectedOrder.delivery_status);
    const hasValidCustomerLocation =
      Boolean(selectedOrder.has_customer_location) &&
      isValidLatLng(selectedOrder.customer_latitude, selectedOrder.customer_longitude);
    const items = Array.isArray(selectedOrder.order_items) ? selectedOrder.order_items : [];

    return (
      <div style={styles.appShell}>
        {headerBar}
        <main style={styles.mainContainer}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '16px' }}>
            <button
              type="button"
              onClick={() => {
                setSelectedOrder(null);
                setShowMap(false);
              }}
              style={styles.secondaryBtn}
            >
              <HiArrowLeft size={16} />
              <span>Back to Assigned Orders</span>
            </button>

            {hasValidCustomerLocation && (
              <button
                type="button"
                id="partner-view-location-btn"
                onClick={() => setShowMap((v) => !v)}
                style={{
                  ...styles.primaryBtn,
                  background: showMap ? '#0f172a' : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                }}
              >
                <HiOutlineMapPin size={18} />
                <span>{showMap ? 'Hide Location' : 'View Location'}</span>
              </button>
            )}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: showMap && hasValidCustomerLocation ? 'repeat(auto-fit, minmax(320px, 1fr))' : '1fr',
              gap: '18px',
              alignItems: 'start',
            }}
          >
            <section style={styles.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', paddingBottom: '14px', borderBottom: '1px solid #e2e8f0', marginBottom: '14px' }}>
                <div>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>
                    Order #{selectedOrder.order_number || selectedOrder.id}
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#64748b', fontWeight: 600, marginTop: '3px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <HiOutlineClock size={14} />
                    <span>{formatDateTime(selectedOrder.created_at)}</span>
                  </div>
                </div>
                <span
                  style={{
                    padding: '5px 12px',
                    borderRadius: '999px',
                    fontSize: '12.5px',
                    fontWeight: 800,
                    background: badge.bg,
                    color: badge.color,
                    border: `1px solid ${badge.border}`,
                  }}
                >
                  {badge.label}
                </span>
              </div>

              {detailLoading && (
                <div style={{ fontSize: '12.5px', color: '#64748b', marginBottom: '10px' }}>
                  Refreshing order details...
                </div>
              )}

              <div style={styles.infoBox}>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '6px' }}>
                  Customer Details
                </div>
                <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
                  {selectedOrder.customer_name || 'Customer'}
                </div>
                {selectedOrder.customer_phone && (
                  <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#059669', marginTop: '3px' }}>
                    {selectedOrder.customer_phone}
                  </div>
                )}
                <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#334155', marginTop: '8px', lineHeight: 1.45 }}>
                  {selectedOrder.delivery_address || '—'}
                </div>
                {hasValidCustomerLocation && (
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#065f46', marginTop: '8px' }}>
                    Saved Pin: {formatLatLng(selectedOrder.customer_latitude, selectedOrder.customer_longitude)}
                  </div>
                )}
              </div>

              {selectedOrder.notes && (
                <div style={{ ...styles.infoBox, background: '#fffbeb', borderColor: '#fde68a', marginTop: '12px' }}>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#92400e', marginBottom: '3px' }}>
                    Delivery Note
                  </div>
                  <div style={{ fontSize: '13px', color: '#78350f', fontWeight: 600 }}>
                    {selectedOrder.notes}
                  </div>
                </div>
              )}

              <div style={{ marginTop: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13.5px', fontWeight: 800, color: '#0f172a', marginBottom: '10px' }}>
                  <HiOutlineShoppingBag size={16} color="#059669" />
                  <span>Order Items ({items.length})</span>
                </div>
                <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
                  {items.map((item, idx) => (
                    <div
                      key={`${item.product_id || 'p'}-${idx}`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '12px',
                        padding: '10px 12px',
                        borderBottom: idx < items.length - 1 ? '1px solid #f1f5f9' : 'none',
                        fontSize: '13.5px',
                      }}
                    >
                      <div>
                        <span style={{ fontWeight: 700, color: '#0f172a' }}>
                          {item.quantity} × {item.product_name}
                        </span>
                        {item.variation_label && (
                          <span style={{ color: '#64748b', fontSize: '12px', marginLeft: '6px' }}>
                            ({item.variation_label})
                          </span>
                        )}
                      </div>
                      <div style={{ fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                        ₹{Number(item.total || 0).toFixed(2)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
                <div style={styles.totalRow}>
                  <span>Payment</span>
                  <span>
                    {selectedOrder.payment_method || 'Cash'} · {selectedOrder.payment_status || 'Pending'}
                  </span>
                </div>
                <div style={styles.totalRow}>
                  <span>Subtotal</span>
                  <span>₹{Number(selectedOrder.subtotal || 0).toFixed(2)}</span>
                </div>
                <div style={styles.totalRow}>
                  <span>Delivery Fee</span>
                  <span>₹{Number(selectedOrder.delivery_fee || 0).toFixed(2)}</span>
                </div>
                <div style={{ ...styles.totalRow, fontSize: '16px', fontWeight: 800, color: '#065f46', marginTop: '6px' }}>
                  <span>Grand Total</span>
                  <span>₹{Number(selectedOrder.grand_total || 0).toFixed(2)}</span>
                </div>
              </div>
            </section>

            {showMap && hasValidCustomerLocation && (
              <section style={styles.card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <div>
                    <div style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a' }}>
                      Customer Delivery Location
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#64748b', fontWeight: 600 }}>
                      {selectedOrder.customer_name || 'Customer'} · Order #{selectedOrder.order_number}
                    </div>
                  </div>
                </div>
                <EmbeddedGoogleMap
                  mode="viewer"
                  latitude={selectedOrder.customer_latitude}
                  longitude={selectedOrder.customer_longitude}
                  markerTitle={`${selectedOrder.customer_name || 'Customer'} - ${selectedOrder.delivery_address || ''}`}
                  height={380}
                />
              </section>
            )}
          </div>
        </main>
      </div>
    );
  }

  // ── Assigned Orders List View (Oldest Assigned to Latest Assigned) ──────────
  return (
    <div style={styles.appShell}>
      {headerBar}
      <main style={styles.mainContainer}>
        <div style={{ marginBottom: '16px' }}>
          <h1 style={{ margin: '0 0 4px 0', fontSize: '21px', fontWeight: 800, color: '#0f172a' }}>
            Assigned Delivery Orders
          </h1>
          <div style={{ fontSize: '13.5px', color: '#64748b', fontWeight: 600 }}>
            Showing orders assigned to you ({branchInfo?.location_name || `Location #${locationId}`}), oldest assigned first.
          </div>
        </div>

        {ordersError && (
          <div style={styles.errorBanner}>
            <HiOutlineExclamationTriangle size={18} style={{ flexShrink: 0 }} />
            <span>{ordersError}</span>
          </div>
        )}

        {ordersLoading && orders.length === 0 ? (
          <div style={{ ...styles.card, textAlign: 'center', padding: '40px 20px', color: '#64748b' }}>
            Loading assigned delivery orders...
          </div>
        ) : orders.length === 0 ? (
          <div style={{ ...styles.card, textAlign: 'center', padding: '44px 20px', color: '#64748b' }}>
            <HiOutlineTruck size={36} color="#94a3b8" style={{ marginBottom: '10px' }} />
            <div style={{ fontSize: '15.5px', fontWeight: 800, color: '#0f172a', marginBottom: '4px' }}>
              No assigned orders right now
            </div>
            <div style={{ fontSize: '13px' }}>
              Orders assigned to your account at this location will appear here automatically.
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '14px' }}>
            {orders.map((ord) => {
              const badge = statusStyle(ord.delivery_status);
              return (
                <article key={ord.id} style={styles.card}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontSize: '16.5px', fontWeight: 800, color: '#0f172a' }}>
                        Order #{ord.order_number || ord.id}
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#64748b', fontWeight: 600, marginTop: '3px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <HiOutlineClock size={14} />
                        <span>{formatDateTime(ord.created_at)}</span>
                      </div>
                    </div>

                    <span
                      style={{
                        padding: '5px 12px',
                        borderRadius: '999px',
                        fontSize: '12px',
                        fontWeight: 800,
                        background: badge.bg,
                        color: badge.color,
                        border: `1px solid ${badge.border}`,
                      }}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <div style={{ marginTop: '12px', display: 'grid', gap: '6px' }}>
                    <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                      Customer: <span style={{ fontWeight: 800 }}>{ord.customer_name || 'Customer'}</span>
                    </div>
                    <div style={{ fontSize: '13.5px', color: '#334155', fontWeight: 600, lineHeight: 1.45 }}>
                      Address: {ord.delivery_address || '—'}
                    </div>
                  </div>

                  <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      onClick={() => handleOpenOrder(ord)}
                      style={styles.primaryBtn}
                    >
                      <span>View Order</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

const styles = {
  pageBg: {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #f8fafc 0%, #ecfdf5 100%)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '20px',
    fontFamily: "'Plus Jakarta Sans', sans-serif",
  },
  appShell: {
    minHeight: '100vh',
    background: '#f8fafc',
    fontFamily: "'Plus Jakarta Sans', sans-serif",
  },
  topBar: {
    background: '#ffffff',
    borderBottom: '1px solid #e2e8f0',
    position: 'sticky',
    top: 0,
    zIndex: 20,
  },
  topBarInner: {
    maxWidth: '960px',
    margin: '0 auto',
    padding: '12px 16px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '12px',
    flexWrap: 'wrap',
  },
  mainContainer: {
    maxWidth: '960px',
    margin: '0 auto',
    padding: '20px 16px 40px',
  },
  centerCard: {
    width: '100%',
    maxWidth: '420px',
    background: '#ffffff',
    borderRadius: '20px',
    padding: '32px 24px',
    border: '1px solid #e2e8f0',
    boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)',
    textAlign: 'center',
  },
  loginCard: {
    width: '100%',
    maxWidth: '430px',
    background: '#ffffff',
    borderRadius: '22px',
    padding: '28px 24px',
    border: '1px solid #e2e8f0',
    boxShadow: '0 12px 32px rgba(15, 23, 42, 0.08)',
  },
  card: {
    background: '#ffffff',
    borderRadius: '18px',
    padding: '18px',
    border: '1px solid #e2e8f0',
    boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)',
  },
  infoBox: {
    background: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderRadius: '12px',
    padding: '12px 14px',
  },
  brandIcon: {
    width: '44px',
    height: '44px',
    borderRadius: '12px',
    background: '#ecfdf5',
    border: '1px solid #a7f3d0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  errIconWrap: {
    width: '60px',
    height: '60px',
    borderRadius: '50%',
    background: '#fef2f2',
    border: '1px solid #fecaca',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: '12px',
  },
  errorBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '11px 13px',
    borderRadius: '10px',
    background: '#fef2f2',
    border: '1px solid #fecaca',
    color: '#dc2626',
    fontSize: '13px',
    fontWeight: 700,
    marginBottom: '14px',
  },
  label: {
    display: 'block',
    fontSize: '12.5px',
    fontWeight: 700,
    color: '#475569',
    marginBottom: '6px',
  },
  input: {
    width: '100%',
    padding: '11px 13px',
    borderRadius: '10px',
    border: '1.5px solid #cbd5e1',
    fontSize: '14.5px',
    fontWeight: 600,
    color: '#0f172a',
    background: '#ffffff',
    outline: 'none',
    boxSizing: 'border-box',
  },
  primaryBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '7px',
    padding: '10px 18px',
    borderRadius: '11px',
    border: 'none',
    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
    color: '#ffffff',
    fontSize: '14px',
    fontWeight: 700,
    cursor: 'pointer',
  },
  secondaryBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    padding: '9px 14px',
    borderRadius: '10px',
    border: '1.5px solid #cbd5e1',
    background: '#ffffff',
    color: '#0f172a',
    fontSize: '13px',
    fontWeight: 700,
    cursor: 'pointer',
  },
  logoutBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    padding: '9px 14px',
    borderRadius: '10px',
    border: '1px solid #fecaca',
    background: '#fef2f2',
    color: '#dc2626',
    fontSize: '13px',
    fontWeight: 700,
    cursor: 'pointer',
  },
  totalRow: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '13px',
    fontWeight: 600,
    color: '#475569',
    padding: '4px 0',
  },
  spinner: {
    width: '32px',
    height: '32px',
    borderRadius: '50%',
    border: '3px solid #d1fae5',
    borderTopColor: '#059669',
    margin: '0 auto',
    animation: 'spin 0.8s linear infinite',
  },
};

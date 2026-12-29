import React, { useCallback, useEffect, useState } from 'react';
import {
  HiArrowPath,
  HiOutlineCheckCircle,
  HiOutlineClock,
  HiOutlineLockClosed,
  HiOutlineMapPin,
  HiOutlineShoppingBag,
  HiOutlineTruck,
  HiOutlineUser,
  HiXCircle,
} from 'react-icons/hi2';
import { fetchMyDeliveryOrders } from '../api/api';
import { resetPageScroll } from '../utils/scroll';
import { ItemNoteChip, normalizeItemNote } from '../components/ItemNoteModal';

const TRACK_STAGES = [
  { key: 'Pending', title: 'Order Placed', subtitle: 'Customer placed order' },
  { key: 'Accepted', title: 'Order Accepted', subtitle: 'Delivery partner assigned' },
  { key: 'Started', title: 'Started', subtitle: 'Order preparation started' },
  { key: 'OutForDelivery', title: 'Out for Delivery', subtitle: 'On the way to your address' },
  { key: 'Completed', title: 'Completed', subtitle: 'Order delivered' },
];

const STAGE_RANK = {
  Pending: 0,
  Accepted: 1,
  Started: 2,
  OutForDelivery: 3,
  Completed: 4,
};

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

function DeliveryProgressTimeline({ order }) {
  const status = order?.delivery_status || 'Pending';

  if (status === 'Cancelled') {
    return (
      <div className="delivery-cancelled-box">
        <HiXCircle size={20} style={{ flexShrink: 0 }} />
        <div>
          <div style={{ fontWeight: 800, fontSize: '13.5px' }}>Order Cancelled</div>
          <div style={{ fontSize: '12px', opacity: 0.9 }}>
            This delivery order was cancelled
            {order.cancelled_at ? ` on ${formatDateTime(order.cancelled_at)}` : '.'}
          </div>
        </div>
      </div>
    );
  }

  // Initially customers see only Order Placed. Once partner starts/accepts, show full progression.
  const showSubsequentStages = status !== 'Pending';
  const visibleStages = showSubsequentStages ? TRACK_STAGES : [TRACK_STAGES[0]];
  const currentRank = STAGE_RANK[status] ?? 0;

  return (
    <div className="delivery-tracker-wrap">
      <div className="delivery-tracker-list">
        {visibleStages.map((stage, idx) => {
          let stateClass = 'upcoming';
          let badgeText = 'Upcoming';
          if (status === 'Completed') {
            stateClass = 'completed';
            badgeText = 'Completed';
          } else if (idx < currentRank) {
            stateClass = 'completed';
            badgeText = 'Completed';
          } else if (idx === currentRank) {
            if (status === 'Pending') {
              stateClass = 'completed';
              badgeText = 'Completed';
            } else {
              stateClass = 'in-progress';
              badgeText = 'In Progress';
            }
          }

          const isLast = idx === visibleStages.length - 1;
          const subtitle =
            stage.key === 'Accepted' && order?.partner_name
              ? `Partner: ${order.partner_name}${order.partner_phone ? ` (${order.partner_phone})` : ''}`
              : stage.subtitle;

          return (
            <div key={stage.key} className={`delivery-track-step ${stateClass} ${isLast ? 'last' : ''}`}>
              <div className="delivery-track-rail">
                <div className="delivery-track-dot">
                  {stateClass === 'completed' ? '✓' : idx + 1}
                </div>
                {!isLast && <div className="delivery-track-line" />}
              </div>
              <div className="delivery-track-content">
                <span className={`delivery-track-state ${stateClass}`}>{badgeText}</span>
                <div className="delivery-track-title">{stage.title}</div>
                <div className="delivery-track-sub">{subtitle}</div>
              </div>
            </div>
          );
        })}
      </div>

      {!showSubsequentStages && (
        <div
          style={{
            marginTop: '10px',
            fontSize: '12px',
            color: '#475569',
            background: '#f8fafc',
            borderRadius: '10px',
            padding: '8px 12px',
            border: '1px solid #e2e8f0',
          }}
        >
          Your order is placed. Delivery partner acceptance and live delivery stages will appear here once assigned and accepted.
        </div>
      )}
    </div>
  );
}

export default function DeliveryHistoryView({
  customer,
  token = '',
  businessId = null,
  locationId = null,
  onOpenAuth,
  onBackToMenu,
}) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    resetPageScroll();
  }, []);

  const loadOrders = useCallback(async ({ silent = false } = {}) => {
    if (!customer || !token) {
      setOrders([]);
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const res = await fetchMyDeliveryOrders({ businessId, locationId }, token);
      if (res && res.success) {
        setOrders(Array.isArray(res.orders) ? res.orders : []);
        setError('');
      } else {
        setError(res?.message || 'Failed to load delivery history.');
      }
    } catch {
      if (!silent) setError('Network error loading delivery orders.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [customer, token, businessId, locationId]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  // HTTP-only periodic refresh while History screen is open (no WebSockets)
  useEffect(() => {
    if (!customer || !token) return undefined;
    const timer = setInterval(() => {
      loadOrders({ silent: true });
    }, 12000);
    return () => clearInterval(timer);
  }, [customer, token, loadOrders]);

  if (!customer || !token) {
    return (
      <div className="animate-fade-in" style={{ maxWidth: '640px', margin: '0 auto', padding: '16px 16px 90px' }}>
        <div
          style={{
            background: '#ffffff',
            borderRadius: '20px',
            border: '1.5px solid #e2e8f0',
            padding: '36px 24px',
            textAlign: 'center',
          }}
        >
          <HiOutlineLockClosed size={42} color="#059669" style={{ marginBottom: '12px' }} />
          <h2 style={{ margin: '0 0 8px 0', fontSize: '20px', fontWeight: 800, color: '#0f172a' }}>
            Sign In Required
          </h2>
          <p style={{ margin: '0 0 20px 0', fontSize: '14px', color: '#64748b' }}>
            Please log in with your customer account to view your Food Delivery orders and live progress tracking.
          </p>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="submit-btn" style={{ maxWidth: '200px' }} onClick={onOpenAuth}>
              Log In / Sign Up
            </button>
            <button
              type="button"
              onClick={onBackToMenu}
              style={{
                padding: '12px 18px',
                borderRadius: '12px',
                border: '1.5px solid #cbd5e1',
                background: '#ffffff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Browse Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in" style={{ maxWidth: '820px', margin: '0 auto', padding: '4px 16px 110px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          marginBottom: '18px',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '21px', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <HiOutlineTruck color="#059669" />
            <span>Delivery Order History</span>
          </h2>
          <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
            Live delivery progress updates for {customer.name}
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadOrders()}
          disabled={loading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '9px 14px',
            borderRadius: '10px',
            border: '1.5px solid #cbd5e1',
            background: '#ffffff',
            fontSize: '13px',
            fontWeight: 700,
            color: '#0f172a',
            cursor: 'pointer',
          }}
        >
          <HiArrowPath size={15} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="auth-alert error" style={{ marginBottom: '16px' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ padding: '48px 20px', textAlign: 'center', color: '#64748b' }}>
          <div className="spinner-primary" style={{ margin: '0 auto 12px' }} />
          Loading your delivery orders...
        </div>
      ) : orders.length === 0 ? (
        <div
          style={{
            background: '#ffffff',
            borderRadius: '20px',
            border: '1.5px dashed #cbd5e1',
            padding: '44px 24px',
            textAlign: 'center',
          }}
        >
          <HiOutlineShoppingBag size={42} color="#94a3b8" style={{ marginBottom: '10px' }} />
          <h3 style={{ margin: '0 0 6px 0', fontSize: '17px', fontWeight: 800, color: '#0f172a' }}>
            No delivery orders yet
          </h3>
          <p style={{ margin: '0 0 18px 0', fontSize: '13.5px', color: '#64748b' }}>
            Explore the menu and place your first Food Delivery order.
          </p>
          <button
            type="button"
            className="submit-btn"
            style={{ maxWidth: '220px', margin: '0 auto' }}
            onClick={onBackToMenu}
          >
            Browse Menu
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {orders.map((ord) => {
            const items = Array.isArray(ord.order_items) ? ord.order_items : [];
            return (
              <div
                key={ord.id}
                style={{
                  background: '#ffffff',
                  border: '1.5px solid #e2e8f0',
                  borderRadius: '18px',
                  padding: '18px 18px',
                  boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: '10px',
                    flexWrap: 'wrap',
                    paddingBottom: '12px',
                    borderBottom: '1px solid #f1f5f9',
                    marginBottom: '14px',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '16px', color: '#0f172a' }}>
                      #{ord.order_number}
                    </div>
                    <div style={{ fontSize: '12px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '5px', marginTop: '3px' }}>
                      <HiOutlineClock size={14} />
                      <span>{formatDateTime(ord.created_at)}</span>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '17px', fontWeight: 900, color: '#059669' }}>
                      ₹{Number(ord.grand_total || 0).toFixed(2)}
                    </div>
                    <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#475569' }}>
                      {ord.payment_method} · {ord.payment_status}
                    </div>
                  </div>
                </div>

                {/* Progress Timeline */}
                <DeliveryProgressTimeline order={ord} />

                {/* Partner & Address Details */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: '10px',
                    marginTop: '14px',
                    padding: '12px',
                    background: '#f8fafc',
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12.5px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', color: '#334155' }}>
                    <HiOutlineMapPin size={16} color="#059669" style={{ flexShrink: 0, marginTop: '2px' }} />
                    <div>
                      <div style={{ fontWeight: 700, color: '#0f172a' }}>Delivery Address</div>
                      <div>{ord.delivery_address || '—'}</div>
                    </div>
                  </div>
                  {ord.partner_name && (
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', color: '#334155' }}>
                      <HiOutlineUser size={16} color="#059669" style={{ flexShrink: 0, marginTop: '2px' }} />
                      <div>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>Delivery Partner</div>
                        <div>
                          {ord.partner_name}
                          {ord.partner_phone ? ` · ${ord.partner_phone}` : ''}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Items Summary */}
                <div style={{ marginTop: '14px', borderTop: '1px solid #f1f5f9', paddingTop: '12px' }}>
                  {items.map((it, idx) => (
                    <div
                      key={`${ord.id}-it-${idx}`}
                      style={{
                        padding: '4px 0',
                        color: '#1e293b',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: '10px',
                          fontSize: '13px',
                        }}
                      >
                        <span>
                          <strong>{it.quantity}×</strong> {it.product_name}
                          {it.variation_label ? ` (${it.variation_label})` : ''}
                        </span>
                        <span style={{ fontWeight: 700 }}>₹{Number(it.total || 0).toFixed(2)}</span>
                      </div>
                      {normalizeItemNote(it.notes) && (
                        <ItemNoteChip note={it.notes} compact />
                      )}
                    </div>
                  ))}

                  <div
                    style={{
                      marginTop: '8px',
                      paddingTop: '8px',
                      borderTop: '1px dashed #e2e8f0',
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      gap: '10px',
                      fontSize: '12px',
                      color: '#64748b',
                    }}
                  >
                    <span>Subtotal: ₹{Number(ord.subtotal || 0).toFixed(2)}</span>
                    {Number(ord.tax_amount) > 0 && <span>Tax: ₹{Number(ord.tax_amount).toFixed(2)}</span>}
                    <span>
                      Delivery Fee: {Number(ord.delivery_fee) > 0 ? `₹${Number(ord.delivery_fee).toFixed(2)}` : 'Free'}
                    </span>
                    <strong style={{ color: '#0f172a' }}>Total: ₹{Number(ord.grand_total || 0).toFixed(2)}</strong>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

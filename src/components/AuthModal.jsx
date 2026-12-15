import React, { useEffect, useRef, useState } from 'react';
import {
  HiXMark,
  HiOutlineLockClosed,
  HiOutlineShieldCheck,
  HiExclamationTriangle,
  HiCheckCircle,
  HiOutlineUser,
  HiOutlinePhone,
  HiOutlineEye,
  HiOutlineEyeSlash,
  HiOutlineArrowRightOnRectangle,
  HiOutlineUserPlus,
} from 'react-icons/hi2';

export default function AuthModal({
  tableNameDisplay,
  registerWithPassword = false,
  guestLoginEnabled = true,
  isDelivery = false,
  isGuest = false,
  onAuthSubmit,
  onGuestLogin = null,
  authLoading = false,
  authError = '',
  authSuccess = '',
  initialTab = 'login',
  onClose,
}) {
  const effectiveRequirePassword = isDelivery || registerWithPassword;
  const effectiveGuestEnabled = isDelivery ? false : guestLoginEnabled;
  const [authTab, setAuthTab] = useState(initialTab); // 'login' | 'register'
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    dob: '',
    email: '',
    address: '',
    password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const bodyRef = useRef(null);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const switchAuthTab = (tab) => {
    setAuthTab(tab);
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const res = await onAuthSubmit({
      isRegister: authTab === 'register',
      name: formData.name,
      phone: formData.phone,
      dob: formData.dob,
      email: formData.email,
      address: formData.address,
      password: formData.password,
    });
    if (res === 'registered_needs_login') {
      setAuthTab('login');
      setFormData((f) => ({ ...f, password: '' }));
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet auth-modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="auth-header" style={{ position: 'relative' }}>
          <button
            type="button"
            className="auth-close-btn"
            onClick={onClose}
            aria-label="Close"
            style={{
              position: 'absolute',
              right: '16px',
              top: '16px',
              background: '#f1f5f9',
              border: 'none',
              borderRadius: '50%',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#64748b',
              transition: 'all 0.2s',
            }}
          >
            <HiXMark size={20} />
          </button>

          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)',
              color: '#059669',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 10px',
              border: '1.5px solid #a7f3d0',
              boxShadow: '0 2px 8px rgba(16, 185, 129, 0.15)',
            }}
          >
            <HiOutlineLockClosed size={22} />
          </div>

          <h2>{isDelivery ? 'Food Delivery Sign In' : 'Smart Ordering Sign In'}</h2>
          <p>
            {isDelivery
              ? 'Food Delivery · Log in or create an account to add items & order'
              : `${tableNameDisplay} · Identify customer to continue`}
          </p>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={`auth-tab ${authTab === 'login' ? 'active' : ''}`}
            onClick={() => switchAuthTab('login')}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
          >
            <HiOutlineArrowRightOnRectangle size={16} />
            <span>Existing Customer (Login)</span>
          </button>
          <button
            type="button"
            className={`auth-tab ${authTab === 'register' ? 'active' : ''}`}
            onClick={() => switchAuthTab('register')}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
          >
            <HiOutlineUserPlus size={16} />
            <span>New Customer (Register)</span>
          </button>
        </div>

        <div className="auth-body" ref={bodyRef}>
          <div className="security-mode-badge" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <HiOutlineShieldCheck size={18} style={{ color: '#059669', flexShrink: 0 }} />
            <span>
              {effectiveRequirePassword ? (
                <><strong>Password Required:</strong> {isDelivery ? 'Sign in with your phone & password (no guest checkout).' : 'Name, Phone & Password required.'}</>
              ) : (
                <><strong>Fast Check-In:</strong> Phone number only.</>
              )}
            </span>
          </div>

          {authError && (
            <div className="auth-alert error" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <HiExclamationTriangle size={18} style={{ color: '#dc2626', flexShrink: 0 }} />
              <span>{authError}</span>
            </div>
          )}

          {authSuccess && (
            <div className="auth-alert success" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <HiCheckCircle size={18} style={{ color: '#059669', flexShrink: 0 }} />
              <span>{authSuccess}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {authTab === 'register' && (
              <>
                <div className="form-group">
                  <label htmlFor="modal-auth-name" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <HiOutlineUser size={15} style={{ color: 'var(--text-muted)' }} />
                    <span>Full Name</span>
                  </label>
                  <input
                    id="modal-auth-name"
                    name="name"
                    type="text"
                    placeholder="e.g. John Doe"
                    className="form-input"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
                {isDelivery && (
                  <>
                    <div className="form-group">
                      <label htmlFor="modal-auth-email">Email (Optional)</label>
                      <input
                        id="modal-auth-email"
                        name="email"
                        type="email"
                        placeholder="e.g. john@example.com"
                        className="form-input"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="modal-auth-dob">Date of Birth (Optional)</label>
                      <input
                        id="modal-auth-dob"
                        name="dob"
                        type="date"
                        className="form-input"
                        value={formData.dob}
                        onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="modal-auth-address">Delivery Address (Optional)</label>
                      <textarea
                        id="modal-auth-address"
                        name="address"
                        rows={2}
                        placeholder="House / Street / Landmark"
                        className="form-input"
                        style={{ height: 'auto', minHeight: '64px', paddingTop: '8px', resize: 'vertical' }}
                        value={formData.address}
                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      />
                    </div>
                  </>
                )}
              </>
            )}

            <div className="form-group">
              <label htmlFor="modal-auth-phone" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <HiOutlinePhone size={15} style={{ color: 'var(--text-muted)' }} />
                <span>Phone Number</span>
              </label>
              <input
                id="modal-auth-phone"
                name="phone"
                type="tel"
                placeholder="e.g. 9876543210"
                className="form-input"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                required
              />
            </div>

            {effectiveRequirePassword && (
              <div className="form-group">
                <label htmlFor="modal-auth-password" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <HiOutlineLockClosed size={15} style={{ color: 'var(--text-muted)' }} />
                  <span>Password</span>
                </label>
                <div className="password-input-wrapper">
                  <input
                    id="modal-auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder={authTab === 'register' ? 'Create password (min 4 chars)' : 'Enter your password'}
                    className="form-input"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    minLength={authTab === 'register' ? 4 : undefined}
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowPassword(!showPassword)}
                    title={showPassword ? 'Hide password' : 'Show password'}
                    style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    {showPassword ? <HiOutlineEyeSlash size={16} /> : <HiOutlineEye size={16} />}
                    <span>{showPassword ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              className="submit-btn"
              disabled={authLoading}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              {authLoading ? (
                <>
                  <span className="spinner"></span>
                  <span>Processing…</span>
                </>
              ) : authTab === 'register' ? (
                <>
                  <HiOutlineUserPlus size={18} />
                  <span>Complete Registration</span>
                </>
              ) : (
                <>
                  <HiOutlineArrowRightOnRectangle size={18} />
                  <span>Log In</span>
                </>
              )}
            </button>
          </form>

          {effectiveGuestEnabled && !isGuest && onGuestLogin && (
            <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
              <button
                type="button"
                onClick={onGuestLogin}
                disabled={authLoading}
                style={{
                  width: '100%',
                  padding: '11px 14px',
                  borderRadius: '10px',
                  border: '1.5px solid #cbd5e1',
                  background: '#f8fafc',
                  color: '#0f172a',
                  fontSize: '14px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                <HiOutlineUser size={16} color="#059669" />
                <span>Continue as Guest</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { resetPageScroll } from '../utils/scroll';
import {
  HiUser,
  HiOutlineUserCircle,
  HiOutlinePhone,
  HiOutlineArrowLeft,
  HiCheckBadge,
  HiPencilSquare,
  HiCheck,
  HiXMark,
  HiArrowRightOnRectangle,
  HiOutlineSparkles,
  HiOutlineBuildingStorefront,
  HiExclamationTriangle,
  HiCheckCircle,
  HiOutlineMapPin,
} from 'react-icons/hi2';
import {
  updateCustomerProfile,
  fetchCustomerLocation,
  updateCustomerLocation,
  getStoredBusinessId,
  getStoredLocationId,
} from '../api/api';
import EmbeddedGoogleMap from '../components/EmbeddedGoogleMap';
import { formatLatLng, isValidLatLng, parseNullableCoord } from '../utils/geo';

export default function AccountView({
  customer,
  isGuest = false,
  token = '',
  tableNameDisplay = '',
  tableId = null,
  businessId = null,
  locationId = null,
  isTakeaway = false,
  onLogout,
  onOpenAuth,
  onUpdateCustomer,
  onBackToMenu,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(customer?.name || '');

  // Enforce independent page navigation: start from the top
  useEffect(() => {
    resetPageScroll();
  }, []);
  const [editPhone, setEditPhone] = useState(customer?.phone || '');
  const [editEmail, setEditEmail] = useState(customer?.email || '');
  const [editDob, setEditDob] = useState(customer?.dob ? String(customer.dob).slice(0, 10) : '');
  const [editAddress, setEditAddress] = useState(customer?.address || '');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Customer delivery map picker state
  const [showLocationMap, setShowLocationMap] = useState(false);
  const [pickedLat, setPickedLat] = useState(() => parseNullableCoord(customer?.latitude));
  const [pickedLng, setPickedLng] = useState(() => parseNullableCoord(customer?.longitude));
  const [isSavingLocation, setIsSavingLocation] = useState(false);

  useEffect(() => {
    if (customer && !isEditing) {
      setEditName(customer.name || '');
      setEditPhone(customer.phone || '');
      setEditEmail(customer.email || '');
      setEditDob(customer.dob ? String(customer.dob).slice(0, 10) : '');
      setEditAddress(customer.address || '');
      if (isValidLatLng(customer.latitude, customer.longitude)) {
        setPickedLat(parseNullableCoord(customer.latitude));
        setPickedLng(parseNullableCoord(customer.longitude));
      }
    }
  }, [customer, isEditing]);

  useEffect(() => {
    let active = true;
    async function syncSavedLocation() {
      if (!customer?.id || !token) return;
      try {
        const storedBiz = businessId || getStoredBusinessId();
        const storedLoc = locationId || getStoredLocationId();
        const res = await fetchCustomerLocation({ businessId: storedBiz, locationId: storedLoc }, token);
        if (!active || !res?.success) return;
        if (isValidLatLng(res.latitude, res.longitude)) {
          const lat = parseNullableCoord(res.latitude);
          const lng = parseNullableCoord(res.longitude);
          setPickedLat(lat);
          setPickedLng(lng);
          if (
            onUpdateCustomer &&
            (parseNullableCoord(customer.latitude) !== lat || parseNullableCoord(customer.longitude) !== lng)
          ) {
            onUpdateCustomer({ ...customer, latitude: lat, longitude: lng });
          }
        }
      } catch {
        // silent fallback to cached customer object
      }
    }
    syncSavedLocation();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer?.id, token]);

  if (!customer) {
    if (isGuest) {
      return (
        <div className="table-status-hero-card animate-fade-in">
          <div
            className="table-status-icon-lg"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#ecfdf5',
              borderColor: '#a7f3d0',
            }}
          >
            <HiOutlineUserCircle size={44} color="#059669" />
          </div>
          <h2 className="table-status-title-lg">Guest Session Active</h2>
          <p className="table-status-desc-lg">
            You are browsing and ordering as a Guest. No customer details or account registration are required.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '280px', margin: '0 auto' }}>
            {onOpenAuth && (
              <button
                type="button"
                className="account-btn"
                style={{
                  minHeight: '46px',
                  padding: '12px 20px',
                  borderRadius: '14px',
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  color: '#ffffff',
                  border: 'none',
                  fontWeight: 700,
                  fontSize: '14.5px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
                onClick={onOpenAuth}
              >
                <HiArrowRightOnRectangle size={18} />
                <span>Customer Sign In / Register</span>
              </button>
            )}
            <button
              type="button"
              className="account-btn"
              style={{
                minHeight: '46px',
                padding: '12px 20px',
                borderRadius: '14px',
                background: '#f8fafc',
                color: '#0f172a',
                border: '1.5px solid #e2e8f0',
                fontWeight: 700,
                fontSize: '14.5px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
              }}
              onClick={onBackToMenu}
            >
              <HiOutlineSparkles size={18} color="#10b981" />
              <span>Go to Menu</span>
            </button>
            {onLogout && (
              <button
                type="button"
                className="account-btn"
                style={{
                  minHeight: '42px',
                  padding: '10px 16px',
                  borderRadius: '12px',
                  background: '#ffffff',
                  color: '#dc2626',
                  border: '1px solid #fecaca',
                  fontWeight: 700,
                  fontSize: '13.5px',
                  cursor: 'pointer',
                }}
                onClick={onLogout}
              >
                Exit Guest Mode
              </button>
            )}
          </div>
        </div>
      );
    }
    return (
      <div className="table-status-hero-card animate-fade-in">
        <div
          className="table-status-icon-lg occupied"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <HiOutlineUserCircle size={44} color="#dc2626" />
        </div>
        <h2 className="table-status-title-lg">Not Signed In</h2>
        <p className="table-status-desc-lg">
          Please sign in to view your profile and active table orders.
        </p>
        <button
          className="account-btn"
          style={{
            maxWidth: '240px',
            margin: '0 auto',
            minHeight: '48px',
            padding: '12px 24px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
            color: '#ffffff',
            border: 'none',
            fontWeight: 700,
            fontSize: '15px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
          onClick={onBackToMenu}
        >
          <HiOutlineSparkles size={18} />
          <span>Go to Menu</span>
        </button>
      </div>
    );
  }

  const handleStartEdit = () => {
    setShowLocationMap(false);
    setEditName(customer.name || '');
    setEditPhone(customer.phone || '');
    setEditEmail(customer.email || '');
    setEditDob(customer.dob ? String(customer.dob).slice(0, 10) : '');
    setEditAddress(customer.address || '');
    setErrorMessage('');
    setSuccessMessage('');
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setEditName(customer.name || '');
    setEditPhone(customer.phone || '');
    setEditEmail(customer.email || '');
    setEditDob(customer.dob ? String(customer.dob).slice(0, 10) : '');
    setEditAddress(customer.address || '');
    setErrorMessage('');
    setIsEditing(false);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!editName.trim()) {
      setErrorMessage('Please enter your full name.');
      return;
    }

    if (!editPhone.trim()) {
      setErrorMessage('Please enter your phone number.');
      return;
    }

    if (editEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editEmail.trim())) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    setIsSaving(true);

    try {
      const storedBiz = businessId || getStoredBusinessId();
      const storedLoc = locationId || getStoredLocationId();

      const payload = {
        customer_id: customer.id,
        name: editName.trim(),
        phone: editPhone.trim(),
        email: editEmail.trim() || null,
        dob: editDob.trim() || null,
        address: editAddress.trim() || null,
        ...(storedBiz ? { business_id: storedBiz } : {}),
        ...(storedLoc ? { location_id: Number(storedLoc) } : {}),
      };

      const res = await updateCustomerProfile(payload, token);

      if (res && res.success && res.customer) {
        setSuccessMessage('Profile updated successfully!');
        if (onUpdateCustomer) {
          onUpdateCustomer(res.customer);
        }
        setIsEditing(false);
      } else {
        setErrorMessage(res?.message || 'Failed to update profile. Please try again.');
      }
    } catch (err) {
      console.error('Update profile error:', err);
      setErrorMessage('Network error while updating profile. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleLocationMap = () => {
    setErrorMessage('');
    setSuccessMessage('');
    setIsEditing(false);
    setShowLocationMap((prev) => {
      const next = !prev;
      if (next && isValidLatLng(customer?.latitude, customer?.longitude)) {
        setPickedLat(parseNullableCoord(customer.latitude));
        setPickedLng(parseNullableCoord(customer.longitude));
      }
      return next;
    });
  };

  const handleSaveCustomerLocation = async () => {
    setErrorMessage('');
    setSuccessMessage('');
    if (!isValidLatLng(pickedLat, pickedLng)) {
      setErrorMessage('Please search or tap on the map to choose your delivery location.');
      return;
    }

    setIsSavingLocation(true);
    try {
      const storedBiz = businessId || getStoredBusinessId();
      const storedLoc = locationId || getStoredLocationId();
      const res = await updateCustomerLocation(
        {
          latitude: pickedLat,
          longitude: pickedLng,
          ...(storedBiz ? { business_id: storedBiz } : {}),
          ...(storedLoc ? { location_id: Number(storedLoc) } : {}),
        },
        token
      );
      if (res && res.success && res.customer) {
        if (onUpdateCustomer) {
          onUpdateCustomer(res.customer);
        }
        setSuccessMessage('Delivery location coordinates saved successfully!');
        setShowLocationMap(false);
      } else {
        setErrorMessage(res?.message || 'Failed to save delivery location. Please try again.');
      }
    } catch {
      setErrorMessage('Network error while saving delivery location. Please try again.');
    } finally {
      setIsSavingLocation(false);
    }
  };

  const hasSavedCoords = isValidLatLng(customer?.latitude, customer?.longitude);
  const hasPickedCoords = isValidLatLng(pickedLat, pickedLng);

  return (
    <div className="animate-fade-in" style={{ width: '100%', maxWidth: '580px', margin: '0 auto' }}>
      <div className="current-order-card" style={{ padding: '28px 20px', borderRadius: '22px' }}>
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1.5px solid var(--border, #e2e8f0)',
            paddingBottom: '16px',
            marginBottom: '20px',
            gap: '12px',
          }}
        >
          <div>
            <div
              style={{
                fontSize: '11.5px',
                fontWeight: 800,
                color: 'var(--text-muted, #64748b)',
                textTransform: 'uppercase',
                letterSpacing: '0.6px',
              }}
            >
              Customer Profile
            </div>
            <h1 className="current-order-title" style={{ fontSize: '22px', marginTop: '2px', color: 'var(--text-main, #0f172a)' }}>
              My Account
            </h1>
          </div>

          <button
            type="button"
            className="btn-view-active-order"
            style={{
              color: 'var(--text-main, #0f172a)',
              background: 'var(--bg-card-subtle, #f8fafc)',
              borderColor: 'var(--border, #e2e8f0)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              fontSize: '13px',
              borderRadius: '10px',
              fontWeight: 700,
              cursor: 'pointer',
              border: '1px solid var(--border, #e2e8f0)',
            }}
            onClick={onBackToMenu}
          >
            <HiOutlineArrowLeft size={15} />
            <span>Back to Menu</span>
          </button>
        </div>

        {/* Success Toast */}
        {successMessage && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 14px',
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              borderRadius: '12px',
              color: '#065f46',
              fontSize: '13.5px',
              fontWeight: 700,
              marginBottom: '16px',
            }}
          >
            <HiCheckCircle size={18} color="#059669" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Customer Avatar & Hero */}
        <div style={{ textAlign: 'center', marginBottom: '22px' }}>
          <div
            style={{
              width: '76px',
              height: '76px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 12px',
              boxShadow: '0 8px 22px rgba(16, 185, 129, 0.35)',
            }}
          >
            <HiUser size={38} color="#ffffff" />
          </div>

          <h2
            style={{
              fontFamily: 'var(--font-display, inherit)',
              fontSize: '21px',
              fontWeight: 800,
              color: 'var(--text-main, #0f172a)',
              margin: '0 0 6px 0',
            }}
          >
            {customer.name}
          </h2>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
            <span
              className="status-badge-lg completed"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 12px',
                fontSize: '12px',
                fontWeight: 700,
                borderRadius: '999px',
                background: '#ecfdf5',
                color: '#047857',
                border: '1px solid #a7f3d0',
              }}
            >
              <HiCheckBadge size={15} color="#10b981" />
              <span>Verified Customer</span>
            </span>
          </div>
        </div>

        {/* Customer Details / Edit Mode */}
        {isEditing ? (
          <form
            onSubmit={handleSaveProfile}
            style={{
              background: 'var(--bg-card-subtle, #f8fafc)',
              borderRadius: '16px',
              padding: '18px 16px',
              marginBottom: '24px',
              border: '1px solid var(--border, #e2e8f0)',
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-main, #0f172a)', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <HiPencilSquare size={16} color="#10b981" />
              <span>Edit Personal Details</span>
            </div>

            {errorMessage && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '9px 12px',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  borderRadius: '10px',
                  color: '#b91c1c',
                  fontSize: '13px',
                  fontWeight: 600,
                  marginBottom: '12px',
                }}
              >
                <HiExclamationTriangle size={17} color="#dc2626" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Edit Full Name */}
            <div style={{ marginBottom: '14px' }}>
              <label
                htmlFor="account-edit-name"
                style={{
                  display: 'block',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  color: 'var(--text-muted, #64748b)',
                  marginBottom: '6px',
                }}
              >
                Full Name
              </label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <span
                  style={{
                    position: 'absolute',
                    left: '12px',
                    color: 'var(--text-muted, #94a3b8)',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <HiUser size={16} />
                </span>
                <input
                  id="account-edit-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Enter full name"
                  style={{
                    width: '100%',
                    padding: '10px 12px 10px 36px',
                    borderRadius: '10px',
                    border: '1.5px solid var(--border, #cbd5e1)',
                    fontSize: '14.5px',
                    fontWeight: 600,
                    outline: 'none',
                    boxSizing: 'border-box',
                    background: '#ffffff',
                    color: '#0f172a',
                  }}
                />
              </div>
            </div>

            {/* Edit Phone Number */}
            <div style={{ marginBottom: '14px' }}>
              <label
                htmlFor="account-edit-phone"
                style={{
                  display: 'block',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  color: 'var(--text-muted, #64748b)',
                  marginBottom: '6px',
                }}
              >
                Phone Number
              </label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <span
                  style={{
                    position: 'absolute',
                    left: '12px',
                    color: 'var(--text-muted, #94a3b8)',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <HiOutlinePhone size={16} />
                </span>
                <input
                  id="account-edit-phone"
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="Enter phone number"
                  style={{
                    width: '100%',
                    padding: '10px 12px 10px 36px',
                    borderRadius: '10px',
                    border: '1.5px solid var(--border, #cbd5e1)',
                    fontSize: '14.5px',
                    fontWeight: 600,
                    outline: 'none',
                    boxSizing: 'border-box',
                    background: '#ffffff',
                    color: '#0f172a',
                  }}
                />
              </div>
            </div>

            {/* Edit Email (Optional) */}
            <div style={{ marginBottom: '14px' }}>
              <label
                htmlFor="account-edit-email"
                style={{
                  display: 'block',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  color: 'var(--text-muted, #64748b)',
                  marginBottom: '6px',
                }}
              >
                Email Address (Optional)
              </label>
              <input
                id="account-edit-email"
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                placeholder="name@example.com"
                maxLength={255}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1.5px solid var(--border, #cbd5e1)',
                  fontSize: '14.5px',
                  fontWeight: 600,
                  outline: 'none',
                  boxSizing: 'border-box',
                  background: '#ffffff',
                  color: '#0f172a',
                }}
              />
            </div>

            {/* Edit Date of Birth (Optional) */}
            <div style={{ marginBottom: '14px' }}>
              <label
                htmlFor="account-edit-dob"
                style={{
                  display: 'block',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  color: 'var(--text-muted, #64748b)',
                  marginBottom: '6px',
                }}
              >
                Date of Birth (Optional)
              </label>
              <input
                id="account-edit-dob"
                type="date"
                value={editDob}
                onChange={(e) => setEditDob(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1.5px solid var(--border, #cbd5e1)',
                  fontSize: '14.5px',
                  fontWeight: 600,
                  outline: 'none',
                  boxSizing: 'border-box',
                  background: '#ffffff',
                  color: '#0f172a',
                }}
              />
            </div>

            {/* Edit Address (Optional) */}
            <div style={{ marginBottom: '18px' }}>
              <label
                htmlFor="account-edit-address"
                style={{
                  display: 'block',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  color: 'var(--text-muted, #64748b)',
                  marginBottom: '6px',
                }}
              >
                Address (Optional)
              </label>
              <textarea
                id="account-edit-address"
                rows={2}
                value={editAddress}
                onChange={(e) => setEditAddress(e.target.value)}
                placeholder="Street, area, city, pincode"
                maxLength={1000}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1.5px solid var(--border, #cbd5e1)',
                  fontSize: '14px',
                  fontWeight: 600,
                  outline: 'none',
                  boxSizing: 'border-box',
                  background: '#ffffff',
                  color: '#0f172a',
                  resize: 'vertical',
                }}
              />
            </div>

            {/* Save & Cancel Buttons */}
            <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
              <button
                type="submit"
                disabled={isSaving}
                style={{
                  flex: 1,
                  minHeight: '44px',
                  padding: '10px 16px',
                  borderRadius: '12px',
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  color: '#ffffff',
                  border: 'none',
                  fontSize: '14px',
                  fontWeight: 700,
                  cursor: isSaving ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  opacity: isSaving ? 0.75 : 1,
                  boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
                }}
              >
                <HiCheck size={17} />
                <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
              </button>

              <button
                type="button"
                onClick={handleCancelEdit}
                disabled={isSaving}
                style={{
                  minHeight: '44px',
                  padding: '10px 16px',
                  borderRadius: '12px',
                  background: '#ffffff',
                  color: 'var(--text-muted, #64748b)',
                  border: '1.5px solid var(--border, #cbd5e1)',
                  fontSize: '14px',
                  fontWeight: 700,
                  cursor: isSaving ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <HiXMark size={17} />
                <span>Cancel</span>
              </button>
            </div>
          </form>
        ) : (
          <div
            className="current-order-totals"
            style={{
              padding: '18px',
              marginBottom: '24px',
              borderRadius: '16px',
              background: 'var(--bg-card-subtle, #f8fafc)',
              border: '1px solid var(--border, #e2e8f0)',
            }}
          >
            {/* Full Name */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '10px 0',
                borderBottom: '1px solid var(--border, #e2e8f0)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <HiUser size={16} color="#64748b" />
                <span style={{ fontSize: '13.5px', color: 'var(--text-muted, #64748b)', fontWeight: 600 }}>
                  Full Name:
                </span>
              </div>
              <span style={{ fontSize: '15px', color: 'var(--text-main, #0f172a)', fontWeight: 800 }}>
                {customer.name}
              </span>
            </div>

            {/* Phone Number */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 0',
                borderBottom: '1px solid var(--border, #e2e8f0)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <HiOutlinePhone size={16} color="#10b981" />
                <span style={{ fontSize: '13.5px', color: 'var(--text-muted, #64748b)', fontWeight: 600 }}>
                  Phone Number:
                </span>
              </div>
              <span style={{ fontSize: '15px', color: 'var(--text-main, #0f172a)', fontWeight: 800, letterSpacing: '0.4px' }}>
                {customer.phone}
              </span>
            </div>

            {/* Email */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                padding: '12px 0',
                borderBottom: '1px solid var(--border, #e2e8f0)',
              }}
            >
              <span style={{ fontSize: '13.5px', color: 'var(--text-muted, #64748b)', fontWeight: 600 }}>
                Email:
              </span>
              <span style={{ fontSize: '14px', color: customer.email ? 'var(--text-main, #0f172a)' : '#94a3b8', fontWeight: 700, wordBreak: 'break-word', textAlign: 'right' }}>
                {customer.email || 'Not added'}
              </span>
            </div>

            {/* Date of Birth */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                padding: '12px 0',
                borderBottom: '1px solid var(--border, #e2e8f0)',
              }}
            >
              <span style={{ fontSize: '13.5px', color: 'var(--text-muted, #64748b)', fontWeight: 600 }}>
                Date of Birth:
              </span>
              <span style={{ fontSize: '14px', color: customer.dob ? 'var(--text-main, #0f172a)' : '#94a3b8', fontWeight: 700 }}>
                {customer.dob ? String(customer.dob).slice(0, 10) : 'Not added'}
              </span>
            </div>

            {/* Address */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '12px',
                padding: '12px 0',
                borderBottom: '1px solid var(--border, #e2e8f0)',
              }}
            >
              <span style={{ fontSize: '13.5px', color: 'var(--text-muted, #64748b)', fontWeight: 600, flexShrink: 0 }}>
                Address:
              </span>
              <span style={{ fontSize: '14px', color: customer.address ? 'var(--text-main, #0f172a)' : '#94a3b8', fontWeight: 700, textAlign: 'right', wordBreak: 'break-word' }}>
                {customer.address || 'Not added'}
              </span>
            </div>

            {/* Saved Map Location */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                padding: '12px 0',
                borderBottom: '1px solid var(--border, #e2e8f0)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <HiOutlineMapPin size={16} color={hasSavedCoords ? '#059669' : '#64748b'} />
                <span style={{ fontSize: '13.5px', color: 'var(--text-muted, #64748b)', fontWeight: 600 }}>
                  Map Location:
                </span>
              </div>
              <span
                style={{
                  fontSize: '13px',
                  color: hasSavedCoords ? '#065f46' : '#94a3b8',
                  fontWeight: 700,
                  textAlign: 'right',
                }}
              >
                {hasSavedCoords ? formatLatLng(customer.latitude, customer.longitude) : 'Not added'}
              </span>
            </div>

            {/* Ordering Mode / Table */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 0',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <HiOutlineBuildingStorefront size={16} color="#64748b" />
                <span style={{ fontSize: '13.5px', color: 'var(--text-muted, #64748b)', fontWeight: 600 }}>
                  Order Mode:
                </span>
              </div>
              <span
                style={{
                  fontSize: '14.5px',
                  color: isTakeaway ? '#059669' : 'var(--primary-hover, #047857)',
                  fontWeight: 800,
                }}
              >
                {isTakeaway ? 'Takeaway (Self-Pickup)' : `${tableNameDisplay || 'Dine-In Table'} ${tableId ? `(#${tableId})` : ''}`}
              </span>
            </div>

            {/* Add Location & Edit Profile Triggers */}
            <div
              style={{
                marginTop: '12px',
                paddingTop: '12px',
                borderTop: '1px dashed var(--border, #e2e8f0)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap',
              }}
            >
              <button
                type="button"
                id="account-add-location-btn"
                onClick={handleToggleLocationMap}
                style={{
                  background: showLocationMap ? '#0f172a' : '#ecfdf5',
                  border: `1.5px solid ${showLocationMap ? '#0f172a' : '#10b981'}`,
                  color: showLocationMap ? '#ffffff' : '#047857',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 12px',
                  borderRadius: '8px',
                }}
              >
                <HiOutlineMapPin size={16} />
                <span>
                  {showLocationMap
                    ? 'Close Map'
                    : hasSavedCoords
                      ? 'Update Location'
                      : 'Add Location'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleStartEdit}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#059669',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '4px 8px',
                  borderRadius: '6px',
                  transition: 'background 0.15s ease',
                }}
              >
                <HiPencilSquare size={16} />
                <span>Edit Profile</span>
              </button>
            </div>

            {showLocationMap && (
              <div
                style={{
                  marginTop: '16px',
                  padding: '14px',
                  borderRadius: '14px',
                  background: '#ffffff',
                  border: '1.5px solid #cbd5e1',
                }}
              >
                <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', marginBottom: '4px' }}>
                  Select Your Delivery Location
                </div>
                <div style={{ fontSize: '12.5px', color: '#64748b', marginBottom: '12px' }}>
                  Search your address or drag the marker on the map to pin your exact drop-off point.
                </div>

                <EmbeddedGoogleMap
                  mode="picker"
                  latitude={customer.latitude}
                  longitude={customer.longitude}
                  markerTitle="My Delivery Location"
                  height={300}
                  onLocationSelect={(lat, lng) => {
                    setPickedLat(lat);
                    setPickedLng(lng);
                  }}
                />

                <div style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
                  <button
                    type="button"
                    disabled={!hasPickedCoords || isSavingLocation}
                    onClick={handleSaveCustomerLocation}
                    style={{
                      flex: 1,
                      minHeight: '42px',
                      padding: '9px 14px',
                      borderRadius: '10px',
                      background: hasPickedCoords
                        ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)'
                        : '#e2e8f0',
                      color: hasPickedCoords ? '#ffffff' : '#94a3b8',
                      border: 'none',
                      fontSize: '13.5px',
                      fontWeight: 700,
                      cursor: !hasPickedCoords || isSavingLocation ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                    }}
                  >
                    <HiCheck size={17} />
                    <span>{isSavingLocation ? 'Saving...' : 'Save Location'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSavingLocation}
                    onClick={() => setShowLocationMap(false)}
                    style={{
                      minHeight: '42px',
                      padding: '9px 14px',
                      borderRadius: '10px',
                      background: '#ffffff',
                      color: '#64748b',
                      border: '1.5px solid #cbd5e1',
                      fontSize: '13.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Action Buttons: Sign Out & Continue to Menu */}
        <div
          className="account-actions-group"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            width: '100%',
            boxSizing: 'border-box',
          }}
        >
          {/* Sign Out Button */}
          <button
            type="button"
            className="account-btn account-btn-signout"
            onClick={onLogout}
            style={{
              width: '100%',
              minHeight: '48px',
              padding: '13px 20px',
              borderRadius: '14px',
              fontSize: '15px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
              color: '#ffffff',
              border: 'none',
              boxShadow: '0 4px 14px rgba(239, 68, 68, 0.3)',
              cursor: 'pointer',
              transition: 'transform 0.15s ease, box-shadow 0.15s ease',
              boxSizing: 'border-box',
            }}
          >
            <HiArrowRightOnRectangle size={20} />
            <span>Sign Out</span>
          </button>

          {/* Continue to Menu Button */}
          <button
            type="button"
            className="account-btn account-btn-menu"
            onClick={onBackToMenu}
            style={{
              width: '100%',
              minHeight: '48px',
              padding: '13px 20px',
              borderRadius: '14px',
              fontSize: '15px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              background: 'var(--bg-card-subtle, #f8fafc)',
              color: 'var(--text-main, #0f172a)',
              border: '1.5px solid var(--border, #e2e8f0)',
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
              cursor: 'pointer',
              transition: 'transform 0.15s ease, background 0.15s ease',
              boxSizing: 'border-box',
              margin: 0,
            }}
          >
            <HiOutlineSparkles size={20} color="#10b981" />
            <span>Continue to Food Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
}

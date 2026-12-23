import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FaArrowLeft,
  FaArrowsRotate,
  FaBuilding,
  FaCheck,
  FaDesktop,
  FaEye,
  FaLocationDot,
  FaMagnifyingGlass,
  FaMobileScreenButton,
  FaXmark,
} from 'react-icons/fa6';
import { SuperAdminApi } from './superAdminApi';

const STATUS_FILTERS = ['All', 'Approved', 'Pending', 'Rejected'];

function formatDateTime(value) {
  if (!value) return '—';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return String(value);
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getApprovalBadgeClass(status) {
  if (status === 'Approved') return 'sa-badge-pill sa-badge-active';
  if (status === 'Rejected') return 'sa-badge-pill sa-badge-inactive';
  return 'sa-badge-pill sa-badge-pending';
}

function getPairingBadgeStyle(status) {
  const paired = status === 'Paired';
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    padding: '3px 10px',
    borderRadius: 999,
    fontSize: 11.5,
    fontWeight: 600,
    background: paired ? 'rgba(99, 102, 241, 0.14)' : 'rgba(148, 163, 184, 0.12)',
    color: paired ? '#a5b4fc' : '#94a3b8',
    border: paired
      ? '1px solid rgba(99, 102, 241, 0.35)'
      : '1px solid rgba(148, 163, 184, 0.25)',
  };
}

export default function SuperAdminTerminalManagementPage({
  showToast,
  confirmAction,
}) {
  const [businesses, setBusinesses] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [selectedBusinessId, setSelectedBusinessId] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [statusFilter, setStatusFilter] = useState('All');
  const [actingId, setActingId] = useState(null);

  const loadBusinesses = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setRefreshing(true);
    setErrorMsg('');
    try {
      const res = await SuperAdminApi.get('/api/super-admin/terminals/businesses');
      setBusinesses(Array.isArray(res?.businesses) ? res.businesses : []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load business terminal summaries.');
    } finally {
      setLoadingList(false);
      setRefreshing(false);
    }
  }, []);

  const loadBusinessDetail = useCallback(async (businessId, filter = 'All') => {
    if (!businessId) return;
    setLoadingDetail(true);
    setErrorMsg('');
    try {
      const res = await SuperAdminApi.get(
        `/api/super-admin/terminals/${encodeURIComponent(businessId)}?status=${encodeURIComponent(filter)}`
      );
      setDetailData(res);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load terminals for this business.');
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadBusinesses({ silent: true });
  }, [loadBusinesses]);

  const filteredBusinesses = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return businesses;
    return businesses.filter(
      (b) =>
        String(b.business_name || '').toLowerCase().includes(q) ||
        String(b.business_id || '').toLowerCase().includes(q) ||
        String(b.owner_name || '').toLowerCase().includes(q)
    );
  }, [businesses, search]);

  const handleOpenBusiness = (businessId) => {
    setSelectedBusinessId(businessId);
    setStatusFilter('All');
    loadBusinessDetail(businessId, 'All');
  };

  const handleFilterChange = (nextFilter) => {
    setStatusFilter(nextFilter);
    if (selectedBusinessId) {
      loadBusinessDetail(selectedBusinessId, nextFilter);
    }
  };

  const handleBackToList = () => {
    setSelectedBusinessId(null);
    setDetailData(null);
    setErrorMsg('');
    loadBusinesses({ silent: true });
  };

  const handleApprovalAction = async (terminal, action) => {
    const isApprove = action === 'approve';
    const confirmed = await confirmAction({
      title: isApprove ? 'Approve Terminal?' : 'Reject Terminal?',
      message: isApprove
        ? `Approve "${terminal.terminal_name}" (${terminal.terminal_code}) so POS devices can log in using this terminal?`
        : `Reject "${terminal.terminal_name}" (${terminal.terminal_code})? Devices assigned to this terminal will be blocked from logging in, including Offline Mode.`,
      confirmLabel: isApprove ? 'Approve Terminal' : 'Reject Terminal',
      danger: !isApprove,
    });
    if (!confirmed) return;

    setActingId(terminal.id);
    try {
      const res = await SuperAdminApi.post(
        `/api/super-admin/terminals/${encodeURIComponent(terminal.id)}/${action}`,
        {}
      );
      showToast(
        res?.message || `Terminal ${isApprove ? 'approved' : 'rejected'} successfully.`,
        'success'
      );
      await loadBusinessDetail(selectedBusinessId, statusFilter);
    } catch (err) {
      showToast(
        err.message || `Failed to ${isApprove ? 'approve' : 'reject'} terminal.`,
        'error'
      );
    } finally {
      setActingId(null);
    }
  };

  const summaryStats = useMemo(() => {
    let total = 0;
    let approved = 0;
    let pending = 0;
    for (const b of businesses) {
      total += Number(b.total_terminals || 0);
      approved += Number(b.approved_terminals || 0);
      pending += Number(b.pending_terminals || 0);
    }
    return {
      businesses: businesses.length,
      total,
      approved,
      pending,
    };
  }, [businesses]);

  if (selectedBusinessId) {
    const biz = detailData?.business;
    const counts = detailData?.counts || { total: 0, approved: 0, pending: 0, rejected: 0 };
    const locations = Array.isArray(detailData?.locations) ? detailData.locations : [];

    return (
      <div>
        <div
          className="sa-page-title-row"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
            marginBottom: 20,
          }}
        >
          <div>
            <button
              type="button"
              className="sa-btn-refresh"
              onClick={handleBackToList}
              style={{ marginBottom: 12, display: 'inline-flex', alignItems: 'center', gap: 8 }}
            >
              <FaArrowLeft />
              <span>Back to Businesses</span>
            </button>
            <h1 className="sa-page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <FaDesktop style={{ color: 'var(--sa-primary)' }} />
              <span>{biz?.business_name || `Business ${selectedBusinessId}`}</span>
              <span
                style={{
                  fontFamily: 'var(--sa-font-mono)',
                  fontSize: 12,
                  padding: '3px 9px',
                  borderRadius: 6,
                  background: 'rgba(16, 185, 129, 0.12)',
                  color: 'var(--sa-primary)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                }}
              >
                ID: {biz?.business_id || selectedBusinessId}
              </span>
            </h1>
            <p className="sa-page-subtitle">
              Manage terminal device pairing and Super Admin approvals across all locations.
            </p>
          </div>
          <button
            type="button"
            className="sa-btn-refresh"
            disabled={loadingDetail}
            onClick={() => loadBusinessDetail(selectedBusinessId, statusFilter)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            <FaArrowsRotate />
            <span>{loadingDetail ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>

        {/* Summary pills + Status filter */}
        <div className="sa-table-card" style={{ marginBottom: 20 }}>
          <div
            className="sa-table-toolbar"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {STATUS_FILTERS.map((filter) => {
                const isActive = statusFilter === filter;
                const count =
                  filter === 'All'
                    ? counts.total
                    : filter === 'Approved'
                      ? counts.approved
                      : filter === 'Pending'
                        ? counts.pending
                        : counts.rejected;
                return (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => handleFilterChange(filter)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '8px 14px',
                      borderRadius: 999,
                      border: isActive
                        ? '1px solid var(--sa-primary)'
                        : '1px solid var(--sa-border-color)',
                      background: isActive ? 'rgba(16, 185, 129, 0.16)' : 'var(--sa-bg-input)',
                      color: isActive ? '#34d399' : 'var(--sa-text-muted)',
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <span>{filter}</span>
                    <span
                      style={{
                        fontSize: 11,
                        padding: '1px 7px',
                        borderRadius: 999,
                        background: isActive ? 'rgba(16, 185, 129, 0.25)' : 'rgba(148, 163, 184, 0.14)',
                        color: isActive ? '#ecfdf5' : '#cbd5e1',
                      }}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--sa-text-muted)' }}>
              First 2 terminals per business are auto-approved; 3rd onwards require approval.
            </div>
          </div>
        </div>

        {errorMsg ? (
          <div
            className="sa-table-card"
            style={{ padding: 18, marginBottom: 18, borderColor: 'rgba(239, 68, 68, 0.4)', color: '#fca5a5' }}
          >
            {errorMsg}
          </div>
        ) : null}

        {loadingDetail && !detailData ? (
          <div className="sa-table-card" style={{ padding: 48, textAlign: 'center', color: 'var(--sa-text-muted)' }}>
            Loading terminals grouped by location...
          </div>
        ) : locations.length === 0 ? (
          <div className="sa-table-card sa-empty-state">
            <FaLocationDot style={{ fontSize: 28, marginBottom: 10, opacity: 0.5 }} />
            <div>No locations found for this business.</div>
          </div>
        ) : (
          locations.map((loc) => (
            <div key={loc.location_id} className="sa-table-card" style={{ marginBottom: 18 }}>
              <div
                className="sa-table-toolbar"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}
              >
                <div className="sa-table-heading" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <FaLocationDot style={{ color: 'var(--sa-primary)' }} />
                  <span>{loc.location_name}</span>
                  {loc.location_code ? (
                    <span className="sa-stat-pill" style={{ fontFamily: 'var(--sa-font-mono)' }}>
                      {loc.location_code}
                    </span>
                  ) : null}
                  {loc.is_default ? (
                    <span className="sa-badge-pill sa-badge-active" style={{ fontSize: 10.5 }}>
                      Default
                    </span>
                  ) : null}
                </div>
                <span className="sa-stat-pill">
                  {loc.terminals.length} {loc.terminals.length === 1 ? 'Terminal' : 'Terminals'}
                </span>
              </div>

              {loc.terminals.length === 0 ? (
                <div style={{ padding: '24px 20px', color: 'var(--sa-text-muted)', fontSize: 13 }}>
                  No {statusFilter === 'All' ? '' : `${statusFilter.toLowerCase()} `}terminals registered in this location.
                </div>
              ) : (
                <div className="sa-table-responsive">
                  <table className="sa-table">
                    <thead>
                      <tr>
                        <th>Terminal Name</th>
                        <th>Device Name</th>
                        <th>Device ID</th>
                        <th>Pairing Status</th>
                        <th>Approval Status</th>
                        <th>Approved By / At</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loc.terminals.map((term) => {
                        const isPending = term.approval_status === 'Pending';
                        const isRejected = term.approval_status === 'Rejected';
                        const isBusy = actingId === term.id;
                        return (
                          <tr key={term.id}>
                            <td>
                              <div style={{ fontWeight: 600, color: 'var(--sa-text-main)' }}>
                                {term.terminal_name}
                              </div>
                              <div
                                style={{
                                  fontSize: 11.5,
                                  color: 'var(--sa-text-muted)',
                                  marginTop: 2,
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 6,
                                }}
                              >
                                <span style={{ fontFamily: 'var(--sa-font-mono)' }}>
                                  {term.terminal_code}
                                </span>
                                <span>•</span>
                                <span>{term.terminal_type}</span>
                                {term.status !== 'Active' ? (
                                  <>
                                    <span>•</span>
                                    <span style={{ color: '#f87171' }}>{term.status}</span>
                                  </>
                                ) : null}
                              </div>
                            </td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                                {term.device_name ? (
                                  <>
                                    <FaMobileScreenButton style={{ color: '#818cf8', fontSize: 13 }} />
                                    <span>{term.device_name}</span>
                                  </>
                                ) : (
                                  <span style={{ color: 'var(--sa-text-dark)' }}>Not Paired</span>
                                )}
                              </div>
                            </td>
                            <td>
                              {term.device_id ? (
                                <span
                                  style={{
                                    fontFamily: 'var(--sa-font-mono)',
                                    fontSize: 11.5,
                                    color: '#cbd5e1',
                                    wordBreak: 'break-all',
                                  }}
                                >
                                  {term.device_id}
                                </span>
                              ) : (
                                <span style={{ color: 'var(--sa-text-dark)' }}>—</span>
                              )}
                            </td>
                            <td>
                              <span style={getPairingBadgeStyle(term.pairing_status)}>
                                {term.pairing_status || 'Unpaired'}
                              </span>
                              {term.paired_at ? (
                                <div style={{ fontSize: 11, color: 'var(--sa-text-dark)', marginTop: 4 }}>
                                  {formatDateTime(term.paired_at)}
                                </div>
                              ) : null}
                            </td>
                            <td>
                              <span className={getApprovalBadgeClass(term.approval_status)}>
                                {term.approval_status || 'Approved'}
                              </span>
                            </td>
                            <td>
                              <div style={{ fontSize: 12.5, color: 'var(--sa-text-main)' }}>
                                {term.approved_by_name || (term.approval_status === 'Approved' ? 'Auto-Approved' : '—')}
                              </div>
                              <div style={{ fontSize: 11, color: 'var(--sa-text-muted)', marginTop: 2 }}>
                                {formatDateTime(term.approved_at)}
                              </div>
                            </td>
                            <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                              <div style={{ display: 'inline-flex', gap: 8 }}>
                                {isPending || isRejected ? (
                                  <button
                                    type="button"
                                    className="sa-btn-action sa-btn-action-activate"
                                    disabled={isBusy}
                                    onClick={() => handleApprovalAction(term, 'approve')}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                                  >
                                    <FaCheck />
                                    <span>{isBusy ? 'Saving...' : 'Approve'}</span>
                                  </button>
                                ) : null}
                                {isPending || term.approval_status === 'Approved' ? (
                                  <button
                                    type="button"
                                    className="sa-btn-action sa-btn-action-deactivate"
                                    disabled={isBusy}
                                    onClick={() => handleApprovalAction(term, 'reject')}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                                  >
                                    <FaXmark />
                                    <span>Reject</span>
                                  </button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    );
  }

  return (
    <div>
      <div
        className="sa-page-title-row"
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
          marginBottom: 20,
        }}
      >
        <div>
          <h1 className="sa-page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FaDesktop style={{ color: 'var(--sa-primary)' }} />
            <span>Terminal Management</span>
          </h1>
          <p className="sa-page-subtitle">
            Review business-level terminal registrations, device pairings, and approval requests across all locations.
          </p>
        </div>
        <button
          type="button"
          className="sa-btn-refresh"
          disabled={refreshing}
          onClick={() => loadBusinesses()}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
        >
          <FaArrowsRotate />
          <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>

      {/* Overview KPI strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 14,
          marginBottom: 20,
        }}
      >
        {[
          { label: 'Businesses', value: summaryStats.businesses, color: '#38bdf8' },
          { label: 'Total Terminals', value: summaryStats.total, color: '#f8fafc' },
          { label: 'Approved Terminals', value: summaryStats.approved, color: '#34d399' },
          { label: 'Pending Approval', value: summaryStats.pending, color: '#fbbf24' },
        ].map((kpi) => (
          <div key={kpi.label} className="sa-table-card" style={{ padding: '16px 20px' }}>
            <div style={{ fontSize: 12, color: 'var(--sa-text-muted)', marginBottom: 6 }}>
              {kpi.label}
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color: kpi.color }}>
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {errorMsg ? (
        <div
          className="sa-table-card"
          style={{ padding: 18, marginBottom: 18, borderColor: 'rgba(239, 68, 68, 0.4)', color: '#fca5a5' }}
        >
          {errorMsg}
        </div>
      ) : null}

      <div className="sa-table-card">
        <div className="sa-table-toolbar">
          <div className="sa-table-heading" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FaBuilding style={{ color: 'var(--sa-primary)' }} />
            <span>Registered Businesses</span>
            <span className="sa-stat-pill">{filteredBusinesses.length}</span>
          </div>
          <div className="sa-table-actions">
            <div className="sa-search-input-box">
              <FaMagnifyingGlass className="sa-search-icon" />
              <input
                type="text"
                className="sa-search-input"
                placeholder="Search business name or ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        {loadingList ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--sa-text-muted)' }}>
            Loading business terminal directory...
          </div>
        ) : filteredBusinesses.length === 0 ? (
          <div className="sa-empty-state">
            <FaDesktop style={{ fontSize: 28, marginBottom: 10, opacity: 0.5 }} />
            <div>No matching businesses found.</div>
          </div>
        ) : (
          <div className="sa-table-responsive">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Business Name</th>
                  <th>Locations</th>
                  <th>Total Terminals</th>
                  <th>Approved</th>
                  <th>Pending</th>
                  <th>Approved By</th>
                  <th>Approved At</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredBusinesses.map((biz) => (
                  <tr key={biz.business_id}>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--sa-text-main)' }}>
                        {biz.business_name}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--sa-text-muted)', marginTop: 2 }}>
                        ID: <span style={{ fontFamily: 'var(--sa-font-mono)' }}>{biz.business_id}</span>
                        {biz.owner_name ? ` • ${biz.owner_name}` : ''}
                      </div>
                    </td>
                    <td>{biz.location_count}</td>
                    <td style={{ fontWeight: 700 }}>{biz.total_terminals}</td>
                    <td>
                      <span className="sa-badge-pill sa-badge-active">
                        {biz.approved_terminals}
                      </span>
                    </td>
                    <td>
                      {biz.pending_terminals > 0 ? (
                        <span className="sa-badge-pill sa-badge-pending">
                          {biz.pending_terminals}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--sa-text-dark)' }}>0</span>
                      )}
                    </td>
                    <td>{biz.approved_by_name || '—'}</td>
                    <td style={{ fontSize: 12.5, color: 'var(--sa-text-muted)' }}>
                      {formatDateTime(biz.approved_at)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="sa-btn-view-details"
                        onClick={() => handleOpenBusiness(biz.business_id)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      >
                        <FaEye />
                        <span>Manage Terminals</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

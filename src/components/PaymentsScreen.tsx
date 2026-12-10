import React, { useEffect, useState } from 'react';
import {
  formatInr,
  OrderRecord,
  PaymentVerificationStatus,
  SellerPayoutConfig,
} from '../data/events';

export type SellerAuthMode = 'needs_setup' | 'locked' | 'env_configured';

interface PaymentsScreenProps {
  sellerToken: string | null;
  authMode: SellerAuthMode;
  payoutConfig: SellerPayoutConfig;
  onAuthenticated: (token: string, nextMode: SellerAuthMode) => void;
  onLock: () => void;
  onOpenPayoutSettings: () => void;
  onOrdersSynced?: (orders: OrderRecord[]) => void;
}

type StatusFilter = 'all' | 'pending_verification' | 'verified' | 'box_office' | 'rejected';

const FILTER_TABS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'All Payments' },
  { id: 'pending_verification', label: 'Pending UTR' },
  { id: 'verified', label: 'Verified' },
  { id: 'box_office', label: 'Box Office' },
  { id: 'rejected', label: 'Rejected' },
];

function statusLabelAndTone(status?: PaymentVerificationStatus): {
  label: string;
  icon: string;
  toneClass: string;
} {
  switch (status) {
    case 'verified':
      return { label: 'Verified', icon: 'check_circle', toneClass: 'text-success' };
    case 'pending_verification':
      return { label: 'Pending UTR Check', icon: 'schedule', toneClass: 'text-secondary' };
    case 'box_office':
      return { label: 'Pay at Door', icon: 'storefront', toneClass: 'text-tertiary' };
    case 'rejected':
      return { label: 'Rejected', icon: 'cancel', toneClass: 'text-danger' };
    case 'demo':
      return { label: 'Demo Test', icon: 'science', toneClass: 'text-ink-2' };
    default:
      return { label: 'Recorded', icon: 'receipt_long', toneClass: 'text-ink-2' };
  }
}

export const PaymentsScreen: React.FC<PaymentsScreenProps> = ({
  sellerToken,
  authMode,
  payoutConfig,
  onAuthenticated,
  onLock,
  onOpenPayoutSettings,
  onOrdersSynced,
}) => {
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [updatingOrder, setUpdatingOrder] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedUtr, setCopiedUtr] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  const fetchPayments = async (token: string) => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetch('/api/seller/payments', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { orders?: OrderRecord[]; error?: string };
      if (res.status === 401) {
        onLock();
        setAuthError(data.error || 'Session expired. Please enter your seller passcode.');
        return;
      }
      if (!res.ok || !Array.isArray(data.orders)) {
        setLoadError(data.error || 'Could not load server payment history.');
        return;
      }
      setOrders(data.orders);
      onOrdersSynced?.(data.orders);
    } catch {
      setLoadError('Network error loading payment history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (sellerToken) {
      fetchPayments(sellerToken);
    }
  }, [sellerToken]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    if (authMode === 'needs_setup') {
      if (passcode.trim().length < 6) {
        setAuthError('Passcode must be at least 6 characters.');
        return;
      }
      if (passcode !== confirmPasscode) {
        setAuthError('Passcodes do not match.');
        return;
      }
    } else if (!passcode.trim()) {
      setAuthError('Enter your seller passcode to view customer payments.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const endpoint =
        authMode === 'needs_setup' ? '/api/seller/claim-passcode' : '/api/seller/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = (await res.json()) as {
        token?: string;
        authMode?: SellerAuthMode;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Could not unlock seller payments.');
        return;
      }
      setPasscode('');
      setConfirmPasscode('');
      onAuthenticated(data.token, data.authMode ?? 'locked');
    } catch {
      setAuthError('Network error connecting to server.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleUpdateStatus = async (
    orderNumber: string,
    nextStatus: 'pending_verification' | 'verified' | 'rejected'
  ) => {
    if (!sellerToken) return;
    setUpdatingOrder(orderNumber);
    setLoadError('');
    try {
      const res = await fetch(`/api/seller/payments/${encodeURIComponent(orderNumber)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sellerToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json()) as { order?: OrderRecord; error?: string };
      if (res.status === 401) {
        onLock();
        setAuthError(data.error || 'Session expired. Please unlock again.');
        return;
      }
      if (!res.ok || !data.order) {
        setLoadError(data.error || 'Could not update payment status.');
        return;
      }
      setOrders((prev) =>
        prev.map((o) => (o.orderNumber === orderNumber ? data.order! : o))
      );
    } catch {
      setLoadError('Network error updating verification status.');
    } finally {
      setUpdatingOrder(null);
    }
  };

  const handleCopyUtr = (utr: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(utr).catch(() => {});
    }
    setCopiedUtr(utr);
    setTimeout(() => setCopiedUtr(null), 1600);
  };

  const handleDeleteOrder = async (orderNumber: string) => {
    if (!sellerToken) return;
    setUpdatingOrder(orderNumber);
    setLoadError('');
    try {
      const res = await fetch(`/api/seller/payments/${encodeURIComponent(orderNumber)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${sellerToken}` },
      });
      const data = (await res.json()) as { orders?: OrderRecord[]; error?: string };
      if (res.status === 401) {
        onLock();
        setAuthError(data.error || 'Session expired. Please unlock again.');
        return;
      }
      if (!res.ok || !Array.isArray(data.orders)) {
        setLoadError(data.error || 'Could not remove order.');
        return;
      }
      setOrders(data.orders);
      onOrdersSynced?.(data.orders);
    } catch {
      setLoadError('Network error deleting order.');
    } finally {
      setUpdatingOrder(null);
    }
  };

  const handleClearAll = async () => {
    if (!sellerToken) return;
    setClearingAll(true);
    setLoadError('');
    try {
      const res = await fetch('/api/seller/payments', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${sellerToken}` },
      });
      const data = (await res.json()) as { orders?: OrderRecord[]; error?: string };
      if (res.status === 401) {
        onLock();
        setAuthError(data.error || 'Session expired. Please unlock again.');
        return;
      }
      if (!res.ok) {
        setLoadError(data.error || 'Could not clear payment ledger.');
        return;
      }
      setOrders([]);
      onOrdersSynced?.([]);
      setConfirmClearAll(false);
    } catch {
      setLoadError('Network error clearing payment ledger.');
    } finally {
      setClearingAll(false);
    }
  };

  if (!sellerToken) {
    const isSetup = authMode === 'needs_setup';
    return (
      <div className="p-4 sm:p-8 max-w-2xl w-full mx-auto flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-display-md text-ink">
            {isSetup ? 'Set Seller Passcode' : 'Seller Payment History'}
          </h1>
          <p className="font-body text-body-md text-ink-2">
            {isSetup
              ? 'Protect your customer order ledger, PhonePe UTR records, and payout UPI ID with a seller passcode before customers pay.'
              : 'Enter your seller passcode to view incoming PhonePe UTR payments across all customer devices and verify transfers.'}
          </p>
        </header>

        <section className="rounded-lg bg-surface border border-line p-6 flex flex-col gap-5">
          <form onSubmit={handleAuthSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="seller-passcode" className="font-label text-label-md text-ink-2">
                {isSetup ? 'Choose Seller Passcode (min 6 characters)' : 'Seller Passcode'}
              </label>
              <input
                id="seller-passcode"
                type="password"
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter passcode"
                className="w-full rounded bg-surface-2 border border-line px-3.5 py-2.5 font-body text-body-md text-ink placeholder:text-ink-2 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </div>

            {isSetup && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="seller-passcode-confirm"
                  className="font-label text-label-md text-ink-2"
                >
                  Confirm Seller Passcode
                </label>
                <input
                  id="seller-passcode-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  placeholder="Re-enter passcode"
                  className="w-full rounded bg-surface-2 border border-line px-3.5 py-2.5 font-body text-body-md text-ink placeholder:text-ink-2 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>
            )}

            {authError && (
              <p role="alert" className="font-body text-body-sm text-danger">
                {authError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={authSubmitting}
                className="px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90 transition-opacity disabled:opacity-60 whitespace-nowrap"
              >
                {authSubmitting
                  ? 'Verifying...'
                  : isSetup
                  ? 'Create Passcode & Open Payments'
                  : 'Unlock Payments'}
              </button>
            </div>
          </form>
        </section>
      </div>
    );
  }

  const verifiedRevenue = orders
    .filter((o) => o.verificationStatus === 'verified')
    .reduce((sum, o) => sum + o.total, 0);
  const pendingCount = orders.filter(
    (o) => o.verificationStatus === 'pending_verification'
  ).length;
  const pendingVolume = orders
    .filter((o) => o.verificationStatus === 'pending_verification')
    .reduce((sum, o) => sum + o.total, 0);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredOrders = orders.filter((o) => {
    if (statusFilter !== 'all' && o.verificationStatus !== statusFilter) {
      return false;
    }
    if (!normalizedQuery) return true;
    const itemText = o.items.map((i) => `${i.eventTitle} ${i.tierName}`).join(' ').toLowerCase();
    return (
      o.orderNumber.toLowerCase().includes(normalizedQuery) ||
      (o.utrRef ?? '').toLowerCase().includes(normalizedQuery) ||
      (o.attendeeName ?? '').toLowerCase().includes(normalizedQuery) ||
      (o.attendeeEmail ?? '').toLowerCase().includes(normalizedQuery) ||
      o.paymentMethod.toLowerCase().includes(normalizedQuery) ||
      itemText.includes(normalizedQuery)
    );
  });

  const isPlaceholderUpi =
    payoutConfig.provider === 'PhonePe / UPI' &&
    payoutConfig.handleOrUrl.trim().toLowerCase() === 'ticketwave@ybl';

  return (
    <div className="p-4 sm:p-8 max-w-6xl w-full mx-auto flex flex-col gap-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-display-md text-ink">Payments &amp; Orders</h1>
          <p className="font-body text-body-md text-ink-2">
            Server-recorded India orders across all buyer devices. Match each 12-digit PhonePe UTR against your PhonePe History, then mark Verified.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {orders.length > 0 && !confirmClearAll && (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="px-3.5 py-2 rounded bg-surface border border-line text-ink-2 hover:text-danger font-label text-label-md hover:bg-surface-2 transition-colors whitespace-nowrap"
            >
              Clear All
            </button>
          )}
          {confirmClearAll && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={clearingAll}
                onClick={handleClearAll}
                className="px-3.5 py-2 rounded bg-danger text-on-danger font-label text-label-md hover:opacity-90 transition-opacity disabled:opacity-60 whitespace-nowrap"
              >
                {clearingAll ? 'Clearing...' : 'Confirm Clear All'}
              </button>
              <button
                type="button"
                disabled={clearingAll}
                onClick={() => setConfirmClearAll(false)}
                className="px-3 py-2 rounded bg-surface border border-line text-ink-2 font-label text-label-md hover:text-ink whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => fetchPayments(sellerToken)}
            disabled={loading}
            className="px-3.5 py-2 rounded bg-surface border border-line text-ink font-label text-label-md hover:bg-surface-2 transition-colors whitespace-nowrap"
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={onLock}
            className="px-3.5 py-2 rounded bg-surface border border-line text-ink-2 font-label text-label-md hover:text-ink hover:bg-surface-2 transition-colors whitespace-nowrap"
          >
            Lock
          </button>
        </div>
      </header>

      {isPlaceholderUpi && (
        <section className="rounded-lg bg-surface border border-secondary/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="font-body text-body-sm text-ink">
            Active checkout UPI ID is still set to <span className="font-mono text-ink">ticketwave@ybl</span>. Update it with your real PhonePe UPI ID so customer scans go to your account.
          </p>
          <button
            type="button"
            onClick={onOpenPayoutSettings}
            className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90 transition-opacity shrink-0 whitespace-nowrap"
          >
            Set My PhonePe UPI ID
          </button>
        </section>
      )}

      {/* Summary KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-lg bg-surface border border-line p-5 flex flex-col gap-1">
          <span className="font-label text-label-sm text-ink-2">Verified Revenue</span>
          <span className="font-headline text-headline-lg text-ink tabular-nums">
            {formatInr(verifiedRevenue, true)}
          </span>
        </div>
        <div className="rounded-lg bg-surface border border-line p-5 flex flex-col gap-1">
          <span className="font-label text-label-sm text-ink-2">Pending UTR Verification</span>
          <span className="font-headline text-headline-lg text-secondary tabular-nums">
            {pendingCount} · {formatInr(pendingVolume, true)}
          </span>
        </div>
        <div className="rounded-lg bg-surface border border-line p-5 flex flex-col gap-1">
          <span className="font-label text-label-sm text-ink-2">Total Recorded Orders</span>
          <span className="font-headline text-headline-lg text-ink tabular-nums">
            {orders.length}
          </span>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-surface border border-line">
          {FILTER_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded font-label text-label-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'text-ink-2 hover:text-ink hover:bg-surface-2'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search UTR, order #, buyer, or event"
          aria-label="Search payment records"
          className="w-full md:w-80 rounded bg-surface border border-line px-3.5 py-2 font-body text-body-md text-ink placeholder:text-ink-2 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
        />
      </section>

      {loadError && (
        <p role="alert" className="font-body text-body-sm text-danger">
          {loadError}
        </p>
      )}

      {/* Orders Ledger */}
      <section className="rounded-lg bg-surface border border-line overflow-hidden">
        {loading && orders.length === 0 ? (
          <div className="p-8 text-center font-body text-body-md text-ink-2">
            Loading payment records...
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-10 text-center flex flex-col items-center gap-2">
            <span className="material-symbols-outlined text-[36px] text-ink-2" aria-hidden="true">
              receipt_long
            </span>
            <p className="font-title text-title-md text-ink">No matching payments found</p>
            <p className="font-body text-body-sm text-ink-2">
              {orders.length === 0
                ? 'Customer orders placed via PhonePe / UPI, Stripe, or Box Office will appear here automatically.'
                : 'Try clearing the search query or switching the status filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-line text-ink-2 font-label text-label-sm">
                  <th className="py-3 px-4 font-medium">Order</th>
                  <th className="py-3 px-4 font-medium">Buyer</th>
                  <th className="py-3 px-4 font-medium">Tickets</th>
                  <th className="py-3 px-4 font-medium">Payment &amp; UTR</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredOrders.map((order) => {
                  const statusMeta = statusLabelAndTone(order.verificationStatus);
                  const isBusy = updatingOrder === order.orderNumber;
                  return (
                    <tr
                      key={order.orderNumber}
                      className="hover:bg-surface-2/60 transition-colors align-top"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-title text-title-sm text-ink tabular-nums block">
                          #{order.orderNumber}
                        </span>
                        <span className="font-body text-body-sm text-ink-2 tabular-nums">
                          {order.date}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="font-body text-body-md text-ink block">
                          {order.attendeeName || 'Guest'}
                        </span>
                        {order.attendeeEmail && (
                          <span className="font-body text-body-sm text-ink-2 block">
                            {order.attendeeEmail}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-0.5">
                          {order.items.map((item, idx) => (
                            <span key={idx} className="font-body text-body-sm text-ink">
                              {item.eventTitle} · {item.tierName} &times; {item.quantity}
                            </span>
                          ))}
                          <span className="font-body text-body-sm text-ink-2">
                            {order.deliveryMethod}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="font-body text-body-sm text-ink block">
                          {order.paymentMethod}
                        </span>
                        {order.utrRef && (
                          <button
                            type="button"
                            onClick={() => handleCopyUtr(order.utrRef!)}
                            className="mt-1 inline-flex items-center gap-1 font-mono text-label-sm text-primary hover:underline tabular-nums"
                          >
                            <span>UTR {order.utrRef}</span>
                            <span className="font-body text-ink-2">
                              {copiedUtr === order.utrRef ? '(Copied)' : '(Copy)'}
                            </span>
                          </button>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <span className="font-title text-title-sm text-ink tabular-nums">
                          {formatInr(order.total, true)}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 font-label text-label-md ${statusMeta.toneClass}`}
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            {statusMeta.icon}
                          </span>
                          <span>{statusMeta.label}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {order.verificationStatus !== 'verified' &&
                            order.verificationStatus !== 'demo' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleUpdateStatus(order.orderNumber, 'verified')
                                }
                                className="px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-90 transition-opacity disabled:opacity-50"
                              >
                                {isBusy ? 'Saving...' : 'Verify Paid'}
                              </button>
                            )}
                          {order.verificationStatus === 'pending_verification' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleUpdateStatus(order.orderNumber, 'rejected')
                              }
                              className="px-3 py-1.5 rounded bg-surface-2 border border-line text-ink-2 hover:text-danger font-label text-label-sm transition-colors disabled:opacity-50"
                            >
                              Reject
                            </button>
                          )}
                          {(order.verificationStatus === 'verified' ||
                            order.verificationStatus === 'rejected') && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleUpdateStatus(order.orderNumber, 'pending_verification')
                              }
                              className="px-3 py-1.5 rounded bg-surface-2 border border-line text-ink-2 hover:text-ink font-label text-label-sm transition-colors disabled:opacity-50"
                            >
                              Mark Pending
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteOrder(order.orderNumber)}
                            aria-label={`Delete order ${order.orderNumber}`}
                            className="px-2.5 py-1.5 rounded bg-surface-2 border border-line text-ink-2 hover:text-danger font-label text-label-sm transition-colors disabled:opacity-50"
                          >
                            Delete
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
    </div>
  );
};

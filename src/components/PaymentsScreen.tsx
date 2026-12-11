import type { User } from 'firebase/auth';
import React, { useEffect, useState } from 'react';
import {
  formatInr,
  PaymentVerificationStatus,
  SellerPayoutConfig,
} from '../data/events';
import { ADMIN_EMAIL } from '../firebase';
import {
  clearAllOrdersInFirestore,
  deleteOrderInFirestore,
  fetchAllOrdersForAdmin,
  type FirestoreOrderDoc,
  formatReadableFirestoreError,
  updateOrderStatusInFirestore,
} from '../services/firestoreStore';

interface PaymentsScreenProps {
  firebaseUser: User | null;
  authReady: boolean;
  isAdminSignedIn: boolean;
  payoutConfig: SellerPayoutConfig;
  onGoogleSignIn: () => Promise<User | null>;
  onGoogleSignOut: () => Promise<void>;
  onOpenPayoutSettings: () => void;
  onOrdersSynced?: (orders: FirestoreOrderDoc[]) => void;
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
  firebaseUser,
  authReady,
  isAdminSignedIn,
  payoutConfig,
  onGoogleSignIn,
  onGoogleSignOut,
  onOpenPayoutSettings,
  onOrdersSynced,
}) => {
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [orders, setOrders] = useState<FirestoreOrderDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [updatingOrder, setUpdatingOrder] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedUtr, setCopiedUtr] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  const fetchPayments = async () => {
    if (!authReady || !isAdminSignedIn) return;
    setLoading(true);
    setLoadError('');
    try {
      const list = await fetchAllOrdersForAdmin();
      setOrders(list);
      onOrdersSynced?.(list);
    } catch (err) {
      setLoadError(formatReadableFirestoreError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authReady && isAdminSignedIn) {
      void fetchPayments();
    } else {
      setOrders([]);
    }
  }, [authReady, isAdminSignedIn]);

  const handleSignInClick = async () => {
    setAuthError('');
    setAuthBusy(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In did not complete.';
      if (msg.includes('auth/unauthorized-domain')) {
        setAuthError(
          `Add "${window.location.hostname}" to Firebase Console → Authentication → Settings → Authorized domains, then retry.`
        );
      } else {
        setAuthError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUpdateStatus = async (
    orderNumber: string,
    nextStatus: 'pending_verification' | 'verified' | 'rejected'
  ) => {
    if (!isAdminSignedIn) return;
    setUpdatingOrder(orderNumber);
    setLoadError('');
    try {
      await updateOrderStatusInFirestore(orderNumber, nextStatus);
      setOrders((prev) => {
        const next = prev.map((o) =>
          o.orderNumber === orderNumber ? { ...o, verificationStatus: nextStatus } : o
        );
        onOrdersSynced?.(next);
        return next;
      });
    } catch (err) {
      setLoadError(formatReadableFirestoreError(err));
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

  const handleDeleteOrder = async (order: FirestoreOrderDoc) => {
    if (!isAdminSignedIn) return;
    setUpdatingOrder(order.orderNumber);
    setLoadError('');
    try {
      await deleteOrderInFirestore(order);
      setOrders((prev) => {
        const next = prev.filter((o) => o.orderNumber !== order.orderNumber);
        onOrdersSynced?.(next);
        return next;
      });
    } catch (err) {
      setLoadError(formatReadableFirestoreError(err));
    } finally {
      setUpdatingOrder(null);
    }
  };

  const handleClearAll = async () => {
    if (!isAdminSignedIn || orders.length === 0) return;
    setClearingAll(true);
    setLoadError('');
    try {
      await clearAllOrdersInFirestore(orders);
      setOrders([]);
      onOrdersSynced?.([]);
      setConfirmClearAll(false);
    } catch (err) {
      setLoadError(formatReadableFirestoreError(err));
    } finally {
      setClearingAll(false);
    }
  };

  if (!authReady) {
    return (
      <div className="p-4 sm:p-8 max-w-2xl w-full mx-auto">
        <section className="rounded-lg bg-surface border border-line p-6 font-body text-body-md text-ink-2">
          Connecting to Firebase...
        </section>
      </div>
    );
  }

  if (!isAdminSignedIn) {
    const signedInAsNonAdmin = Boolean(firebaseUser);
    return (
      <div className="p-4 sm:p-8 max-w-2xl w-full mx-auto flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-display-md text-ink">Seller Payment History</h1>
          <p className="font-body text-body-md text-ink-2">
            Sign in with the verified store owner Google account ({ADMIN_EMAIL}) to view incoming PhonePe UTR payments across all customer devices and verify transfers.
          </p>
        </header>

        <section className="rounded-lg bg-surface border border-line p-6 flex flex-col gap-4">
          {signedInAsNonAdmin && (
            <p className="font-body text-body-sm text-secondary">
              Currently signed in as <strong className="text-ink">{firebaseUser?.email}</strong>. Only the store owner account can unlock the full seller ledger.
            </p>
          )}

          {authError && (
            <p role="alert" className="font-body text-body-sm text-danger">
              {authError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={authBusy}
              onClick={handleSignInClick}
              className="px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90 transition-opacity disabled:opacity-60 whitespace-nowrap"
            >
              {authBusy
                ? 'Opening Google Sign-In...'
                : signedInAsNonAdmin
                ? 'Switch to Store Owner Google Account'
                : 'Sign in with Google (Store Owner)'}
            </button>
            {signedInAsNonAdmin && (
              <button
                type="button"
                onClick={() => void onGoogleSignOut()}
                className="px-4 py-2.5 rounded bg-surface-2 border border-line text-ink-2 hover:text-ink font-label text-label-md transition-colors whitespace-nowrap"
              >
                Sign Out
              </button>
            )}
          </div>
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
            Cloud-persisted India orders stored in Firebase Firestore. Match each 12-digit PhonePe UTR against your PhonePe History, then mark Verified.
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
            onClick={() => void fetchPayments()}
            disabled={loading}
            className="px-3.5 py-2 rounded bg-surface border border-line text-ink font-label text-label-md hover:bg-surface-2 transition-colors whitespace-nowrap"
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={() => void onGoogleSignOut()}
            className="px-3.5 py-2 rounded bg-surface border border-line text-ink-2 font-label text-label-md hover:text-ink hover:bg-surface-2 transition-colors whitespace-nowrap"
          >
            Sign Out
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
            Loading payment records from Firestore...
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-10 text-center flex flex-col items-center gap-2">
            <span className="material-symbols-outlined text-[36px] text-ink-2" aria-hidden="true">
              receipt_long
            </span>
            <p className="font-title text-title-md text-ink">No matching payments found</p>
            <p className="font-body text-body-sm text-ink-2">
              {orders.length === 0
                ? 'Customer orders placed via PhonePe / UPI, Demo, or Box Office will persist here permanently.'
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
                            onClick={() => handleDeleteOrder(order)}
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

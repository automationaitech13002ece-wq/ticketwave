import type { User } from 'firebase/auth';
import React, { useEffect, useState } from 'react';
import {
  DirectPayProvider,
  formatInr,
  HeldTicket,
  JORDAN_AVATAR,
  OrderRecord,
  PaymentVerificationStatus,
  SAVED_ARTISTS,
  SellerPayoutConfig,
} from '../data/events';
import { ADMIN_EMAIL } from '../firebase';
import {
  formatReadableFirestoreError,
  resetPayoutSettingsInFirestore,
  savePayoutSettingsToFirestore,
} from '../services/firestoreStore';
import { MediaImage } from './MediaImage';

interface ProfileScreenProps {
  userCity: string;
  onUpdateCity: (city: string) => void;
  firebaseUser: User | null;
  isAdminSignedIn: boolean;
  onGoogleSignIn: () => Promise<User | null>;
  onGoogleSignOut: () => Promise<void>;
  payoutConfig: SellerPayoutConfig;
  onUpdatePayoutConfig: (config: SellerPayoutConfig) => void;
  onOpenPayments: () => void;
  heldTickets: HeldTicket[];
  savedArtistIds: string[];
  orders: OrderRecord[];
  onClearLocalOrders: () => void;
  onToggleSaveArtist: (artistId: string) => void;
  onSelectEvent: (eventId: string) => void;
  onViewSchedule: () => void;
}

const INDIA_HUBS = ['Mumbai, MH', 'Bengaluru, KA', 'New Delhi, DL', 'Pune, MH', 'Goa, GA'];
const PAYOUT_PROVIDERS: DirectPayProvider[] = ['PhonePe / UPI', 'PayPal.me', 'Payment Link'];

function renderOrderStatusText(status?: PaymentVerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'Verified';
    case 'pending_verification':
      return 'Pending UTR Check';
    case 'box_office':
      return 'Pay at Door';
    case 'rejected':
      return 'Rejected';
    case 'demo':
      return 'Demo Test';
    default:
      return '';
  }
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  userCity,
  onUpdateCity,
  firebaseUser,
  isAdminSignedIn,
  onGoogleSignIn,
  onGoogleSignOut,
  payoutConfig,
  onUpdatePayoutConfig,
  onOpenPayments,
  heldTickets,
  savedArtistIds,
  orders,
  onClearLocalOrders,
  onToggleSaveArtist,
  onSelectEvent,
  onViewSchedule,
}) => {
  const [lowTicketAlerts, setLowTicketAlerts] = useState(true);
  const [presaleAlerts, setPresaleAlerts] = useState(true);
  const [qrAutoBright, setQrAutoBright] = useState(false);

  const [provider, setProvider] = useState<DirectPayProvider>(payoutConfig.provider);
  const [handleOrUrl, setHandleOrUrl] = useState(payoutConfig.handleOrUrl);
  const [merchantName, setMerchantName] = useState(payoutConfig.merchantName);
  const [instructions, setInstructions] = useState(payoutConfig.instructions);
  const [payoutSaved, setPayoutSaved] = useState(false);
  const [payoutSaving, setPayoutSaving] = useState(false);
  const [payoutError, setPayoutError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    setProvider(payoutConfig.provider);
    setHandleOrUrl(payoutConfig.handleOrUrl);
    setMerchantName(payoutConfig.merchantName);
    setInstructions(payoutConfig.instructions);
  }, [payoutConfig]);

  const handleSignInClick = async () => {
    setPayoutError('');
    setAuthBusy(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In did not complete.';
      if (msg.includes('auth/unauthorized-domain')) {
        setPayoutError(
          `Add "${window.location.hostname}" to Firebase Console → Authentication → Settings → Authorized domains, then retry.`
        );
      } else {
        setPayoutError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSavePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayoutError('');

    if (!firebaseUser || !isAdminSignedIn) {
      setPayoutError(
        `Sign in with your store owner Google account (${ADMIN_EMAIL}) to save your PhonePe UPI ID permanently.`
      );
      return;
    }

    setPayoutSaving(true);
    try {
      const saved = await savePayoutSettingsToFirestore(firebaseUser, {
        provider,
        handleOrUrl: handleOrUrl.trim(),
        merchantName: merchantName.trim() || 'TicketWave India',
        instructions: instructions.trim(),
      });
      onUpdatePayoutConfig(saved);
      setPayoutSaved(true);
      setTimeout(() => setPayoutSaved(false), 2400);
    } catch (err) {
      setPayoutError(formatReadableFirestoreError(err));
    } finally {
      setPayoutSaving(false);
    }
  };

  const handleResetPayout = async () => {
    setPayoutError('');
    if (!firebaseUser || !isAdminSignedIn) {
      setPayoutError(
        `Sign in with your store owner Google account (${ADMIN_EMAIL}) to reset the public UPI ID.`
      );
      return;
    }
    setPayoutSaving(true);
    try {
      const reset = await resetPayoutSettingsInFirestore(firebaseUser);
      onUpdatePayoutConfig(reset);
      setPayoutSaved(true);
      setTimeout(() => setPayoutSaved(false), 2400);
    } catch (err) {
      setPayoutError(formatReadableFirestoreError(err));
    } finally {
      setPayoutSaving(false);
    }
  };

  const displayName = firebaseUser?.displayName || 'Aarav';

  return (
    <div className="p-4 sm:p-8 max-w-6xl w-full mx-auto flex flex-col gap-8">
      {/* Profile Header */}
      <section className="rounded-lg bg-surface border border-line p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <MediaImage
            src={JORDAN_AVATAR}
            alt={displayName}
            fallbackIcon="person"
            className="w-16 h-16 rounded-full object-cover border border-line shrink-0"
          />
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-headline-lg text-ink">{displayName}</h1>
            <p className="font-body text-body-md text-ink-2">
              {firebaseUser?.email ? `${firebaseUser.email} · ${userCity}` : `${userCity} · Verified India Mobile QR Member`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <div>
            <span className="block font-label text-label-sm text-ink-2 uppercase">Tickets Held</span>
            <span className="font-headline text-headline-md text-ink tabular-nums">
              {heldTickets.reduce((sum, t) => sum + t.quantity, 0)}
            </span>
          </div>
          <div>
            <span className="block font-label text-label-sm text-ink-2 uppercase">Saved Artists</span>
            <span className="font-headline text-headline-md text-ink tabular-nums">
              {savedArtistIds.length}
            </span>
          </div>
          <div>
            <span className="block font-label text-label-sm text-ink-2 uppercase">Orders</span>
            <span className="font-headline text-headline-md text-ink tabular-nums">{orders.length}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onViewSchedule}
              className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              Open Passes
            </button>
            {firebaseUser ? (
              <button
                type="button"
                onClick={() => void onGoogleSignOut()}
                className="px-3.5 py-2 rounded bg-surface-2 border border-line text-ink-2 hover:text-ink font-label text-label-md transition-colors whitespace-nowrap"
              >
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={handleSignInClick}
                className="px-3.5 py-2 rounded bg-surface-2 border border-line text-ink hover:border-ink-2 font-label text-label-md transition-colors whitespace-nowrap"
              >
                {authBusy ? 'Signing in...' : 'Sign In'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* PhonePe / UPI Payout Link Configuration */}
      <section className="rounded-lg bg-surface border border-line p-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line pb-4">
          <div>
            <h2 className="font-headline text-headline-md text-ink">
              PhonePe / UPI Payout Settings (Saved in Cloud)
            </h2>
            <p className="font-body text-body-sm text-ink-2">
              Enter your PhonePe UPI ID (such as yourname@ybl) so checkout generates a scannable QR code directly to your bank account and persists across server restarts.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {payoutSaved && (
              <span className="font-label text-label-md text-success">Saved to Firestore</span>
            )}
            <button
              type="button"
              disabled={payoutSaving}
              onClick={handleResetPayout}
              className="px-3 py-1.5 rounded bg-surface-2 border border-line text-ink-2 hover:text-ink font-label text-label-sm transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              Reset to Default
            </button>
          </div>
        </div>

        <form onSubmit={handleSavePayout} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-3 flex flex-col gap-1.5">
            <label htmlFor="payout-provider" className="font-label text-label-md text-ink-2">
              Default Payment App
            </label>
            <select
              id="payout-provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value as DirectPayProvider)}
              className="rounded bg-surface-2 border border-line px-3 py-2 font-body text-body-md text-ink focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            >
              {PAYOUT_PROVIDERS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex flex-col gap-1.5">
            <label htmlFor="payout-handle" className="font-label text-label-md text-ink-2">
              PhonePe UPI ID / Link
            </label>
            <input
              id="payout-handle"
              type="text"
              value={handleOrUrl}
              onChange={(e) => setHandleOrUrl(e.target.value)}
              placeholder="yourname@ybl"
              className="rounded bg-surface-2 border border-line px-3 py-2 font-body text-body-md text-ink focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </div>

          <div className="md:col-span-2 flex flex-col gap-1.5">
            <label htmlFor="payout-merchant" className="font-label text-label-md text-ink-2">
              Display Name
            </label>
            <input
              id="payout-merchant"
              type="text"
              value={merchantName}
              onChange={(e) => setMerchantName(e.target.value)}
              className="rounded bg-surface-2 border border-line px-3 py-2 font-body text-body-md text-ink focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </div>

          <div className="md:col-span-2 flex flex-col gap-1.5">
            <label htmlFor="payout-notes" className="font-label text-label-md text-ink-2">
              Buyer Instructions
            </label>
            <input
              id="payout-notes"
              type="text"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="rounded bg-surface-2 border border-line px-3 py-2 font-body text-body-md text-ink focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={payoutSaving}
              className="w-full py-2 px-4 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90 transition-opacity disabled:opacity-60"
            >
              {payoutSaving ? 'Saving...' : 'Save UPI'}
            </button>
          </div>
        </form>

        {!isAdminSignedIn && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
            <p className="font-body text-body-sm text-ink-2">
              Sign in with the store owner Google account ({ADMIN_EMAIL}) to publish your PhonePe UPI ID to Firebase.
            </p>
            <button
              type="button"
              disabled={authBusy}
              onClick={handleSignInClick}
              className="px-3.5 py-1.5 rounded bg-surface-2 border border-line text-primary font-label text-label-sm hover:bg-surface transition-colors self-start sm:self-auto whitespace-nowrap"
            >
              {authBusy ? 'Signing in...' : 'Sign in with Google'}
            </button>
          </div>
        )}

        {payoutError && (
          <p role="alert" className="font-body text-body-sm text-danger">
            {payoutError}
          </p>
        )}
      </section>

      {/* Saved Artists Management */}
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-headline text-headline-md text-ink">Saved Artists</h2>
          <span className="font-body text-body-sm text-ink-2 tabular-nums">
            {savedArtistIds.length} of {SAVED_ARTISTS.length} followed
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {SAVED_ARTISTS.map((artist) => {
            const isSaved = savedArtistIds.includes(artist.id);
            return (
              <div
                key={artist.id}
                className="rounded-lg bg-surface border border-line p-4 flex items-center justify-between gap-4"
              >
                <button
                  type="button"
                  onClick={() => onSelectEvent(artist.eventId)}
                  className="flex items-center gap-4 min-w-0 text-left group"
                >
                  <MediaImage
                    src={artist.image}
                    alt={artist.name}
                    className="w-16 h-16 rounded object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <h3 className="font-title text-title-md text-ink group-hover:text-primary transition-colors truncate">
                      {artist.name}
                    </h3>
                    <p className="font-body text-body-sm text-ink-2 truncate">{artist.subtitle}</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleSaveArtist(artist.id)}
                  className={`shrink-0 px-3.5 py-1.5 rounded font-label text-label-md border transition-colors ${
                    isSaved
                      ? 'bg-primary-soft border-primary text-on-primary-soft'
                      : 'bg-surface-2 border-line text-ink-2 hover:text-ink'
                  }`}
                >
                  {isSaved ? 'Following' : 'Follow'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Order History & Hub Preferences */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-7 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-headline text-headline-md text-ink">Order History</h2>
            <div className="flex items-center gap-3">
              {!firebaseUser && orders.length > 0 && (
                <button
                  type="button"
                  onClick={onClearLocalOrders}
                  className="font-label text-label-sm text-ink-2 hover:text-danger whitespace-nowrap"
                >
                  Clear History
                </button>
              )}
              <button
                type="button"
                onClick={onOpenPayments}
                className="font-label text-label-md text-primary hover:underline whitespace-nowrap"
              >
                Open Seller Payments
              </button>
            </div>
          </div>
          {orders.length === 0 ? (
            <div className="rounded-lg bg-surface border border-line p-6 font-body text-body-sm text-ink-2">
              {firebaseUser
                ? 'No cloud orders yet for this account. Completed checkouts will appear here.'
                : 'Sign in with Google or complete a checkout to see your persisted orders here.'}
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {orders.map((order) => {
                const statusText = renderOrderStatusText(order.verificationStatus);
                return (
                  <li
                    key={order.orderNumber}
                    className="rounded-lg bg-surface border border-line p-5 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between gap-4 border-b border-line pb-3">
                      <div>
                        <span className="font-title text-title-md text-ink tabular-nums">
                          Order #{order.orderNumber}
                        </span>
                        <span className="block font-body text-body-sm text-ink-2">
                          {order.date} · {order.deliveryMethod} · {order.paymentMethod}
                          {statusText ? ` · ${statusText}` : ''}
                        </span>
                      </div>
                      <span className="font-title text-title-md text-ink tabular-nums">
                        {formatInr(order.total, true)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      {order.items.map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between text-body-sm">
                          <span className="text-ink-2">
                            {item.eventTitle} · {item.tierName} &times; {item.quantity}
                          </span>
                          <span className="text-ink tabular-nums">
                            {formatInr(item.unitPrice * item.quantity, true)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="lg:col-span-5 rounded-lg bg-surface border border-line p-6 flex flex-col gap-5">
          <h2 className="font-headline text-headline-md text-ink">India Hub &amp; Alerts</h2>

          <div className="flex flex-col gap-2">
            <label htmlFor="hub-city" className="font-label text-label-md text-ink-2">
              Home Metro Hub
            </label>
            <select
              id="hub-city"
              value={userCity}
              onChange={(e) => onUpdateCity(e.target.value)}
              className="w-full rounded bg-surface-2 border border-line px-3 py-2 font-body text-body-md text-ink focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            >
              {INDIA_HUBS.map((hub) => (
                <option key={hub} value={hub}>
                  {hub}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col divide-y divide-line border-t border-line pt-2">
            <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <span className="font-title text-title-md text-ink block">Low Ticket Warnings</span>
                <span className="font-body text-body-sm text-ink-2">
                  Alert when saved artist shows drop below 15% capacity
                </span>
              </div>
              <input
                type="checkbox"
                checked={lowTicketAlerts}
                onChange={(e) => setLowTicketAlerts(e.target.checked)}
                className="w-5 h-5 accent-primary rounded"
              />
            </label>

            <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <span className="font-title text-title-md text-ink block">Presale Drops</span>
                <span className="font-body text-body-sm text-ink-2">
                  Early access codes for India arena &amp; festival passes
                </span>
              </div>
              <input
                type="checkbox"
                checked={presaleAlerts}
                onChange={(e) => setPresaleAlerts(e.target.checked)}
                className="w-5 h-5 accent-primary rounded"
              />
            </label>

            <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <span className="font-title text-title-md text-ink block">Scanner Brightness Boost</span>
                <span className="font-body text-body-sm text-ink-2">
                  Maximize QR screen contrast automatically at doors
                </span>
              </div>
              <input
                type="checkbox"
                checked={qrAutoBright}
                onChange={(e) => setQrAutoBright(e.target.checked)}
                className="w-5 h-5 accent-primary rounded"
              />
            </label>
          </div>
        </section>
      </div>
    </div>
  );
};

import type { User } from 'firebase/auth';
import React, { useEffect, useState } from 'react';
import {
  buildUpiPaymentUri,
  CartItem,
  DirectPayProvider,
  EventItem,
  formatInr,
  HeldTicket,
  OrderRecord,
  SellerPayoutConfig,
  toSafeHttpsUrl,
} from '../data/events';
import { createOrderInFirestore, formatReadableFirestoreError } from '../services/firestoreStore';
import { MediaImage } from './MediaImage';
import { UpiQrCode } from './UpiQrCode';

export type PaymentMethodOption = 'direct_transfer' | 'demo_card' | 'stripe' | 'box_office';
export type DeliveryOption = 'mobile_qr' | 'will_call' | 'courier';

interface CartScreenProps {
  cart: CartItem[];
  events: EventItem[];
  firebaseUser: User | null;
  onGoogleSignIn: () => Promise<User | null>;
  payoutConfig: SellerPayoutConfig;
  confirmedOrderFromStripe: OrderRecord | null;
  verifyingStripePayment: boolean;
  checkoutCancelledNotice: boolean;
  onDismissCancelledNotice: () => void;
  onClearStripeOrderBanner: () => void;
  onUpdateQuantity: (eventId: string, tierId: string, quantity: number) => void;
  onRemoveItem: (eventId: string, tierId: string) => void;
  onOrderConfirmed: (order: OrderRecord, tickets: HeldTicket[]) => void;
  onSelectEvent: (eventId: string) => void;
  onOpenPayoutSettings: () => void;
  onBrowseDiscover: () => void;
  onViewTickets: () => void;
}

const DELIVERY_OPTIONS: {
  id: DeliveryOption;
  title: string;
  subtitle: string;
  fee: number;
  icon: string;
}[] = [
  {
    id: 'mobile_qr',
    title: 'Mobile QR Pass',
    subtitle: 'Instant encrypted QR pass delivered to your Schedule tab',
    fee: 0,
    icon: 'qr_code_2',
  },
  {
    id: 'will_call',
    title: 'Venue Box Office',
    subtitle: 'Pick up physical passes 90 minutes before doors with photo ID',
    fee: 0,
    icon: 'storefront',
  },
  {
    id: 'courier',
    title: 'Express Wristband Courier',
    subtitle: 'Tracked 2-day pan-India delivery for collectible passes',
    fee: 199,
    icon: 'local_shipping',
  },
];

const PAYMENT_OPTIONS: {
  id: PaymentMethodOption;
  label: string;
  detail: string;
  icon: string;
}[] = [
  {
    id: 'direct_transfer',
    label: 'PhonePe / UPI QR (No Key)',
    detail: 'Scan QR in PhonePe, GPay, or Paytm',
    icon: 'qr_code_scanner',
  },
  {
    id: 'demo_card',
    label: 'Demo Test Payment (No Key)',
    detail: 'Test checkout flow without real charge',
    icon: 'science',
  },
  {
    id: 'box_office',
    label: 'Pay at Venue Box Office',
    detail: 'Reserve seats now & pay at venue door',
    icon: 'payments',
  },
  {
    id: 'stripe',
    label: 'Stripe Checkout (INR Key)',
    detail: 'Automated Card checkout in INR',
    icon: 'credit_card',
  },
];

const DIRECT_PROVIDERS: DirectPayProvider[] = ['PhonePe / UPI', 'PayPal.me', 'Payment Link'];

export const CartScreen: React.FC<CartScreenProps> = ({
  cart,
  events,
  firebaseUser,
  onGoogleSignIn,
  payoutConfig,
  confirmedOrderFromStripe,
  verifyingStripePayment,
  checkoutCancelledNotice,
  onDismissCancelledNotice,
  onClearStripeOrderBanner,
  onUpdateQuantity,
  onRemoveItem,
  onOrderConfirmed,
  onSelectEvent,
  onOpenPayoutSettings,
  onBrowseDiscover,
  onViewTickets,
}) => {
  const [promoInput, setPromoInput] = useState('');
  const [promoApplied, setPromoApplied] = useState(false);
  const [promoError, setPromoError] = useState('');

  const [deliveryOption, setDeliveryOption] = useState<DeliveryOption>('mobile_qr');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodOption>('direct_transfer');
  const [directProvider, setDirectProvider] = useState<DirectPayProvider>(payoutConfig.provider);
  const [transactionRef, setTransactionRef] = useState('');

  const [attendeeName, setAttendeeName] = useState('Aarav Mehta');
  const [attendeeEmail, setAttendeeEmail] = useState('aarav@ticketwave.in');
  const [attendeePhone, setAttendeePhone] = useState('+91 98201 55410');
  const [shippingAddress, setShippingAddress] = useState('14 Linking Road, Bandra West, Mumbai 400050');

  const [stripeConfigured, setStripeConfigured] = useState<boolean | null>(null);
  const [stripeMode, setStripeMode] = useState<'live' | 'test' | 'restricted' | 'unconfigured'>('unconfigured');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [stripeSessionUrl, setStripeSessionUrl] = useState<string | null>(null);
  const [localConfirmedOrder, setLocalConfirmedOrder] = useState<OrderRecord | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);

  useEffect(() => {
    setDirectProvider(payoutConfig.provider);
  }, [payoutConfig.provider]);

  useEffect(() => {
    if (firebaseUser?.displayName && attendeeName === 'Aarav Mehta') {
      setAttendeeName(firebaseUser.displayName);
    }
    if (firebaseUser?.email && attendeeEmail === 'aarav@ticketwave.in') {
      setAttendeeEmail(firebaseUser.email);
    }
  }, [firebaseUser]);

  useEffect(() => {
    let active = true;
    fetch('/api/payment-config')
      .then((res) => (res.ok ? res.json() : { stripeConfigured: false, stripeMode: 'unconfigured' }))
      .then((data: { stripeConfigured?: boolean; stripeMode?: 'live' | 'test' | 'restricted' | 'unconfigured' }) => {
        if (active) {
          setStripeConfigured(Boolean(data.stripeConfigured));
          setStripeMode(data.stripeMode ?? 'unconfigured');
        }
      })
      .catch(() => {
        if (active) {
          setStripeConfigured(false);
          setStripeMode('unconfigured');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const confirmedOrder = confirmedOrderFromStripe ?? localConfirmedOrder;

  const resolvedItems = cart
    .map((item) => {
      const event = events.find((e) => e.id === item.eventId);
      const tier = event?.tiers.find((t) => t.id === item.tierId) ?? event?.tiers[0];
      if (!event || !tier) return null;
      return { ...item, event, tier };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const subtotal = resolvedItems.reduce((sum, item) => sum + item.tier.price * item.quantity, 0);
  const discountRate = promoApplied ? 0.1 : 0;
  const discount = Number((subtotal * discountRate).toFixed(2));
  const fees = Number(((subtotal - discount) * 0.08).toFixed(2));
  const activeDelivery =
    DELIVERY_OPTIONS.find((d) => d.id === deliveryOption) ?? DELIVERY_OPTIONS[0];
  const deliveryFee = resolvedItems.length > 0 ? activeDelivery.fee : 0;
  const total = Math.max(0, subtotal - discount + fees + deliveryFee);

  const upiPaymentUri =
    directProvider === 'PhonePe / UPI'
      ? buildUpiPaymentUri(payoutConfig.handleOrUrl, payoutConfig.merchantName, total, 'TicketWave India')
      : null;
  const safePaymentLink = directProvider !== 'PhonePe / UPI' ? toSafeHttpsUrl(payoutConfig.handleOrUrl) : null;

  const handleCopyUpiId = () => {
    if (navigator.clipboard && payoutConfig.handleOrUrl) {
      navigator.clipboard.writeText(payoutConfig.handleOrUrl).catch(() => {});
    }
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 1800);
  };

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const code = promoInput.trim().toUpperCase();
    if (code === 'WAVE10' || code === 'INDIA10') {
      setPromoApplied(true);
      setPromoError('');
    } else {
      setPromoApplied(false);
      setPromoError('Try code WAVE10 or INDIA10 for 10% off.');
    }
  };

  const handleCheckout = async () => {
    if (!attendeeName.trim() || !attendeeEmail.trim()) {
      setCheckoutError('Please enter your attendee name and email for ticket delivery.');
      return;
    }
    if (deliveryOption === 'courier' && !shippingAddress.trim()) {
      setCheckoutError('Please enter an India delivery address for wristband courier.');
      return;
    }
    if (paymentMethod === 'direct_transfer') {
      const minLen = directProvider === 'PhonePe / UPI' ? 6 : 4;
      if (transactionRef.trim().length < minLen) {
        setCheckoutError(
          directProvider === 'PhonePe / UPI'
            ? 'Please enter your 12-digit PhonePe UTR / UPI reference ID (minimum 6 characters).'
            : 'Please enter your payment confirmation / reference ID.'
        );
        return;
      }
    }

    setCheckoutError('');
    setStripeSessionUrl(null);
    setSubmitting(true);

    const requestBody = {
      items: cart.map((c) => ({
        eventId: c.eventId,
        tierId: c.tierId,
        quantity: c.quantity,
      })),
      promoCode: promoApplied ? 'WAVE10' : '',
      deliveryOption,
      attendeeName: attendeeName.trim(),
      attendeeEmail: attendeeEmail.trim(),
    };

    try {
      if (paymentMethod !== 'stripe') {
        let activeUser = firebaseUser;
        if (!activeUser) {
          activeUser = await onGoogleSignIn();
          if (!activeUser) {
            setCheckoutError('Sign in with Google to confirm your order and save your tickets.');
            return;
          }
        }

        const result = await createOrderInFirestore(activeUser, {
          items: requestBody.items,
          promoCode: requestBody.promoCode,
          deliveryOption,
          paymentChannel: paymentMethod,
          providerLabel: directProvider,
          transactionRef: transactionRef.trim(),
          attendeeName: attendeeName.trim(),
          attendeeEmail: attendeeEmail.trim(),
        });

        onOrderConfirmed(result.order, result.tickets);
        setLocalConfirmedOrder(result.order);
        if (paymentMethod === 'direct_transfer') {
          setTransactionRef('');
        }
        setPromoApplied(false);
        setPromoInput('');
        return;
      }

      const res = await fetch('/api/checkout/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setCheckoutError(data.error || 'Unable to start Stripe Checkout.');
        return;
      }

      let inIframe = false;
      try {
        inIframe = window.self !== window.top;
      } catch {
        inIframe = true;
      }

      if (!inIframe) {
        window.location.assign(data.url);
      } else {
        setStripeSessionUrl(data.url);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('auth/unauthorized-domain')) {
        setCheckoutError(
          `Add "${window.location.hostname}" to Firebase Console → Authentication → Settings → Authorized domains, then retry.`
        );
      } else {
        setCheckoutError(formatReadableFirestoreError(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const paymentSummaryLabel = () => {
    if (paymentMethod === 'direct_transfer') return directProvider;
    if (paymentMethod === 'demo_card') return 'Demo Test Payment';
    if (paymentMethod === 'stripe') return 'Stripe Checkout (INR)';
    return 'Pay at Venue Box Office';
  };

  const submitButtonLabel = () => {
    if (submitting) return 'Processing Order...';
    if (paymentMethod === 'direct_transfer') return `Confirm Paid Order · ${formatInr(total, true)}`;
    if (paymentMethod === 'demo_card') return `Complete Demo Payment · ${formatInr(total, true)}`;
    if (paymentMethod === 'box_office') return `Reserve Order · ${formatInr(total, true)}`;
    return `Pay with Stripe · ${formatInr(total, true)}`;
  };

  if (verifyingStripePayment) {
    return (
      <div className="p-4 sm:p-8 max-w-4xl w-full mx-auto flex flex-col gap-6">
        <section className="rounded-lg bg-surface border border-line p-8 flex items-center gap-4">
          <span className="material-symbols-outlined text-[28px] text-primary animate-spin" aria-hidden="true">
            progress_activity
          </span>
          <div>
            <h1 className="font-headline text-headline-md text-ink">Verifying Payment</h1>
            <p className="font-body text-body-md text-ink-2">
              Confirming INR payment and issuing your Mobile QR passes...
            </p>
          </div>
        </section>
      </div>
    );
  }

  if (confirmedOrder) {
    return (
      <div className="p-4 sm:p-8 max-w-4xl w-full mx-auto flex flex-col gap-6">
        <section className="rounded-lg bg-surface border border-line p-8 flex flex-col gap-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-lg bg-primary-soft flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[26px] text-success" aria-hidden="true">
                check_circle
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-md text-success uppercase tracking-wider">
                Order #{confirmedOrder.orderNumber} Confirmed
              </span>
              <h1 className="font-display text-display-lg text-ink">
                {confirmedOrder.deliveryMethod === 'Mobile QR Pass'
                  ? 'Mobile QR Passes Issued'
                  : 'Order Reserved & Confirmed'}
              </h1>
              <p className="font-body text-body-md text-ink-2">
                Processed via {confirmedOrder.paymentMethod} · {confirmedOrder.deliveryMethod}.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-md bg-surface-2 border border-line">
            <div>
              <span className="block font-label text-label-sm text-ink-2 uppercase">Attendee</span>
              <span className="font-title text-title-md text-ink">
                {confirmedOrder.attendeeName ?? 'Aarav'}
              </span>
            </div>
            <div>
              <span className="block font-label text-label-sm text-ink-2 uppercase">Payment</span>
              <span className="font-title text-title-md text-ink">{confirmedOrder.paymentMethod}</span>
            </div>
            <div>
              <span className="block font-label text-label-sm text-ink-2 uppercase">Delivery</span>
              <span className="font-title text-title-md text-ink">
                {confirmedOrder.deliveryMethod}
              </span>
            </div>
          </div>

          <div className="border-t border-b border-line py-5 flex flex-col gap-3">
            {confirmedOrder.items.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between gap-4">
                <div>
                  <span className="font-title text-title-md text-ink block">{item.eventTitle}</span>
                  <span className="font-body text-body-sm text-ink-2">
                    {item.tierName} &times; {item.quantity}
                  </span>
                </div>
                <span className="font-title text-title-md text-ink tabular-nums">
                  {formatInr(item.unitPrice * item.quantity, true)}
                </span>
              </div>
            ))}
            {confirmedOrder.deliveryFee > 0 && (
              <div className="flex items-center justify-between text-body-sm text-ink-2">
                <span>Express Courier Shipping</span>
                <span className="tabular-nums text-ink">{formatInr(confirmedOrder.deliveryFee, true)}</span>
              </div>
            )}
            <div className="pt-3 border-t border-line flex items-center justify-between font-title text-title-md text-ink">
              <span>Total Paid</span>
              <span className="tabular-nums">{formatInr(confirmedOrder.total, true)}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setLocalConfirmedOrder(null);
                onClearStripeOrderBanner();
                onViewTickets();
              }}
              className="px-6 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
            >
              View My Tickets
            </button>
            <button
              type="button"
              onClick={() => {
                setLocalConfirmedOrder(null);
                onClearStripeOrderBanner();
                onBrowseDiscover();
              }}
              className="px-6 py-2.5 rounded bg-surface-2 border border-line text-ink font-label text-label-lg hover:border-ink-2 transition-colors"
            >
              Back to Discover
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-8 max-w-6xl w-full mx-auto flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <span className="font-label text-label-md text-primary uppercase tracking-wider">
          TicketWave India Checkout (INR)
        </span>
        <h1 className="font-display text-display-lg text-ink">Cart &amp; Payment</h1>
        <p className="font-body text-body-md text-ink-2">
          Pay directly in ₹ INR via PhonePe / UPI QR, Box Office, or configured payment gateway.
        </p>
      </div>

      {checkoutCancelledNotice && (
        <section className="rounded-lg bg-surface border border-warning/60 p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-[20px] text-warning" aria-hidden="true">
              info
            </span>
            <p className="font-body text-body-md text-ink">
              Checkout was cancelled. Your tickets are still saved in your cart.
            </p>
          </div>
          <button
            type="button"
            onClick={onDismissCancelledNotice}
            aria-label="Dismiss checkout notice"
            className="text-ink-2 hover:text-ink"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </section>
      )}

      {resolvedItems.length === 0 ? (
        <section className="rounded-lg bg-surface border border-line p-10 text-center flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-[36px] text-ink-2" aria-hidden="true">
            shopping_bag
          </span>
          <h2 className="font-headline text-headline-md text-ink">Your cart is empty</h2>
          <p className="font-body text-body-md text-ink-2 max-w-md">
            Browse trending concerts and festivals across India to reserve verified mobile QR passes.
          </p>
          <button
            type="button"
            onClick={onBrowseDiscover}
            className="mt-2 px-6 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
          >
            Explore Events
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            {/* Ticket Items */}
            <section className="flex flex-col gap-3">
              <h2 className="font-headline text-headline-md text-ink">1. Selected Tickets</h2>
              <ul className="flex flex-col gap-3">
                {resolvedItems.map(({ event, tier, quantity }) => (
                  <li
                    key={`${event.id}-${tier.id}`}
                    className="rounded-lg bg-surface border border-line p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectEvent(event.id)}
                        className="w-24 h-16 rounded overflow-hidden shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <MediaImage src={event.image} alt={event.title} className="w-full h-full object-cover" />
                      </button>
                      <div className="flex flex-col gap-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectEvent(event.id)}
                          className="font-title text-title-md text-ink hover:text-primary text-left truncate transition-colors"
                        >
                          {event.title}
                        </button>
                        <span className="font-body text-body-sm text-ink-2 truncate">{tier.name}</span>
                        <span className="font-body text-body-sm text-ink-2 truncate">
                          {event.venue} · {event.dateLabel}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Decrease quantity for ${event.title}`}
                          onClick={() =>
                            quantity > 1
                              ? onUpdateQuantity(event.id, tier.id, quantity - 1)
                              : onRemoveItem(event.id, tier.id)
                          }
                          className="w-9 h-9 rounded bg-surface-2 border border-line text-ink hover:border-ink-2 flex items-center justify-center transition-colors"
                        >
                          <span className="material-symbols-outlined text-[18px]">remove</span>
                        </button>
                        <span className="w-6 text-center font-title text-title-md text-ink tabular-nums">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase quantity for ${event.title}`}
                          onClick={() => onUpdateQuantity(event.id, tier.id, Math.min(6, quantity + 1))}
                          className="w-9 h-9 rounded bg-surface-2 border border-line text-ink hover:border-ink-2 flex items-center justify-center transition-colors"
                        >
                          <span className="material-symbols-outlined text-[18px]">add</span>
                        </button>
                      </div>

                      <div className="text-right min-w-[84px]">
                        <span className="font-title text-title-md text-ink tabular-nums block">
                          {formatInr(tier.price * quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(event.id, tier.id)}
                          className="font-label text-label-sm text-ink-2 hover:text-danger transition-colors"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            {/* Order Delivery Option */}
            <section className="rounded-lg bg-surface border border-line p-6 flex flex-col gap-4">
              <h2 className="font-headline text-headline-md text-ink">2. Order &amp; Delivery Option</h2>
              <div className="flex flex-col gap-2.5" role="radiogroup" aria-label="Order delivery options">
                {DELIVERY_OPTIONS.map((opt) => {
                  const active = deliveryOption === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setDeliveryOption(opt.id)}
                      className={`w-full text-left p-4 rounded-md border flex items-center justify-between gap-4 transition-colors ${
                        active
                          ? 'bg-primary-soft/60 border-primary'
                          : 'bg-surface-2 border-line hover:border-ink-2'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`material-symbols-outlined text-[22px] shrink-0 ${
                            active ? 'text-primary' : 'text-ink-2'
                          }`}
                          aria-hidden="true"
                        >
                          {opt.icon}
                        </span>
                        <div className="min-w-0">
                          <span className="font-title text-title-md text-ink block">{opt.title}</span>
                          <span className="font-body text-body-sm text-ink-2 block">{opt.subtitle}</span>
                        </div>
                      </div>
                      <span className="font-title text-title-md text-ink tabular-nums shrink-0">
                        {opt.fee === 0 ? 'Free' : formatInr(opt.fee)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-line">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="attendee-name" className="font-label text-label-md text-ink-2">
                    Attendee Full Name
                  </label>
                  <input
                    id="attendee-name"
                    type="text"
                    value={attendeeName}
                    onChange={(e) => setAttendeeName(e.target.value)}
                    className="rounded bg-surface-2 border border-line px-3 py-2 font-body text-body-md text-ink focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="attendee-email" className="font-label text-label-md text-ink-2">
                    Receipt &amp; Pass Email
                  </label>
                  <input
                    id="attendee-email"
                    type="email"
                    value={attendeeEmail}
                    onChange={(e) => setAttendeeEmail(e.target.value)}
                    className="rounded bg-surface-2 border border-line px-3 py-2 font-body text-body-md text-ink focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="attendee-phone" className="font-label text-label-md text-ink-2">
                    Mobile Number (Gate SMS)
                  </label>
                  <input
                    id="attendee-phone"
                    type="tel"
                    value={attendeePhone}
                    onChange={(e) => setAttendeePhone(e.target.value)}
                    className="rounded bg-surface-2 border border-line px-3 py-2 font-body text-body-md text-ink focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
                {deliveryOption === 'courier' && (
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="shipping-address" className="font-label text-label-md text-ink-2">
                      India Delivery Address
                    </label>
                    <input
                      id="shipping-address"
                      type="text"
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      className="rounded bg-surface-2 border border-line px-3 py-2 font-body text-body-md text-ink focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </section>

            {/* Payment Method */}
            <section className="rounded-lg bg-surface border border-line p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-headline-md text-ink">3. Payment Method</h2>
                <button
                  type="button"
                  onClick={onOpenPayoutSettings}
                  className="font-label text-label-sm text-primary hover:underline whitespace-nowrap"
                >
                  Change PhonePe UPI ID
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Payment method">
                {PAYMENT_OPTIONS.map((opt) => {
                  const active = paymentMethod === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setPaymentMethod(opt.id);
                        setCheckoutError('');
                        setStripeSessionUrl(null);
                      }}
                      className={`p-4 rounded-md border text-left flex items-start gap-3 transition-colors ${
                        active
                          ? 'bg-primary-soft/60 border-primary'
                          : 'bg-surface-2 border-line hover:border-ink-2'
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined text-[22px] mt-0.5 ${
                          active ? 'text-primary' : 'text-ink-2'
                        }`}
                        aria-hidden="true"
                      >
                        {opt.icon}
                      </span>
                      <div>
                        <span className="font-title text-title-md text-ink block">{opt.label}</span>
                        <span className="font-body text-body-sm text-ink-2">{opt.detail}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {paymentMethod === 'direct_transfer' && (
                <div className="p-5 rounded-md bg-surface-2 border border-line flex flex-col gap-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5">
                    <div className="flex flex-col gap-3 flex-1">
                      <div>
                        <span className="font-title text-title-md text-ink block">
                          Scan &amp; Pay {formatInr(total, true)} via {directProvider}
                        </span>
                        <p className="font-body text-body-sm text-ink-2 mt-1">
                          {payoutConfig.instructions}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="direct-provider" className="font-label text-label-md text-ink-2">
                            Payment App
                          </label>
                          <select
                            id="direct-provider"
                            value={directProvider}
                            onChange={(e) => setDirectProvider(e.target.value as DirectPayProvider)}
                            className="rounded bg-surface border border-line px-3 py-2 font-body text-body-md text-ink focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                          >
                            {DIRECT_PROVIDERS.map((p) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <span className="font-label text-label-md text-ink-2">
                            {directProvider === 'PhonePe / UPI' ? 'Seller UPI ID' : 'Pay To Link'}
                          </span>
                          <div className="rounded bg-surface border border-line px-3 py-2 flex items-center justify-between gap-2">
                            <span className="font-body text-body-sm text-ink truncate">
                              {payoutConfig.handleOrUrl || 'Set in Profile'}
                            </span>
                            {directProvider === 'PhonePe / UPI' ? (
                              <button
                                type="button"
                                onClick={handleCopyUpiId}
                                className="font-label text-label-sm text-primary hover:underline shrink-0"
                              >
                                {copiedUpi ? 'Copied' : 'Copy'}
                              </button>
                            ) : safePaymentLink ? (
                              <a
                                href={safePaymentLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-label text-label-sm text-primary hover:underline shrink-0"
                              >
                                Open &rarr;
                              </a>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      {upiPaymentUri && (
                        <div className="flex flex-wrap items-center gap-3">
                          <a
                            href={upiPaymentUri}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary-soft border border-primary text-on-primary-soft font-label text-label-md hover:opacity-90 transition-opacity"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              smartphone
                            </span>
                            <span>Open PhonePe / UPI App</span>
                          </a>
                          <span className="font-body text-body-sm text-ink-2">
                            Amount {formatInr(total, true)} pre-filled in INR
                          </span>
                        </div>
                      )}
                    </div>

                    {upiPaymentUri && (
                      <div className="flex flex-col items-center gap-2 shrink-0">
                        <UpiQrCode
                          value={upiPaymentUri}
                          label={`PhonePe UPI QR code for ${formatInr(total, true)} to ${payoutConfig.handleOrUrl}`}
                          sizeClass="w-36 h-36"
                        />
                        <span className="font-label text-label-sm text-ink-2">
                          Scan in PhonePe / GPay
                        </span>
                      </div>
                    )}
                  </div>

                  {directProvider === 'PhonePe / UPI' && !upiPaymentUri && (
                    <p className="font-body text-body-sm text-warning">
                      Enter a valid UPI ID (such as <code className="text-ink">yourname@ybl</code>) in{' '}
                      <button type="button" onClick={onOpenPayoutSettings} className="underline text-ink">
                        Profile &rarr; PhonePe / UPI Settings
                      </button>{' '}
                      to generate a scannable QR code.
                    </p>
                  )}

                  <div className="flex flex-col gap-1.5 border-t border-line pt-4">
                    <label htmlFor="tx-ref" className="font-label text-label-md text-ink-2">
                      PhonePe 12-Digit UTR / Transaction Reference ID
                    </label>
                    <input
                      id="tx-ref"
                      type="text"
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      placeholder="e.g. 431982041122"
                      className="rounded bg-surface border border-line px-3 py-2 font-body text-body-md text-ink tabular-nums placeholder:text-ink-2 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {paymentMethod === 'demo_card' && (
                <div className="p-4 rounded-md bg-surface-2 border border-line flex items-start gap-3">
                  <span className="material-symbols-outlined text-[22px] text-tertiary mt-0.5" aria-hidden="true">
                    science
                  </span>
                  <div className="flex flex-col gap-1">
                    <span className="font-title text-title-md text-ink">
                      Built-in Demo Payment Mode (No Key Needed)
                    </span>
                    <p className="font-body text-body-sm text-ink-2">
                      Test the complete order receipt and Mobile QR ticket issuance in INR right now. No real money is charged.
                    </p>
                  </div>
                </div>
              )}

              {paymentMethod === 'stripe' && (
                <div className="p-4 rounded-md bg-surface-2 border border-line flex flex-col gap-2">
                  <div className="flex items-start gap-3">
                    <span className="material-symbols-outlined text-[22px] text-tertiary mt-0.5" aria-hidden="true">
                      lock
                    </span>
                    <div className="flex flex-col gap-1">
                      <span className="font-title text-title-md text-ink">
                        Hosted Stripe Checkout (INR){' '}
                        {stripeMode === 'test'
                          ? '· Test Mode Active'
                          : stripeMode === 'live'
                          ? '· Live Payouts Active'
                          : ''}
                      </span>
                      <p className="font-body text-body-sm text-ink-2">
                        Requires a valid <code className="text-ink">STRIPE_SECRET_KEY</code> in Settings &rarr; Secrets. Charges in INR (₹) and settles directly to your linked bank account.
                      </p>
                    </div>
                  </div>
                  {stripeConfigured === false && (
                    <p className="font-body text-body-sm text-warning pt-2 border-t border-line">
                      No Stripe key is set. Use <strong>PhonePe / UPI QR</strong>, <strong>Demo Test Payment</strong>, or <strong>Pay at Venue Box Office</strong> above without any API key.
                    </p>
                  )}
                </div>
              )}

              {paymentMethod === 'box_office' && (
                <div className="p-4 rounded-md bg-surface-2 border border-line flex items-start gap-3">
                  <span className="material-symbols-outlined text-[22px] text-warning mt-0.5" aria-hidden="true">
                    info
                  </span>
                  <p className="font-body text-body-sm text-ink-2">
                    Tickets are reserved under {attendeeName || 'your name'} until 45 minutes before showtime. Pay cash or UPI at the venue box office counter.
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Order Summary */}
          <aside className="lg:col-span-5 rounded-lg bg-surface border border-line p-6 flex flex-col gap-5 lg:sticky lg:top-24">
            <h2 className="font-headline text-headline-md text-ink border-b border-line pb-4">
              Order Summary (INR)
            </h2>

            <form onSubmit={handleApplyPromo} className="flex flex-col gap-2">
              <label htmlFor="promo-code" className="font-label text-label-md text-ink-2">
                Promo Code (try WAVE10 or INDIA10)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="promo-code"
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder="Enter code"
                  className="flex-1 rounded bg-surface-2 border border-line px-3 py-2 font-body text-body-md text-ink placeholder:text-ink-2 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-surface-2 border border-line text-ink font-label text-label-md hover:border-ink-2 transition-colors"
                >
                  Apply
                </button>
              </div>
              {promoApplied && (
                <p className="font-body text-body-sm text-success">Promo applied — 10% discount unlocked.</p>
              )}
              {promoError && <p className="font-body text-body-sm text-warning">{promoError}</p>}
            </form>

            <div className="flex flex-col gap-2.5 border-t border-b border-line py-4 text-body-md">
              <div className="flex items-center justify-between text-ink-2">
                <span>Subtotal</span>
                <span className="tabular-nums text-ink">{formatInr(subtotal, true)}</span>
              </div>
              {discount > 0 && (
                <div className="flex items-center justify-between text-success">
                  <span>Promo Discount (10%)</span>
                  <span className="tabular-nums">-{formatInr(discount, true)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-ink-2">
                <span>Convenience Fee (8%)</span>
                <span className="tabular-nums text-ink">{formatInr(fees, true)}</span>
              </div>
              <div className="flex items-center justify-between text-ink-2">
                <span>{activeDelivery.title}</span>
                <span
                  className={`tabular-nums ${
                    deliveryFee === 0 ? 'text-success font-label text-label-md' : 'text-ink'
                  }`}
                >
                  {deliveryFee === 0 ? 'Free' : formatInr(deliveryFee, true)}
                </span>
              </div>
              <div className="flex items-center justify-between text-ink-2">
                <span>Payment Method</span>
                <span className="text-ink font-label text-label-md">{paymentSummaryLabel()}</span>
              </div>
            </div>

            <div className="flex items-center justify-between font-headline text-headline-md text-ink">
              <span>Total</span>
              <span className="tabular-nums">{formatInr(total, true)}</span>
            </div>

            {checkoutError && (
              <p
                role="alert"
                className="font-body text-body-sm text-danger bg-surface-2 border border-danger/50 rounded p-3"
              >
                {checkoutError}
              </p>
            )}

            {stripeSessionUrl ? (
              <div className="flex flex-col gap-2">
                <a
                  href={stripeSessionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 px-6 rounded bg-primary text-on-primary font-label text-label-lg text-center hover:opacity-90 transition-opacity"
                >
                  Continue to Stripe Checkout &rarr;
                </a>
                <p className="font-body text-body-sm text-ink-2 text-center">
                  Opens Stripe&rsquo;s secure INR payment page in a new tab.
                </p>
              </div>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleCheckout}
                className="w-full py-3 px-6 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {submitButtonLabel()}
              </button>
            )}

            {!firebaseUser && paymentMethod !== 'stripe' && (
              <p className="font-body text-body-sm text-ink-2 text-center">
                Google Sign-In opens on click so your PhonePe UTR and passes save permanently.
              </p>
            )}

            <p className="font-body text-body-sm text-ink-2 text-center">
              Protected by the TicketWave Guarantee · Verified India Venue Entry
            </p>
          </aside>
        </div>
      )}
    </div>
  );
};

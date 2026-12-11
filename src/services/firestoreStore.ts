import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  EVENTS,
  INITIAL_PAYOUT_CONFIG,
  isValidUpiId,
  toSafeHttpsUrl,
  type DirectPayProvider,
  type HeldTicket,
  type OrderRecord,
  type PaymentVerificationStatus,
  type SellerPayoutConfig,
} from '../data/events';
import { db, handleFirestoreError, OperationType } from '../firebase';

const PAYOUT_HANDLE_PATTERN = /^[a-zA-Z0-9._:@/?=&%-]+$/;
const ORDER_NUMBER_PATTERN = /^[A-Z0-9-]+$/;
const UTR_REF_PATTERN = /^[a-zA-Z0-9_-]{4,64}$/;
const UTR_KEY_PATTERN = /^[a-z0-9_-]{4,64}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface FirestoreOrderItem {
  eventId: string;
  eventTitle: string;
  tierId: string;
  tierName: string;
  quantity: number;
  unitPrice: number;
}

export type FirestoreOrderDoc = Omit<OrderRecord, 'items'> & {
  items: FirestoreOrderItem[];
  buyerUid: string;
  utrKey: string;
  createdAtMs: number;
};

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function generateOrderNumber(): string {
  const num = 10000 + Math.floor(Math.random() * 89999);
  return `TW-${num}`;
}

export function buildTicketsFromOrder(order: OrderRecord | FirestoreOrderDoc): HeldTicket[] {
  const tickets: HeldTicket[] = [];
  order.items.forEach((item, idx) => {
    const itemEventId = 'eventId' in item && typeof item.eventId === 'string' ? item.eventId : undefined;
    const event =
      (itemEventId ? EVENTS.find((e) => e.id === itemEventId) : undefined) ??
      EVENTS.find((e) => e.title === item.eventTitle);
    const resolvedEventId = event?.id ?? itemEventId ?? 'event';
    tickets.push({
      id: `tkt-${order.orderNumber.toLowerCase()}-${idx + 1}`,
      eventId: resolvedEventId,
      eventTitle: event?.title ?? item.eventTitle,
      venue: event?.venue ?? 'Venue Confirmed',
      city: event?.city ?? 'India',
      dateLabel: event?.dateLabel ?? order.date,
      timeLabel: event?.timeLabel ?? '8:00 PM',
      tierName: item.tierName,
      section: idx === 0 ? 'GA-1' : `SEC-${idx + 1}`,
      row: 'GA',
      seat: String(10 + idx * 3),
      quantity: item.quantity,
      qrSeed: `TW-IN-${order.orderNumber}-${resolvedEventId.toUpperCase()}`,
      orderNumber: order.orderNumber,
      image: event?.image ?? '/src/assets/images/lcd_arena_live_1796926367713.jpg',
    });
  });
  return tickets;
}

export function buildTicketsFromOrders(orders: (OrderRecord | FirestoreOrderDoc)[]): HeldTicket[] {
  const activeOrders = orders.filter((o) => o.verificationStatus !== 'rejected');
  return activeOrders.flatMap((o) => buildTicketsFromOrder(o));
}

export async function loadPayoutSettingsFromFirestore(): Promise<SellerPayoutConfig | null> {
  const path = 'settings/payout';
  try {
    const snap = await getDoc(doc(db, 'settings', 'payout'));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<SellerPayoutConfig>;
    if (!data.provider || !data.handleOrUrl) return null;
    return {
      provider: data.provider,
      handleOrUrl: data.handleOrUrl,
      merchantName: data.merchantName || INITIAL_PAYOUT_CONFIG.merchantName,
      instructions: data.instructions ?? INITIAL_PAYOUT_CONFIG.instructions,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function savePayoutSettingsToFirestore(
  user: User,
  input: SellerPayoutConfig
): Promise<SellerPayoutConfig> {
  const provider: DirectPayProvider =
    input.provider === 'PayPal.me' || input.provider === 'Payment Link'
      ? input.provider
      : 'PhonePe / UPI';

  let cleanHandle = sanitizeText(input.handleOrUrl, 200);
  if (provider === 'PhonePe / UPI') {
    if (!isValidUpiId(cleanHandle) || !PAYOUT_HANDLE_PATTERN.test(cleanHandle)) {
      throw new Error('Enter a valid UPI ID (for example yourname@ybl or business@okicici).');
    }
  } else {
    const safeUrl = toSafeHttpsUrl(cleanHandle);
    if (!safeUrl || !PAYOUT_HANDLE_PATTERN.test(safeUrl)) {
      throw new Error('Enter a valid https:// payment link.');
    }
    cleanHandle = safeUrl;
  }

  const merchantName = sanitizeText(input.merchantName, 120) || 'TicketWave India';
  const instructions = sanitizeText(input.instructions, 400);

  const payload = {
    provider,
    handleOrUrl: cleanHandle,
    merchantName,
    instructions,
    updatedByUid: user.uid,
    updatedAt: serverTimestamp(),
  };

  const path = 'settings/payout';
  try {
    await setDoc(doc(db, 'settings', 'payout'), payload);
    return {
      provider,
      handleOrUrl: cleanHandle,
      merchantName,
      instructions,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function resetPayoutSettingsInFirestore(user: User): Promise<SellerPayoutConfig> {
  return savePayoutSettingsToFirestore(user, INITIAL_PAYOUT_CONFIG);
}

export interface CreateFirestoreOrderInput {
  items: { eventId: string; tierId: string; quantity: number }[];
  promoCode?: string;
  deliveryOption: 'mobile_qr' | 'will_call' | 'courier';
  paymentChannel: 'direct_transfer' | 'demo_card' | 'box_office';
  providerLabel?: DirectPayProvider;
  transactionRef?: string;
  attendeeName: string;
  attendeeEmail: string;
}

export async function createOrderInFirestore(
  user: User,
  input: CreateFirestoreOrderInput
): Promise<{ order: FirestoreOrderDoc; tickets: HeldTicket[] }> {
  const attendeeName = sanitizeText(input.attendeeName, 120);
  const attendeeEmail = sanitizeText(input.attendeeEmail, 160);
  if (!attendeeName || !EMAIL_PATTERN.test(attendeeEmail)) {
    throw new Error('Enter a valid attendee name and email address.');
  }

  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 10) {
    throw new Error('Select between 1 and 10 ticket line items.');
  }

  const resolvedItems: FirestoreOrderItem[] = [];
  let subtotal = 0;

  for (const item of input.items) {
    const event = EVENTS.find((e) => e.id === item.eventId);
    const tier = event?.tiers.find((t) => t.id === item.tierId) ?? event?.tiers[0];
    if (!event || !tier) {
      throw new Error('One or more selected ticket tiers could not be found.');
    }
    const qty = Math.min(20, Math.max(1, Math.floor(Number(item.quantity) || 1)));
    subtotal += tier.price * qty;
    resolvedItems.push({
      eventId: event.id.slice(0, 64),
      eventTitle: event.title.slice(0, 160),
      tierId: tier.id.slice(0, 64),
      tierName: tier.name.slice(0, 160),
      quantity: qty,
      unitPrice: tier.price,
    });
  }

  const code = (input.promoCode ?? '').trim().toUpperCase();
  const discount = code === 'WAVE10' || code === 'INDIA10' ? Number((subtotal * 0.1).toFixed(2)) : 0;
  const fees = Number(((subtotal - discount) * 0.08).toFixed(2));
  const deliveryFee = input.deliveryOption === 'courier' ? 199 : 0;
  const deliveryMethod =
    input.deliveryOption === 'will_call'
      ? 'Venue Box Office'
      : input.deliveryOption === 'courier'
      ? 'Express Wristband Courier'
      : 'Mobile QR Pass';
  const total = Number(Math.max(0, subtotal - discount + fees + deliveryFee).toFixed(2));

  let utrRef = '';
  let utrKey = '';
  let verificationStatus: PaymentVerificationStatus = 'demo';
  let paymentMethod = 'Demo Test Payment';

  if (input.paymentChannel === 'box_office') {
    verificationStatus = 'box_office';
    paymentMethod = 'Pay at Venue Box Office';
  } else if (input.paymentChannel === 'direct_transfer') {
    const cleanRef = sanitizeText(input.transactionRef, 64);
    if (!UTR_REF_PATTERN.test(cleanRef)) {
      throw new Error(
        'Enter a valid 12-digit PhonePe UTR / reference ID (4 to 64 letters, numbers, - or _).'
      );
    }
    const normalizedKey = cleanRef.toLowerCase();
    if (!UTR_KEY_PATTERN.test(normalizedKey)) {
      throw new Error('UTR reference contains unsupported characters.');
    }
    utrRef = cleanRef;
    utrKey = normalizedKey;
    verificationStatus = 'pending_verification';
    const label: DirectPayProvider =
      input.providerLabel === 'PayPal.me' || input.providerLabel === 'Payment Link'
        ? input.providerLabel
        : 'PhonePe / UPI';
    paymentMethod = `${label} · Ref ${cleanRef}`.slice(0, 120);
  }

  const orderNumber = generateOrderNumber();
  if (!ORDER_NUMBER_PATTERN.test(orderNumber)) {
    throw new Error('Invalid generated order reference.');
  }

  const dateLabel = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const batch = writeBatch(db);
  const orderDocRef = doc(db, 'orders', orderNumber);

  batch.set(orderDocRef, {
    orderNumber,
    buyerUid: user.uid,
    date: dateLabel,
    total,
    deliveryMethod,
    paymentMethod,
    utrRef,
    utrKey,
    verificationStatus,
    attendeeName,
    attendeeEmail,
    items: resolvedItems,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (utrKey) {
    const utrDocRef = doc(db, 'utr_claims', utrKey);
    batch.set(utrDocRef, {
      orderNumber,
      buyerUid: user.uid,
      createdAt: serverTimestamp(),
    });
  }

  const path = `orders/${orderNumber}`;
  try {
    await batch.commit();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (utrKey && (msg.includes('already-exists') || msg.includes('PERMISSION_DENIED') || msg.includes('permission-denied'))) {
      throw new Error(
        `UTR / reference ${utrRef} has already been submitted on another order. Complete a fresh payment and enter its unique 12-digit UTR.`
      );
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }

  const createdOrder: FirestoreOrderDoc = {
    orderNumber,
    buyerUid: user.uid,
    date: dateLabel,
    subtotal,
    fees,
    deliveryFee,
    discount,
    total,
    deliveryMethod,
    paymentMethod,
    utrRef: utrRef || undefined,
    utrKey,
    verificationStatus,
    attendeeName,
    attendeeEmail,
    items: resolvedItems,
    createdAtMs: Date.now(),
  };

  return {
    order: createdOrder,
    tickets: buildTicketsFromOrder(createdOrder),
  };
}

function mapSnapshotDoc(raw: Record<string, unknown>, id: string): FirestoreOrderDoc {
  const createdAt = raw.createdAt instanceof Timestamp ? raw.createdAt.toMillis() : Date.now();
  const items = Array.isArray(raw.items) ? (raw.items as FirestoreOrderItem[]) : [];
  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const deliveryMethod = typeof raw.deliveryMethod === 'string' ? raw.deliveryMethod : '';
  const deliveryFee = deliveryMethod === 'Express Wristband Courier' ? 199 : 0;
  const total = typeof raw.total === 'number' ? raw.total : subtotal;
  const fees = Number((subtotal * 0.08).toFixed(2));
  const discount = Math.max(0, Number((subtotal + fees + deliveryFee - total).toFixed(2)));

  return {
    orderNumber: typeof raw.orderNumber === 'string' ? raw.orderNumber : id,
    buyerUid: typeof raw.buyerUid === 'string' ? raw.buyerUid : '',
    date: typeof raw.date === 'string' ? raw.date : '',
    subtotal,
    fees,
    deliveryFee,
    discount,
    total,
    deliveryMethod,
    paymentMethod: typeof raw.paymentMethod === 'string' ? raw.paymentMethod : '',
    utrRef: typeof raw.utrRef === 'string' && raw.utrRef ? raw.utrRef : undefined,
    utrKey: typeof raw.utrKey === 'string' ? raw.utrKey : '',
    verificationStatus: raw.verificationStatus as PaymentVerificationStatus,
    attendeeName: typeof raw.attendeeName === 'string' ? raw.attendeeName : '',
    attendeeEmail: typeof raw.attendeeEmail === 'string' ? raw.attendeeEmail : '',
    items,
    createdAtMs: createdAt,
  };
}

export async function fetchOrdersForBuyer(uid: string): Promise<FirestoreOrderDoc[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), where('buyerUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSnapshotDoc(d.data() as Record<string, unknown>, d.id))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAllOrdersForAdmin(): Promise<FirestoreOrderDoc[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSnapshotDoc(d.data() as Record<string, unknown>, d.id))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateOrderStatusInFirestore(
  orderNumber: string,
  status: 'pending_verification' | 'verified' | 'rejected'
): Promise<void> {
  const path = `orders/${orderNumber}`;
  try {
    await updateDoc(doc(db, 'orders', orderNumber), {
      verificationStatus: status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteOrderInFirestore(
  order: Pick<FirestoreOrderDoc, 'orderNumber' | 'utrKey' | 'utrRef'>
): Promise<void> {
  const path = `orders/${order.orderNumber}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'orders', order.orderNumber));
    const key = (order.utrKey || order.utrRef || '').trim().toLowerCase();
    if (key && UTR_KEY_PATTERN.test(key)) {
      batch.delete(doc(db, 'utr_claims', key));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function clearAllOrdersInFirestore(orders: FirestoreOrderDoc[]): Promise<void> {
  const path = 'orders';
  try {
    let batch = writeBatch(db);
    let ops = 0;

    for (const order of orders) {
      batch.delete(doc(db, 'orders', order.orderNumber));
      ops += 1;
      const key = (order.utrKey || order.utrRef || '').trim().toLowerCase();
      if (key && UTR_KEY_PATTERN.test(key)) {
        batch.delete(doc(db, 'utr_claims', key));
        ops += 1;
      }
      if (ops >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        ops = 0;
      }
    }

    if (ops > 0) {
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function formatReadableFirestoreError(err: unknown): string {
  if (!(err instanceof Error)) return 'Something went wrong communicating with Firebase.';
  try {
    const parsed = JSON.parse(err.message) as { error?: string };
    if (parsed?.error) {
      if (
        parsed.error.includes('permission-denied') ||
        parsed.error.includes('Missing or insufficient permissions')
      ) {
        return 'Permission denied. Please sign in with the verified store owner Google account.';
      }
      return parsed.error;
    }
  } catch {
    // Plain user-facing error message
  }
  return err.message;
}

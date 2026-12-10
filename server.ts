import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import Stripe from 'stripe';
import {
  EVENTS,
  INITIAL_ORDERS,
  INITIAL_PAYOUT_CONFIG,
  isValidUpiId,
  toSafeHttpsUrl,
  type DirectPayProvider,
  type HeldTicket,
  type OrderRecord,
  type PaymentVerificationStatus,
  type SellerPayoutConfig,
} from './src/data/events.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'ticketwave-store.json');
if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid store path configuration.');
}

const SESSION_SIGNING_KEY = process.env.SESSION_SECRET?.trim()
  ? crypto.createHash('sha256').update(process.env.SESSION_SECRET.trim()).digest()
  : crypto.randomBytes(32);

interface ServerStore {
  orders: OrderRecord[];
  sellerConfig: SellerPayoutConfig;
  sellerPasscodeHash: string | null;
}

function seedInitialOrders(): OrderRecord[] {
  return INITIAL_ORDERS.map((o) => {
    const match = /Ref\s+([a-zA-Z0-9_-]+)/.exec(o.paymentMethod);
    return {
      ...o,
      createdAt: '2026-11-14T18:30:00.000Z',
      utrRef: match?.[1],
      verificationStatus: 'verified' as PaymentVerificationStatus,
      attendeeEmail: 'aarav@ticketwave.in',
    };
  });
}

function loadStore(): ServerStore {
  const defaultStore: ServerStore = {
    orders: seedInitialOrders(),
    sellerConfig: { ...INITIAL_PAYOUT_CONFIG },
    sellerPasscodeHash: null,
  };
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return defaultStore;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerStore>;
    return {
      orders: Array.isArray(parsed.orders) ? parsed.orders : defaultStore.orders,
      sellerConfig:
        parsed.sellerConfig && typeof parsed.sellerConfig.handleOrUrl === 'string'
          ? parsed.sellerConfig
          : defaultStore.sellerConfig,
      sellerPasscodeHash:
        typeof parsed.sellerPasscodeHash === 'string' ? parsed.sellerPasscodeHash : null,
    };
  } catch {
    return defaultStore;
  }
}

const serverStore: ServerStore = loadStore();

function saveStore(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tempPath = path.resolve(DATA_DIR, 'ticketwave-store.tmp.json');
    if (!tempPath.startsWith(DATA_DIR + path.sep)) return;
    fs.writeFileSync(tempPath, JSON.stringify(serverStore, null, 2), 'utf8');
    fs.renameSync(tempPath, STORE_PATH);
  } catch {
    // Keep server operational if filesystem write fails
  }
}

function generateUniqueOrderNumber(): string {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const candidate = `TW-${crypto.randomInt(10000, 99999)}`;
    if (!serverStore.orders.some((o) => o.orderNumber === candidate)) {
      return candidate;
    }
  }
  return `TW-${crypto.randomInt(100000, 999999)}`;
}

function recordOrderInStore(order: OrderRecord): void {
  if (serverStore.orders.some((o) => o.orderNumber === order.orderNumber)) {
    return;
  }
  serverStore.orders.unshift(order);
  if (serverStore.orders.length > 500) {
    serverStore.orders = serverStore.orders.slice(0, 500);
  }
  saveStore();
}

type SellerAuthMode = 'needs_setup' | 'locked' | 'env_configured';

function getSellerAuthMode(): SellerAuthMode {
  if (process.env.SELLER_PASSCODE?.trim()) return 'env_configured';
  if (serverStore.sellerPasscodeHash) return 'locked';
  return 'needs_setup';
}

function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasscodeHash(passcode: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = crypto.scryptSync(passcode, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function verifyConstantTimeString(a: string, b: string): boolean {
  const da = crypto.createHash('sha256').update(a).digest();
  const db = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(da, db);
}

function signSellerToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ role: 'seller', exp: Date.now() + 12 * 60 * 60 * 1000 })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function isValidSellerToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'seller' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function requireSellerAuth(req: Request, res: Response): boolean {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Seller sign-in required.' });
    return false;
  }
  const token = auth.slice('Bearer '.length).trim();
  if (!isValidSellerToken(token)) {
    res.status(401).json({ error: 'Seller session expired or invalid. Please unlock again.' });
    return false;
  }
  return true;
}

type DeliveryOption = 'mobile_qr' | 'will_call' | 'courier';

interface RequestedCartItem {
  eventId: string;
  tierId: string;
  quantity: number;
}

interface VerifiedLineItem {
  eventId: string;
  eventTitle: string;
  venue: string;
  city: string;
  dateLabel: string;
  timeLabel: string;
  image: string;
  tierId: string;
  tierName: string;
  unitPricePaise: number;
  quantity: number;
}

const DELIVERY_META: Record<DeliveryOption, { label: string; feePaise: number }> = {
  mobile_qr: { label: 'Mobile QR Pass', feePaise: 0 },
  will_call: { label: 'Venue Box Office', feePaise: 0 },
  courier: { label: 'Express Wristband Courier', feePaise: 19900 },
};

function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  return new Stripe(key);
}

function resolveAppBaseUrl(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && envUrl !== 'MY_APP_URL') {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Fallback to request host
    }
  }

  const forwardedHost = req.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || req.get('host') || `localhost:${PORT}`;
  const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const proto = forwardedProto || req.protocol || 'http';
  return `${proto}://${host}`;
}

function validateAndPriceOrder(body: unknown): {
  ok: true;
  items: VerifiedLineItem[];
  promoApplied: boolean;
  deliveryOption: DeliveryOption;
  deliveryLabel: string;
  deliveryFeePaise: number;
  subtotalPaise: number;
  discountPaise: number;
  feesPaise: number;
  totalPaise: number;
  attendeeName: string;
  attendeeEmail: string;
} | { ok: false; status: number; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, error: 'Invalid request payload.' };
  }

  const payload = body as Record<string, unknown>;
  const rawItems = payload.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 20) {
    return { ok: false, status: 400, error: 'Cart must contain between 1 and 20 items.' };
  }

  const verifiedItems: VerifiedLineItem[] = [];
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, status: 400, error: 'Invalid cart item format.' };
    }
    const item = raw as Record<string, unknown>;
    const eventId = typeof item.eventId === 'string' ? item.eventId.trim() : '';
    const tierId = typeof item.tierId === 'string' ? item.tierId.trim() : '';
    const quantity = typeof item.quantity === 'number' ? item.quantity : Number(item.quantity);

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 6) {
      return { ok: false, status: 400, error: 'Ticket quantity must be an integer between 1 and 6.' };
    }

    const event = EVENTS.find((e) => e.id === eventId);
    if (!event) {
      return { ok: false, status: 400, error: `Unknown event: ${eventId}` };
    }

    const tier = event.tiers.find((t) => t.id === tierId);
    if (!tier) {
      return { ok: false, status: 400, error: `Unknown ticket tier for ${event.title}.` };
    }

    verifiedItems.push({
      eventId: event.id,
      eventTitle: event.title,
      venue: event.venue,
      city: event.city,
      dateLabel: event.dateLabel,
      timeLabel: event.timeLabel,
      image: event.image,
      tierId: tier.id,
      tierName: tier.name,
      unitPricePaise: Math.round(tier.price * 100),
      quantity,
    });
  }

  const rawDelivery = typeof payload.deliveryOption === 'string' ? payload.deliveryOption : 'mobile_qr';
  const deliveryOption: DeliveryOption =
    rawDelivery === 'will_call' || rawDelivery === 'courier' ? rawDelivery : 'mobile_qr';
  const deliveryMeta = DELIVERY_META[deliveryOption];

  const attendeeName =
    typeof payload.attendeeName === 'string' ? payload.attendeeName.trim().slice(0, 100) : '';
  const attendeeEmail =
    typeof payload.attendeeEmail === 'string' ? payload.attendeeEmail.trim().slice(0, 160) : '';

  if (!attendeeName) {
    return { ok: false, status: 400, error: 'Attendee name is required.' };
  }
  if (!attendeeEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(attendeeEmail)) {
    return { ok: false, status: 400, error: 'Valid attendee email address is required.' };
  }

  const rawPromo = typeof payload.promoCode === 'string' ? payload.promoCode.trim().toUpperCase() : '';
  const promoApplied = rawPromo === 'WAVE10' || rawPromo === 'INDIA10';

  const subtotalPaise = verifiedItems.reduce(
    (sum, item) => sum + item.unitPricePaise * item.quantity,
    0
  );
  const discountPaise = promoApplied ? Math.round(subtotalPaise * 0.1) : 0;
  const feesPaise = Math.round((subtotalPaise - discountPaise) * 0.08);
  const deliveryFeePaise = deliveryMeta.feePaise;
  const totalPaise = Math.max(0, subtotalPaise - discountPaise + feesPaise + deliveryFeePaise);

  return {
    ok: true,
    items: verifiedItems,
    promoApplied,
    deliveryOption,
    deliveryLabel: deliveryMeta.label,
    deliveryFeePaise,
    subtotalPaise,
    discountPaise,
    feesPaise,
    totalPaise,
    attendeeName,
    attendeeEmail,
  };
}

function buildOrderAndTickets(params: {
  orderNumber: string;
  items: VerifiedLineItem[];
  subtotalPaise: number;
  feesPaise: number;
  deliveryFeePaise: number;
  discountPaise: number;
  totalPaise: number;
  deliveryMethod: string;
  paymentMethod: string;
  utrRef?: string;
  verificationStatus: PaymentVerificationStatus;
  attendeeName: string;
  attendeeEmail?: string;
}): { order: OrderRecord; tickets: HeldTicket[] } {
  const dateStr = new Date().toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const order: OrderRecord = {
    orderNumber: params.orderNumber,
    date: dateStr,
    createdAt: new Date().toISOString(),
    items: params.items.map((item) => ({
      eventTitle: item.eventTitle,
      tierName: item.tierName,
      quantity: item.quantity,
      unitPrice: Number((item.unitPricePaise / 100).toFixed(2)),
    })),
    subtotal: Number((params.subtotalPaise / 100).toFixed(2)),
    fees: Number((params.feesPaise / 100).toFixed(2)),
    deliveryFee: Number((params.deliveryFeePaise / 100).toFixed(2)),
    discount: Number((params.discountPaise / 100).toFixed(2)),
    total: Number((params.totalPaise / 100).toFixed(2)),
    deliveryMethod: params.deliveryMethod,
    paymentMethod: params.paymentMethod,
    utrRef: params.utrRef,
    verificationStatus: params.verificationStatus,
    attendeeName: params.attendeeName,
    attendeeEmail: params.attendeeEmail,
  };

  const tickets: HeldTicket[] = params.items.map((item, idx) => ({
    id: `tkt-${params.orderNumber}-${idx}`,
    eventId: item.eventId,
    eventTitle: item.eventTitle,
    venue: item.venue,
    city: item.city,
    dateLabel: item.dateLabel,
    timeLabel: item.timeLabel,
    tierName: item.tierName,
    section: item.tierName.includes('VIP') ? 'VIP-1' : 'GA-FLR',
    row: item.tierName.includes('Pit') ? 'PIT' : 'GA',
    seat: String(210 + idx * 7),
    quantity: item.quantity,
    qrSeed: `TW-IN-${item.eventId.slice(0, 4).toUpperCase()}-${params.orderNumber.replace('TW-', '')}-${idx + 1}`,
    orderNumber: params.orderNumber,
    image: item.image,
  }));

  return { order, tickets };
}

const verifiedSessionsCache = new Map<string, { order: OrderRecord; tickets: HeldTicket[] }>();

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.post(
    '/api/webhook/stripe',
    express.raw({ type: 'application/json' }),
    (req: Request, res: Response) => {
      const stripe = getStripeClient();
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
      const signature = req.headers['stripe-signature'];

      if (!stripe || !webhookSecret || typeof signature !== 'string') {
        res.status(400).json({ error: 'Webhook verification not configured.' });
        return;
      }

      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(req.body as Buffer, signature, webhookSecret);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Invalid signature';
        res.status(400).json({ error: `Webhook Error: ${message}` });
        return;
      }

      if (event.type === 'checkout.session.completed') {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.payment_status === 'paid' && !verifiedSessionsCache.has(session.id)) {
          try {
            const meta = session.metadata ?? {};
            const parsedItems = JSON.parse(meta.itemsJson || '[]') as RequestedCartItem[];
            const priced = validateAndPriceOrder({
              items: parsedItems,
              promoCode: meta.promoCode || '',
              deliveryOption: meta.deliveryOption || 'mobile_qr',
              attendeeName: meta.attendeeName || 'Guest',
              attendeeEmail: session.customer_email || meta.attendeeEmail || 'guest@ticketwave.in',
            });
            if (priced.ok) {
              const orderNumber = `TW-${session.id.slice(-5).toUpperCase()}`;
              const built = buildOrderAndTickets({
                orderNumber,
                items: priced.items,
                subtotalPaise: priced.subtotalPaise,
                feesPaise: priced.feesPaise,
                deliveryFeePaise: priced.deliveryFeePaise,
                discountPaise: priced.discountPaise,
                totalPaise: session.amount_total ?? priced.totalPaise,
                deliveryMethod: priced.deliveryLabel,
                paymentMethod: 'Stripe Checkout (INR)',
                verificationStatus: 'verified',
                attendeeName: priced.attendeeName,
                attendeeEmail: priced.attendeeEmail,
              });
              verifiedSessionsCache.set(session.id, built);
              recordOrderInStore(built.order);
            }
          } catch {
            // Keep webhook ACK resilient
          }
        }
      }

      res.json({ received: true });
    }
  );

  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, currency: 'INR' });
  });

  app.get('/api/payment-config', (_req: Request, res: Response) => {
    const key = process.env.STRIPE_SECRET_KEY?.trim() || '';
    const stripeMode = key.startsWith('sk_live_')
      ? 'live'
      : key.startsWith('sk_test_')
      ? 'test'
      : key.startsWith('rk_')
      ? 'restricted'
      : 'unconfigured';
    const stripeConfigured = stripeMode !== 'unconfigured';
    res.json({ stripeConfigured, stripeMode, currency: 'INR' });
  });

  app.get('/api/seller-config', (_req: Request, res: Response) => {
    res.json({
      config: serverStore.sellerConfig,
      authMode: getSellerAuthMode(),
    });
  });

  app.post('/api/seller/claim-passcode', (req: Request, res: Response) => {
    if (getSellerAuthMode() !== 'needs_setup') {
      res.status(409).json({
        error: 'Seller passcode has already been set. Please unlock with your existing passcode.',
      });
      return;
    }
    const raw =
      req.body && typeof req.body === 'object'
        ? (req.body as Record<string, unknown>).passcode
        : '';
    const passcode = typeof raw === 'string' ? raw.trim() : '';
    if (passcode.length < 6 || passcode.length > 128) {
      res.status(400).json({ error: 'Seller passcode must be between 6 and 128 characters.' });
      return;
    }

    serverStore.sellerPasscodeHash = hashPasscode(passcode);
    saveStore();
    res.status(201).json({ token: signSellerToken(), authMode: 'locked' });
  });

  app.post('/api/seller/login', (req: Request, res: Response) => {
    const mode = getSellerAuthMode();
    if (mode === 'needs_setup') {
      res.status(400).json({ error: 'No seller passcode configured yet. Set one up first.' });
      return;
    }
    const raw =
      req.body && typeof req.body === 'object'
        ? (req.body as Record<string, unknown>).passcode
        : '';
    const passcode = typeof raw === 'string' ? raw.trim() : '';
    if (!passcode) {
      res.status(400).json({ error: 'Passcode is required.' });
      return;
    }

    const envPasscode = process.env.SELLER_PASSCODE?.trim();
    let valid = false;
    if (envPasscode) {
      valid = verifyConstantTimeString(passcode, envPasscode);
    } else if (serverStore.sellerPasscodeHash) {
      valid = verifyPasscodeHash(passcode, serverStore.sellerPasscodeHash);
    }

    if (!valid) {
      res.status(401).json({ error: 'Incorrect seller passcode.' });
      return;
    }

    res.json({ token: signSellerToken(), authMode: mode });
  });

  app.put('/api/seller-config', (req: Request, res: Response) => {
    if (!requireSellerAuth(req, res)) return;
    if (!req.body || typeof req.body !== 'object') {
      res.status(400).json({ error: 'Invalid payout settings payload.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const allowedProviders: DirectPayProvider[] = ['PhonePe / UPI', 'PayPal.me', 'Payment Link'];
    const rawProvider = typeof body.provider === 'string' ? body.provider.trim() : '';
    if (!allowedProviders.includes(rawProvider as DirectPayProvider)) {
      res.status(400).json({ error: 'Unsupported payment provider.' });
      return;
    }
    const provider = rawProvider as DirectPayProvider;
    const handleOrUrl = typeof body.handleOrUrl === 'string' ? body.handleOrUrl.trim().slice(0, 200) : '';

    if (provider === 'PhonePe / UPI' && !isValidUpiId(handleOrUrl)) {
      res.status(400).json({
        error: 'Enter a valid PhonePe / UPI ID (for example, yourname@ybl or 98xxxxxxxx@ibl).',
      });
      return;
    }
    if (provider !== 'PhonePe / UPI' && !toSafeHttpsUrl(handleOrUrl)) {
      res.status(400).json({ error: 'Enter a valid https:// payment link.' });
      return;
    }

    const merchantName =
      typeof body.merchantName === 'string' && body.merchantName.trim()
        ? body.merchantName.trim().slice(0, 60)
        : 'TicketWave India';
    const instructions =
      typeof body.instructions === 'string' ? body.instructions.trim().slice(0, 240) : '';

    serverStore.sellerConfig = {
      provider,
      handleOrUrl,
      merchantName,
      instructions,
    };
    saveStore();
    res.json({ config: serverStore.sellerConfig });
  });

  app.get('/api/seller/payments', (req: Request, res: Response) => {
    if (!requireSellerAuth(req, res)) return;
    res.json({ orders: serverStore.orders });
  });

  app.patch('/api/seller/payments/:orderNumber', (req: Request, res: Response) => {
    if (!requireSellerAuth(req, res)) return;
    const orderNumber = String(req.params.orderNumber || '').trim();
    const rawStatus =
      req.body && typeof req.body === 'object'
        ? (req.body as Record<string, unknown>).status
        : '';
    const allowedStatuses: PaymentVerificationStatus[] = [
      'pending_verification',
      'verified',
      'rejected',
    ];
    if (!allowedStatuses.includes(rawStatus as PaymentVerificationStatus)) {
      res.status(400).json({ error: 'Invalid verification status.' });
      return;
    }
    const target = serverStore.orders.find((o) => o.orderNumber === orderNumber);
    if (!target) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (rawStatus === 'verified' && target.utrRef) {
      const normalizedTargetUtr = target.utrRef.trim().toLowerCase();
      const alreadyVerified = serverStore.orders.find(
        (o) =>
          o.orderNumber !== target.orderNumber &&
          o.verificationStatus === 'verified' &&
          o.utrRef &&
          o.utrRef.trim().toLowerCase() === normalizedTargetUtr
      );
      if (alreadyVerified) {
        res.status(409).json({
          error: `UTR ${target.utrRef} is already verified on order #${alreadyVerified.orderNumber}. Reject the duplicate order instead.`,
        });
        return;
      }
    }
    target.verificationStatus = rawStatus as PaymentVerificationStatus;
    saveStore();
    res.json({ order: target });
  });

  app.post('/api/seller/reset-config', (req: Request, res: Response) => {
    if (!requireSellerAuth(req, res)) return;
    serverStore.sellerConfig = { ...INITIAL_PAYOUT_CONFIG };
    saveStore();
    res.json({ config: serverStore.sellerConfig });
  });

  app.delete('/api/seller/payments/:orderNumber', (req: Request, res: Response) => {
    if (!requireSellerAuth(req, res)) return;
    const orderNumber = String(req.params.orderNumber || '').trim();
    const beforeLen = serverStore.orders.length;
    serverStore.orders = serverStore.orders.filter((o) => o.orderNumber !== orderNumber);
    if (serverStore.orders.length === beforeLen) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    saveStore();
    res.json({ deleted: orderNumber, orders: serverStore.orders });
  });

  app.delete('/api/seller/payments', (req: Request, res: Response) => {
    if (!requireSellerAuth(req, res)) return;
    serverStore.orders = [];
    saveStore();
    res.json({ orders: [] });
  });

  app.get('/api/orders/status', (req: Request, res: Response) => {
    const raw = typeof req.query.orderNumbers === 'string' ? req.query.orderNumbers : '';
    const requested = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 50);
    const statuses: Record<string, PaymentVerificationStatus> = {};
    for (const num of requested) {
      const found = serverStore.orders.find((o) => o.orderNumber === num);
      if (found?.verificationStatus) {
        statuses[num] = found.verificationStatus;
      }
    }
    res.json({ statuses });
  });

  app.post('/api/checkout/create-session', async (req: Request, res: Response) => {
    const rawKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
    if (!rawKey) {
      res.status(503).json({
        stripeConfigured: false,
        error:
          'Stripe payments are not configured. Use PhonePe / UPI QR above or add STRIPE_SECRET_KEY in Settings → Secrets.',
      });
      return;
    }

    if (
      !rawKey.startsWith('sk_test_') &&
      !rawKey.startsWith('sk_live_') &&
      !rawKey.startsWith('rk_')
    ) {
      res.status(400).json({
        stripeConfigured: false,
        error:
          'STRIPE_SECRET_KEY does not look like a Stripe secret key. Copy a valid Secret Key (sk_test_... or sk_live_...) from Stripe Dashboard.',
      });
      return;
    }

    const stripe = getStripeClient();
    if (!stripe) {
      res.status(503).json({ stripeConfigured: false, error: 'Stripe is not configured.' });
      return;
    }

    const priced = validateAndPriceOrder(req.body);
    if (!priced.ok) {
      res.status(priced.status).json({ error: priced.error });
      return;
    }

    try {
      const baseUrl = resolveAppBaseUrl(req);
      const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = priced.items.map((item) => {
        const discountedUnitPaise = priced.promoApplied
          ? Math.round(item.unitPricePaise * 0.9)
          : item.unitPricePaise;
        return {
          price_data: {
            currency: 'inr',
            product_data: {
              name: `${item.eventTitle} — ${item.tierName}`,
              description: `${item.venue} · ${item.dateLabel} · ${item.timeLabel}${
                priced.promoApplied ? ' (10% promo applied)' : ''
              }`,
            },
            unit_amount: discountedUnitPaise,
          },
          quantity: item.quantity,
        };
      });

      if (priced.feesPaise > 0) {
        lineItems.push({
          price_data: {
            currency: 'inr',
            product_data: {
              name: 'TicketWave Service Fee (8%)',
              description: 'Verified QR issuance and India venue protection',
            },
            unit_amount: priced.feesPaise,
          },
          quantity: 1,
        });
      }

      if (priced.deliveryFeePaise > 0) {
        lineItems.push({
          price_data: {
            currency: 'inr',
            product_data: {
              name: priced.deliveryLabel,
              description: 'Tracked 2-day pan-India wristband courier delivery',
            },
            unit_amount: priced.deliveryFeePaise,
          },
          quantity: 1,
        });
      }

      const compactItems: RequestedCartItem[] = priced.items.map((i) => ({
        eventId: i.eventId,
        tierId: i.tierId,
        quantity: i.quantity,
      }));

      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        submit_type: 'pay',
        customer_email: priced.attendeeEmail,
        ...(priced.deliveryOption === 'courier'
          ? { shipping_address_collection: { allowed_countries: ['IN'] } }
          : {}),
        line_items: lineItems,
        success_url: `${baseUrl}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/?checkout=cancelled`,
        metadata: {
          attendeeName: priced.attendeeName,
          attendeeEmail: priced.attendeeEmail,
          deliveryOption: priced.deliveryOption,
          promoCode: priced.promoApplied ? 'WAVE10' : '',
          itemsJson: JSON.stringify(compactItems).slice(0, 490),
        },
      });

      res.json({ url: session.url, sessionId: session.id });
    } catch (err) {
      if (err instanceof Stripe.errors.StripeAuthenticationError) {
        res.status(401).json({
          error:
            'Stripe rejected STRIPE_SECRET_KEY. Make sure you copied a valid Secret Key (sk_test_... or sk_live_...).',
        });
        return;
      }
      res.status(500).json({ error: 'Unable to start Stripe Checkout. Please verify your Stripe settings.' });
    }
  });

  app.get('/api/checkout/session-status', async (req: Request, res: Response) => {
    const sessionId = typeof req.query.session_id === 'string' ? req.query.session_id.trim() : '';
    if (!/^cs_(test|live)_[a-zA-Z0-9_]+$/.test(sessionId)) {
      res.status(400).json({ error: 'Invalid checkout session ID.' });
      return;
    }

    const cached = verifiedSessionsCache.get(sessionId);
    if (cached) {
      res.json({ paid: true, ...cached });
      return;
    }

    const stripe = getStripeClient();
    if (!stripe) {
      res.status(503).json({ error: 'Stripe is not configured on the server.' });
      return;
    }

    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId, {
        expand: ['payment_intent.payment_method'],
      });

      if (session.payment_status !== 'paid') {
        res.json({ paid: false, status: session.payment_status });
        return;
      }

      const meta = session.metadata ?? {};
      const parsedItems = JSON.parse(meta.itemsJson || '[]') as RequestedCartItem[];
      const priced = validateAndPriceOrder({
        items: parsedItems,
        promoCode: meta.promoCode || '',
        deliveryOption: meta.deliveryOption || 'mobile_qr',
        attendeeName: meta.attendeeName || 'Guest',
        attendeeEmail: session.customer_email || meta.attendeeEmail || 'guest@ticketwave.in',
      });

      if (!priced.ok) {
        res.status(400).json({ error: priced.error });
        return;
      }

      let paymentMethodLabel = 'Stripe Checkout (INR)';
      const pi = session.payment_intent;
      if (pi && typeof pi !== 'string' && pi.payment_method && typeof pi.payment_method !== 'string') {
        const pm = pi.payment_method;
        if (pm.type === 'card' && pm.card) {
          const brand = pm.card.brand ? pm.card.brand.charAt(0).toUpperCase() + pm.card.brand.slice(1) : 'Card';
          paymentMethodLabel = `${brand} •••• ${pm.card.last4}`;
        } else if (pm.type) {
          paymentMethodLabel = pm.type.replace(/_/g, ' ');
        }
      }

      const orderNumber = `TW-${session.id.slice(-5).toUpperCase()}`;
      const built = buildOrderAndTickets({
        orderNumber,
        items: priced.items,
        subtotalPaise: priced.subtotalPaise,
        feesPaise: priced.feesPaise,
        deliveryFeePaise: priced.deliveryFeePaise,
        discountPaise: priced.discountPaise,
        totalPaise: session.amount_total ?? priced.totalPaise,
        deliveryMethod: priced.deliveryLabel,
        paymentMethod: paymentMethodLabel,
        verificationStatus: 'verified',
        attendeeName: priced.attendeeName,
        attendeeEmail: priced.attendeeEmail,
      });

      verifiedSessionsCache.set(sessionId, built);
      recordOrderInStore(built.order);
      res.json({ paid: true, ...built });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not verify checkout session.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/orders/box-office', (req: Request, res: Response) => {
    const priced = validateAndPriceOrder(req.body);
    if (!priced.ok) {
      res.status(priced.status).json({ error: priced.error });
      return;
    }

    const orderNumber = generateUniqueOrderNumber();
    const built = buildOrderAndTickets({
      orderNumber,
      items: priced.items,
      subtotalPaise: priced.subtotalPaise,
      feesPaise: priced.feesPaise,
      deliveryFeePaise: priced.deliveryFeePaise,
      discountPaise: priced.discountPaise,
      totalPaise: priced.totalPaise,
      deliveryMethod: priced.deliveryLabel,
      paymentMethod: 'Pay at Venue Box Office',
      verificationStatus: 'box_office',
      attendeeName: priced.attendeeName,
      attendeeEmail: priced.attendeeEmail,
    });

    recordOrderInStore(built.order);
    res.status(201).json(built);
  });

  app.post('/api/orders/direct-payment', (req: Request, res: Response) => {
    const priced = validateAndPriceOrder(req.body);
    if (!priced.ok) {
      res.status(priced.status).json({ error: priced.error });
      return;
    }

    const payload = req.body as Record<string, unknown>;
    const channel = payload.paymentChannel === 'demo_card' ? 'demo_card' : 'direct_transfer';

    let paymentMethodLabel = 'Demo Test Payment (No Charge)';
    let utrRef: string | undefined;
    let verificationStatus: PaymentVerificationStatus = 'demo';

    if (channel === 'direct_transfer') {
      const allowedProviders = ['PhonePe / UPI', 'PayPal.me', 'Payment Link'];
      const rawProvider = typeof payload.providerLabel === 'string' ? payload.providerLabel.trim() : '';
      const provider = allowedProviders.includes(rawProvider) ? rawProvider : 'PhonePe / UPI';

      const rawRef = typeof payload.transactionRef === 'string' ? payload.transactionRef.trim() : '';
      const safeRef = rawRef.replace(/[^a-zA-Z0-9\-_]/g, '').slice(0, 48);
      if (provider === 'PhonePe / UPI' && safeRef.length < 6) {
        res.status(400).json({
          error: 'Please enter a valid 12-digit PhonePe UTR or UPI transaction reference (min 6 characters).',
        });
        return;
      }
      if (safeRef.length < 4) {
        res.status(400).json({
          error: 'Please enter a valid payment reference / transaction ID.',
        });
        return;
      }

      const normalizedRef = safeRef.toLowerCase();
      const duplicateOrder = serverStore.orders.find(
        (o) =>
          o.verificationStatus !== 'rejected' &&
          o.utrRef &&
          o.utrRef.trim().toLowerCase() === normalizedRef
      );
      if (duplicateOrder) {
        res.status(409).json({
          error: `UTR / reference ${safeRef} has already been used on order #${duplicateOrder.orderNumber}. Please complete a new payment and enter its unique 12-digit UTR.`,
        });
        return;
      }

      utrRef = safeRef;
      verificationStatus = 'pending_verification';
      paymentMethodLabel = `${provider} · Ref ${safeRef}`;
    }

    const orderNumber = generateUniqueOrderNumber();
    const built = buildOrderAndTickets({
      orderNumber,
      items: priced.items,
      subtotalPaise: priced.subtotalPaise,
      feesPaise: priced.feesPaise,
      deliveryFeePaise: priced.deliveryFeePaise,
      discountPaise: priced.discountPaise,
      totalPaise: priced.totalPaise,
      deliveryMethod: priced.deliveryLabel,
      paymentMethod: paymentMethodLabel,
      utrRef,
      verificationStatus,
      attendeeName: priced.attendeeName,
      attendeeEmail: priced.attendeeEmail,
    });

    recordOrderInStore(built.order);
    res.status(201).json(built);
  });

  if (process.env.NODE_ENV !== 'production') {
    if (!process.env.DISABLE_HMR) {
      process.env.DISABLE_HMR = 'true';
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, ws: false, hmr: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled in preview */'
        );
        res.type('application/javascript').send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output missing. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TicketWave India server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

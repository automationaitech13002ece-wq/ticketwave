export type EventCategory = 'Concerts' | 'Festivals';
export type EventGenre = 'Electronic' | 'Indie Rock' | 'Soul & Funk' | 'House & Techno' | 'Multi-Genre';

export interface TicketTier {
  id: string;
  name: string;
  description: string;
  price: number;
  remaining: number;
}

export interface EventItem {
  id: string;
  title: string;
  category: EventCategory;
  genres: EventGenre[];
  venue: string;
  city: string;
  dateLabel: string;
  timeLabel: string;
  monthGroup: string;
  price: number;
  passNote?: string;
  image: string;
  doorsOpen: string;
  ageLimit: string;
  description: string;
  lineup: string[];
  tiers: TicketTier[];
  featuredUpcoming?: boolean;
}

export interface SavedArtist {
  id: string;
  eventId: string;
  name: string;
  followers: string;
  badgeText: string;
  badgeTone: 'primary' | 'tertiary' | 'secondary';
  subtitle: string;
  image: string;
}

export interface HeldTicket {
  id: string;
  eventId: string;
  eventTitle: string;
  venue: string;
  city: string;
  dateLabel: string;
  timeLabel: string;
  tierName: string;
  section: string;
  row: string;
  seat: string;
  quantity: number;
  qrSeed: string;
  orderNumber: string;
  image: string;
}

export interface CartItem {
  eventId: string;
  tierId: string;
  quantity: number;
}

export type PaymentVerificationStatus =
  | 'pending_verification'
  | 'verified'
  | 'box_office'
  | 'demo'
  | 'rejected';

export interface OrderRecord {
  orderNumber: string;
  date: string;
  createdAt?: string;
  items: {
    eventTitle: string;
    tierName: string;
    quantity: number;
    unitPrice: number;
  }[];
  subtotal: number;
  fees: number;
  deliveryFee: number;
  discount: number;
  total: number;
  deliveryMethod: string;
  paymentMethod: string;
  utrRef?: string;
  verificationStatus?: PaymentVerificationStatus;
  attendeeName?: string;
  attendeeEmail?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  unread: boolean;
  eventId?: string;
}

export type DirectPayProvider =
  | 'PhonePe / UPI'
  | 'PayPal.me'
  | 'Payment Link';

export interface SellerPayoutConfig {
  provider: DirectPayProvider;
  handleOrUrl: string;
  merchantName: string;
  instructions: string;
}

export const INITIAL_PAYOUT_CONFIG: SellerPayoutConfig = {
  provider: 'PhonePe / UPI',
  handleOrUrl: 'ticketwave@ybl',
  merchantName: 'TicketWave India',
  instructions:
    'Scan the QR code with PhonePe, Google Pay, or Paytm to pay the exact INR total, then enter your 12-digit UTR number below.',
};

export function formatInr(amount: number, showDecimals = false): string {
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function isValidUpiId(raw: string): boolean {
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/.test(raw.trim());
}

export function buildUpiPaymentUri(
  upiId: string,
  merchantName: string,
  amountInr: number,
  note = 'TicketWave Order'
): string | null {
  const cleanId = upiId.trim();
  if (!isValidUpiId(cleanId)) return null;
  const cleanName = merchantName.trim().slice(0, 48) || 'TicketWave';
  const amount = Math.max(1, amountInr).toFixed(2);
  const params = new URLSearchParams({
    pa: cleanId,
    pn: cleanName,
    am: amount,
    cu: 'INR',
    tn: note.slice(0, 60),
  });
  return `upi://pay?${params.toString()}`;
}

export function toSafeHttpsUrl(raw: string): string | null {
  try {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export const JORDAN_AVATAR =
  '/src/assets/images/aarav_fan_avatar_1796926369460.jpg';

export const IMAGES = {
  lcd: '/src/assets/images/lcd_arena_live_1796926367713.jpg',
  rufus: '/src/assets/images/electronic_laser_live_1796926368209.jpg',
  khruangbin: '/src/assets/images/psychedelic_groove_live_1796926369565.jpg',
  leon: '/src/assets/images/mumbai_acoustic_concert_1796568522244.jpg',
  bonobo: '/src/assets/images/lcd_arena_live_1796926367713.jpg',
  caribou: '/src/assets/images/electronic_laser_live_1796926368209.jpg',
  pitchfork: '/src/assets/images/goa_sunset_electronic_1796926370119.jpg',
  arc: '/src/assets/images/electronic_laser_live_1796926368209.jpg',
  lolla: '/src/assets/images/lollapalooza_festival_stage_1796926369186.jpg',
  northCoast: '/src/assets/images/lollapalooza_festival_stage_1796926369186.jpg',
  suenos: '/src/assets/images/goa_sunset_electronic_1796926370119.jpg',
  mumbaiAcoustic: '/src/assets/images/mumbai_acoustic_concert_1796568522244.jpg',
};

export const EVENTS: EventItem[] = [
  {
    id: 'lcd-soundsystem',
    title: 'LCD Soundsystem',
    category: 'Concerts',
    genres: ['Indie Rock', 'Electronic'],
    venue: 'NESCO Center, Goregaon',
    city: 'Mumbai, MH',
    dateLabel: 'Fri, Dec 11',
    timeLabel: '8:00 PM',
    monthGroup: 'December 2026',
    price: 2999,
    image: IMAGES.lcd,
    doorsOpen: '6:30 PM',
    ageLimit: '18+ with valid ID',
    description:
      'James Murphy and the full eight-piece ensemble bring their acclaimed live synth-punk and analog disco show to Mumbai for an exclusive winter arena night.',
    lineup: ['LCD Soundsystem', 'Nation of Language (Support)', 'DFA Soundsystem (Warmup)'],
    featuredUpcoming: true,
    tiers: [
      { id: 'lcd-ga', name: 'General Admission Floor', description: 'Main floor standing room access with full stage view', price: 2999, remaining: 42 },
      { id: 'lcd-balcony', name: 'Elevated Fan Pit', description: 'Front-of-house fan zone with dedicated entry lane', price: 4499, remaining: 14 },
      { id: 'lcd-vip', name: 'VIP Mezzanine Lounge', description: 'Private bar access, express entry lane, and commemorative poster', price: 6999, remaining: 6 },
    ],
  },
  {
    id: 'mumbai-acoustic-night',
    title: 'Mumbai Indie Acoustic Night',
    category: 'Concerts',
    genres: ['Indie Rock', 'Soul & Funk'],
    venue: 'G5A Warehouse, Mahalaxmi',
    city: 'Mumbai, MH',
    dateLabel: 'Sat, Dec 12',
    timeLabel: '7:30 PM',
    monthGroup: 'December 2026',
    price: 1,
    passNote: '₹1 Spotlight Showcase Pass',
    image: IMAGES.mumbaiAcoustic,
    doorsOpen: '6:30 PM',
    ageLimit: 'All Ages',
    description:
      'An intimate candlelit indie acoustic showcase featuring emerging Mumbai songwriters and live analog keys inside G5A Warehouse for just ₹1.',
    lineup: ['Aarav & The Trio', 'Meera Rao (Acoustic Set)', 'Kavya Live'],
    tiers: [
      {
        id: 'acoustic-1inr',
        name: '₹1 General Entry Pass',
        description: 'Standing warehouse floor access · great for ₹1 UPI test & showcase entry',
        price: 1,
        remaining: 150,
      },
      {
        id: 'acoustic-front',
        name: 'Front Floor Cushioned Row',
        description: 'Reserved front-row floor seating right near the acoustic stage',
        price: 199,
        remaining: 25,
      },
    ],
  },
  {
    id: 'rufus-du-sol',
    title: 'Rufus Du Sol',
    category: 'Concerts',
    genres: ['Electronic', 'House & Techno'],
    venue: 'Mahalaxmi Racecourse',
    city: 'Mumbai, MH',
    dateLabel: 'Thu, Dec 17',
    timeLabel: '8:00 PM',
    monthGroup: 'December 2026',
    price: 2499,
    image: IMAGES.rufus,
    doorsOpen: '6:30 PM',
    ageLimit: 'All Ages',
    description:
      'Grammy-winning Australian electronic trio brings their monumental live arena production, custom kinetic lighting rig, and new album cuts to Mumbai.',
    lineup: ['Rufus Du Sol', 'Overmono (Live)', 'Cassian'],
    tiers: [
      { id: 'rufus-ga', name: 'Floor General Admission', description: 'Standing floor access directly in front of the main rig', price: 2499, remaining: 68 },
      { id: 'rufus-100', name: 'Grandstand Seating', description: 'Reserved elevated seating with prime acoustic sightlines', price: 3999, remaining: 31 },
      { id: 'rufus-club', name: 'Club Lounge & Pit', description: 'Priority arena entrance, lounge access, and front-pit wristband', price: 6499, remaining: 9 },
    ],
  },
  {
    id: 'khruangbin',
    title: 'Khruangbin',
    category: 'Concerts',
    genres: ['Indie Rock', 'Soul & Funk'],
    venue: 'BIEC Auditorium',
    city: 'Bengaluru, KA',
    dateLabel: 'Fri, Jan 15',
    timeLabel: '7:30 PM',
    monthGroup: 'January 2027',
    price: 1999,
    image: IMAGES.khruangbin,
    doorsOpen: '6:30 PM',
    ageLimit: 'All Ages',
    description:
      'Houston instrumental trio Khruangbin headlines Bengaluru for an evening of Thai-funk, dub basslines, and hypnotic desert guitar.',
    lineup: ['Khruangbin', 'Hermanos Gutierrez'],
    tiers: [
      { id: 'khr-orch', name: 'Main Floor Standing', description: 'Main auditorium floor access', price: 1999, remaining: 29 },
      { id: 'khr-pit', name: 'Front Stage Pit', description: 'Closest front-row standing zone', price: 3299, remaining: 8 },
      { id: 'khr-loggia', name: 'VIP Lounge Deck', description: 'Elevated deck sightlines with hospitality access', price: 4999, remaining: 12 },
    ],
  },
  {
    id: 'leon-bridges',
    title: 'Leon Bridges',
    category: 'Concerts',
    genres: ['Soul & Funk', 'Indie Rock'],
    venue: 'JLN Stadium Grounds',
    city: 'New Delhi, DL',
    dateLabel: 'Sat, Feb 20',
    timeLabel: '8:00 PM',
    monthGroup: 'February 2027',
    price: 1799,
    image: IMAGES.leon,
    doorsOpen: '7:00 PM',
    ageLimit: 'All Ages',
    description:
      'Acclaimed soul vocalist Leon Bridges performs live in New Delhi with a full 9-piece horn and rhythm section.',
    lineup: ['Leon Bridges', 'Charley Crockett'],
    tiers: [
      { id: 'leon-balc', name: 'Silver Arena', description: 'Clear acoustic sightline in the Silver tier', price: 1799, remaining: 54 },
      { id: 'leon-main', name: 'Gold Front Circle', description: 'Center front-circle seating near the stage', price: 2999, remaining: 19 },
    ],
  },
  {
    id: 'bonobo',
    title: 'Bonobo',
    category: 'Concerts',
    genres: ['Electronic', 'House & Techno'],
    venue: 'Sunburn Union',
    city: 'Bengaluru, KA',
    dateLabel: 'Fri, Mar 5',
    timeLabel: '9:00 PM',
    monthGroup: 'March 2027',
    price: 1499,
    image: IMAGES.bonobo,
    doorsOpen: '8:30 PM',
    ageLimit: '21+ with valid ID',
    description:
      'Simon Green presents an extended Outlier club night in Bengaluru featuring bespoke spatial sound and late-night visuals.',
    lineup: ['Bonobo (Extended DJ Set)', 'TSHA', 'DJ Seinfeld'],
    tiers: [
      { id: 'bon-ga', name: 'Main Room GA', description: 'Full club floor access until closing', price: 1499, remaining: 112 },
      { id: 'bon-deck', name: 'Elevated Viewing Deck', description: 'Raised mezzanine platform with dedicated bar', price: 2499, remaining: 24 },
    ],
  },
  {
    id: 'caribou',
    title: 'Caribou',
    category: 'Concerts',
    genres: ['Electronic', 'Indie Rock'],
    venue: 'antiSOCIAL, Lower Parel',
    city: 'Mumbai, MH',
    dateLabel: 'Sat, Apr 10',
    timeLabel: '8:30 PM',
    monthGroup: 'April 2027',
    price: 1299,
    image: IMAGES.caribou,
    doorsOpen: '7:30 PM',
    ageLimit: '21+ with valid ID',
    description:
      'Dan Snaith brings the full live Caribou band to Mumbai’s iconic Lower Parel stage for a high-energy showcase of euphoric analog electronica.',
    lineup: ['Caribou (Live Band)', 'Daphni (Warmup)', 'yunè pinku'],
    tiers: [
      { id: 'car-ga', name: 'General Admission', description: 'Main floor standing room access', price: 1299, remaining: 37 },
      { id: 'car-early', name: 'Early Entry + Vinyl Bundle', description: '30-minute early access plus tour-exclusive 12-inch', price: 2199, remaining: 11 },
    ],
  },
  {
    id: 'pitchfork-2027',
    title: 'Pitchfork Music Festival 2027',
    category: 'Festivals',
    genres: ['Indie Rock', 'Multi-Genre'],
    venue: 'Jayamahal Palace Grounds',
    city: 'Bengaluru, KA',
    dateLabel: 'Jul 16 - 18',
    timeLabel: '12:00 PM',
    passNote: '3-Day Pass',
    monthGroup: 'July 2027',
    price: 5999,
    image: IMAGES.pitchfork,
    doorsOpen: '12:00 PM Daily',
    ageLimit: 'All Ages',
    description:
      'Three days of genre-defying indie rock, experimental electronics, and hip-hop across three heritage stages in Bengaluru.',
    lineup: ['LCD Soundsystem', 'Khruangbin', 'Waxahatchee', 'Caribou', 'Alvvays', '40+ Artists'],
    tiers: [
      { id: 'pf-3day', name: '3-Day GA Pass', description: 'Full weekend park access Friday through Sunday', price: 5999, remaining: 140 },
      { id: 'pf-plus', name: 'Festival PLUS 3-Day', description: 'Shaded lounge, air-conditioned restrooms, re-entry privileges', price: 9999, remaining: 38 },
    ],
  },
  {
    id: 'lollapalooza-2027',
    title: 'Lollapalooza India 2027',
    category: 'Festivals',
    genres: ['Multi-Genre', 'Indie Rock', 'Electronic'],
    venue: 'Mahalaxmi Racecourse',
    city: 'Mumbai, MH',
    dateLabel: 'Aug 5 - 8',
    timeLabel: '1:00 PM',
    passNote: '4-Day Pass',
    monthGroup: 'August 2027',
    price: 7999,
    image: IMAGES.lolla,
    doorsOpen: '1:00 PM Daily',
    ageLimit: 'All Ages',
    description:
      'India’s flagship multi-genre music festival takes over Mahalaxmi Racecourse in Mumbai with 40+ global and Indian acts across four stages.',
    lineup: ['Fred again..', 'Rufus Du Sol', 'Sabrina Carpenter', 'Hanumankind', '40+ Artists'],
    tiers: [
      { id: 'lol-4day', name: 'Weekend General Admission', description: 'Access to all stages across the festival weekend', price: 7999, remaining: 210 },
      { id: 'lol-ga-plus', name: 'Lolla Lounge VIP', description: 'Air-conditioned lounges, shaded viewing decks, and express entry', price: 14999, remaining: 45 },
    ],
  },
  {
    id: 'suenos-2027',
    title: 'Sueños Music Festival',
    category: 'Festivals',
    genres: ['Multi-Genre'],
    venue: 'Vagator Hilltop',
    city: 'Goa, GA',
    dateLabel: 'May 29 - 30',
    timeLabel: '2:00 PM',
    passNote: '2-Day Sunset Pass',
    monthGroup: 'May 2027',
    price: 4999,
    image: IMAGES.suenos,
    doorsOpen: '2:00 PM Daily',
    ageLimit: '18+ with valid ID',
    description:
      'Two-day coastal sunset festival celebrating global Latin, Afro-house, and urban grooves overlooking the Arabian Sea in Goa.',
    lineup: ['Peso Pluma', 'Rauw Alejandro', 'Feid', 'Young Miko', 'El Alfa'],
    tiers: [
      { id: 'sue-2day', name: '2-Day GA Weekend Pass', description: 'Saturday & Sunday general admission access', price: 4999, remaining: 94 },
      { id: 'sue-vip', name: '2-Day Sunset VIP', description: 'Dedicated main-stage viewing deck and express festival entry', price: 8999, remaining: 18 },
    ],
  },
  {
    id: 'north-coast-2027',
    title: 'North Coast Music Festival',
    category: 'Festivals',
    genres: ['Electronic', 'House & Techno'],
    venue: 'Backyard Sports Club',
    city: 'Gurugram, HR',
    dateLabel: 'Sep 3 - 5',
    timeLabel: '2:00 PM',
    passNote: '3-Day Pass',
    monthGroup: 'September 2027',
    price: 4499,
    image: IMAGES.northCoast,
    doorsOpen: '2:00 PM Daily',
    ageLimit: '18+ with valid ID',
    description:
      'Three-day Delhi NCR electronic weekend featuring the Stadium Stage, Chill Dome, and 360° bass soundscapes.',
    lineup: ['Subtronics', 'Illenium', 'Disclosure', 'Sara Landry', '45+ Electronic Acts'],
    tiers: [
      { id: 'nc-3day', name: '3-Day GA Pass', description: 'Access to all stages and the air-conditioned Chill Dome', price: 4499, remaining: 130 },
      { id: 'nc-vip', name: '3-Day VIP Pass', description: 'Elevated club seating and express lanes', price: 7499, remaining: 27 },
    ],
  },
  {
    id: 'arc-2027',
    title: 'ARC Music Festival',
    category: 'Festivals',
    genres: ['Electronic', 'House & Techno'],
    venue: 'Jio World Garden',
    city: 'Mumbai, MH',
    dateLabel: 'Sep 4 - 6',
    timeLabel: '3:00 PM',
    passNote: '3-Day House & Techno',
    monthGroup: 'September 2027',
    price: 5499,
    image: IMAGES.arc,
    doorsOpen: '3:00 PM Daily',
    ageLimit: '21+ with valid ID',
    description:
      'Global house and techno icons take over Bandra-Kurla Complex for three evenings of curated stage production and afterhours sets.',
    lineup: ['Carl Cox', 'Charlotte de Witte', 'Derrick Carter', 'Disclosure', 'Honey Dijon'],
    tiers: [
      { id: 'arc-3day', name: '3-Day GA Weekend', description: 'Full access to all house & techno stages', price: 5499, remaining: 76 },
      { id: 'arc-icon', name: '3-Day ICON VIP', description: 'Backstage viewing decks, VIP afterdark priority, and shaded bars', price: 10999, remaining: 12 },
    ],
  },
];

export const SAVED_ARTISTS: SavedArtist[] = [
  {
    id: 'artist-rufus',
    eventId: 'rufus-du-sol',
    name: 'Rufus Du Sol',
    followers: '1.2M followers',
    badgeText: 'On Tour',
    badgeTone: 'primary',
    subtitle: '1.2M followers · On Tour',
    image: IMAGES.rufus,
  },
  {
    id: 'artist-khruangbin',
    eventId: 'khruangbin',
    name: 'Khruangbin',
    followers: '850K followers',
    badgeText: 'New Album',
    badgeTone: 'tertiary',
    subtitle: '850K followers',
    image: IMAGES.khruangbin,
  },
  {
    id: 'artist-leon',
    eventId: 'leon-bridges',
    name: 'Leon Bridges',
    followers: '920K followers',
    badgeText: 'Selling Fast',
    badgeTone: 'secondary',
    subtitle: '920K followers',
    image: IMAGES.leon,
  },
  {
    id: 'artist-bonobo',
    eventId: 'bonobo',
    name: 'Bonobo',
    followers: '780K followers',
    badgeText: 'Club Set',
    badgeTone: 'tertiary',
    subtitle: '780K followers',
    image: IMAGES.bonobo,
  },
];

export const INITIAL_HELD_TICKETS: HeldTicket[] = [
  {
    id: 'tkt-lcd-101',
    eventId: 'lcd-soundsystem',
    eventTitle: 'LCD Soundsystem',
    venue: 'NESCO Center, Goregaon',
    city: 'Mumbai, MH',
    dateLabel: 'Fri, Dec 11',
    timeLabel: '8:00 PM',
    tierName: 'General Admission Floor',
    section: 'GA-FLR',
    row: 'GA',
    seat: '114',
    quantity: 2,
    qrSeed: 'TW-IN-LCD-8824-FLR',
    orderNumber: 'TW-94102',
    image: IMAGES.lcd,
  },
  {
    id: 'tkt-khr-204',
    eventId: 'khruangbin',
    eventTitle: 'Khruangbin',
    venue: 'BIEC Auditorium',
    city: 'Bengaluru, KA',
    dateLabel: 'Fri, Jan 15',
    timeLabel: '7:30 PM',
    tierName: 'Main Floor Standing',
    section: 'FLR-A',
    row: 'GA',
    seat: '14',
    quantity: 1,
    qrSeed: 'TW-IN-KHR-3190-FLR',
    orderNumber: 'TW-93877',
    image: IMAGES.khruangbin,
  },
];

export const INITIAL_CART: CartItem[] = [
  { eventId: 'rufus-du-sol', tierId: 'rufus-ga', quantity: 1 },
  { eventId: 'arc-2027', tierId: 'arc-3day', quantity: 1 },
];

export const INITIAL_ORDERS: OrderRecord[] = [
  {
    orderNumber: 'TW-94102',
    date: 'Nov 14, 2026',
    items: [
      {
        eventTitle: 'LCD Soundsystem',
        tierName: 'General Admission Floor',
        quantity: 2,
        unitPrice: 2999,
      },
    ],
    subtotal: 5998,
    fees: 479.84,
    deliveryFee: 0,
    discount: 0,
    total: 6477.84,
    deliveryMethod: 'Mobile QR Pass',
    paymentMethod: 'PhonePe / UPI · Ref 431982041122',
    attendeeName: 'Aarav',
  },
  {
    orderNumber: 'TW-93877',
    date: 'Oct 28, 2026',
    items: [
      {
        eventTitle: 'Khruangbin',
        tierName: 'Main Floor Standing',
        quantity: 1,
        unitPrice: 1999,
      },
    ],
    subtotal: 1999,
    fees: 159.92,
    deliveryFee: 0,
    discount: 0,
    total: 2158.92,
    deliveryMethod: 'Mobile QR Pass',
    paymentMethod: 'PhonePe / UPI · Ref 430119550819',
    attendeeName: 'Aarav',
  },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    title: 'Mobile QR pass ready',
    detail: 'LCD Soundsystem at NESCO Center Mumbai doors open at 6:30 PM on Fri, Dec 11.',
    time: '2h ago',
    unread: true,
    eventId: 'lcd-soundsystem',
  },
  {
    id: 'notif-2',
    title: 'Low ticket alert: Leon Bridges',
    detail: 'Gold Front Circle passes at JLN Stadium New Delhi are 85% claimed.',
    time: '1d ago',
    unread: true,
    eventId: 'leon-bridges',
  },
  {
    id: 'notif-3',
    title: 'ARC India 2027 Lineup',
    detail: 'Jio World Garden Mumbai 3-day passes are now unlocked in INR.',
    time: '3d ago',
    unread: false,
    eventId: 'arc-2027',
  },
];

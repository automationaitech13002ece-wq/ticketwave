import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import React, { useEffect, useRef, useState } from 'react';
import { CartScreen } from './components/CartScreen';
import { DiscoverScreen } from './components/DiscoverScreen';
import { EventDetailsScreen } from './components/EventDetailsScreen';
import { GuaranteeModal } from './components/GuaranteeModal';
import { PaymentsScreen } from './components/PaymentsScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { ScheduleScreen } from './components/ScheduleScreen';
import { NavTab, SidebarNav } from './components/SidebarNav';
import { TicketPassModal } from './components/TicketPassModal';
import {
  CartItem,
  EVENTS,
  HeldTicket,
  INITIAL_CART,
  INITIAL_HELD_TICKETS,
  INITIAL_NOTIFICATIONS,
  INITIAL_ORDERS,
  INITIAL_PAYOUT_CONFIG,
  NotificationItem,
  OrderRecord,
  SAVED_ARTISTS,
  SellerPayoutConfig,
} from './data/events';
import { auth, googleProvider, isVerifiedAdminUser } from './firebase';
import {
  buildTicketsFromOrders,
  fetchOrdersForBuyer,
  loadPayoutSettingsFromFirestore,
} from './services/firestoreStore';

const STORAGE_CART_ITEMS = 'ticketwave_cart_items_inr_v2';
const STORAGE_CART_COUNT = 'ticketwave_cart_count';
const STORAGE_HELD_TICKETS = 'ticketwave_held_tickets_inr_v2';
const STORAGE_ORDERS = 'ticketwave_orders_inr_v2';
const STORAGE_SAVED_ARTISTS = 'ticketwave_saved_artists_inr_v2';
const STORAGE_PAYOUT_CONFIG = 'ticketwave_payout_config_inr_v2';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('discover');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const isAdminSignedIn = isVerifiedAdminUser(firebaseUser);

  const [cart, setCart] = useState<CartItem[]>(() => readJson(STORAGE_CART_ITEMS, INITIAL_CART));
  const [heldTickets, setHeldTickets] = useState<HeldTicket[]>(() =>
    readJson(STORAGE_HELD_TICKETS, INITIAL_HELD_TICKETS)
  );
  const [orders, setOrders] = useState<OrderRecord[]>(() =>
    readJson(STORAGE_ORDERS, INITIAL_ORDERS)
  );
  const [savedArtistIds, setSavedArtistIds] = useState<string[]>(() =>
    readJson(
      STORAGE_SAVED_ARTISTS,
      SAVED_ARTISTS.map((a) => a.id)
    )
  );
  const [payoutConfig, setPayoutConfig] = useState<SellerPayoutConfig>(() =>
    readJson(STORAGE_PAYOUT_CONFIG, INITIAL_PAYOUT_CONFIG)
  );
  const [userCity, setUserCity] = useState('Mumbai, MH');

  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const [activeTicketPass, setActiveTicketPass] = useState<HeldTicket | null>(null);
  const [guaranteeOpen, setGuaranteeOpen] = useState(false);

  const [confirmedStripeOrder, setConfirmedStripeOrder] = useState<OrderRecord | null>(null);
  const [verifyingStripePayment, setVerifyingStripePayment] = useState(false);
  const [checkoutCancelledNotice, setCheckoutCancelledNotice] = useState(false);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const unreadNotifs = notifications.filter((n) => n.unread).length;

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    let active = true;
    loadPayoutSettingsFromFirestore()
      .then((cloudConfig) => {
        if (!active || !cloudConfig) return;
        setPayoutConfig(cloudConfig);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!firebaseUser) {
      setOrders(readJson(STORAGE_ORDERS, INITIAL_ORDERS));
      setHeldTickets(readJson(STORAGE_HELD_TICKETS, INITIAL_HELD_TICKETS));
      return;
    }

    let active = true;
    fetchOrdersForBuyer(firebaseUser.uid)
      .then((cloudOrders) => {
        if (!active) return;
        setOrders(cloudOrders);
        setHeldTickets(
          cloudOrders.length > 0 ? buildTicketsFromOrders(cloudOrders) : INITIAL_HELD_TICKETS
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authReady, firebaseUser?.uid, activeTab]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CART_ITEMS, JSON.stringify(cart));
      localStorage.setItem(STORAGE_CART_COUNT, String(cartCount));
    } catch {
      // Ignore storage errors in private browsing
    }
  }, [cart, cartCount]);

  useEffect(() => {
    if (firebaseUser) return;
    try {
      localStorage.setItem(STORAGE_HELD_TICKETS, JSON.stringify(heldTickets));
    } catch {
      // Ignore
    }
  }, [heldTickets, firebaseUser]);

  useEffect(() => {
    if (firebaseUser) return;
    try {
      localStorage.setItem(STORAGE_ORDERS, JSON.stringify(orders));
    } catch {
      // Ignore
    }
  }, [orders, firebaseUser]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SAVED_ARTISTS, JSON.stringify(savedArtistIds));
    } catch {
      // Ignore
    }
  }, [savedArtistIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PAYOUT_CONFIG, JSON.stringify(payoutConfig));
    } catch {
      // Ignore
    }
  }, [payoutConfig]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const checkoutState = params.get('checkout');
    const sessionId = params.get('session_id');

    if (checkoutState === 'cancelled') {
      setActiveTab('cart');
      setCheckoutCancelledNotice(true);
      window.history.replaceState({}, '', '/');
      return;
    }

    if (checkoutState === 'success' && sessionId) {
      setActiveTab('cart');
      setVerifyingStripePayment(true);
      fetch(`/api/checkout/session-status?session_id=${encodeURIComponent(sessionId)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { paid?: boolean; order?: OrderRecord; tickets?: HeldTicket[] } | null) => {
          if (data?.paid && data.order && data.tickets) {
            const verifiedOrder = data.order;
            const verifiedTickets = data.tickets;
            setOrders((prev) =>
              prev.some((o) => o.orderNumber === verifiedOrder.orderNumber)
                ? prev
                : [verifiedOrder, ...prev]
            );
            setHeldTickets((prev) => {
              const existingIds = new Set(prev.map((t) => t.id));
              const fresh = verifiedTickets.filter((t) => !existingIds.has(t.id));
              return [...fresh, ...prev];
            });
            setCart([]);
            setConfirmedStripeOrder(verifiedOrder);
          }
        })
        .catch(() => {})
        .finally(() => {
          setVerifyingStripePayment(false);
          window.history.replaceState({}, '', '/');
        });
    }
  }, []);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleGoogleSignIn = async (): Promise<User | null> => {
    const cred = await signInWithPopup(auth, googleProvider);
    return cred.user;
  };

  const handleGoogleSignOut = async (): Promise<void> => {
    await signOut(auth);
  };

  const navigateToTab = (tab: NavTab) => {
    setActiveTab(tab);
    setSelectedEventId(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEventDetails = (eventId: string) => {
    setSelectedEventId(eventId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleSaveArtist = (artistId: string) => {
    setSavedArtistIds((prev) =>
      prev.includes(artistId) ? prev.filter((id) => id !== artistId) : [...prev, artistId]
    );
  };

  const handleAddToCart = (eventId: string, tierId: string, quantity: number) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.eventId === eventId && i.tierId === tierId);
      if (existing) {
        return prev.map((i) =>
          i.eventId === eventId && i.tierId === tierId
            ? { ...i, quantity: Math.min(6, i.quantity + quantity) }
            : i
        );
      }
      return [...prev, { eventId, tierId, quantity }];
    });
  };

  const handleUpdateCartQuantity = (eventId: string, tierId: string, quantity: number) => {
    setCart((prev) =>
      prev.map((i) => (i.eventId === eventId && i.tierId === tierId ? { ...i, quantity } : i))
    );
  };

  const handleRemoveCartItem = (eventId: string, tierId: string) => {
    setCart((prev) => prev.filter((i) => !(i.eventId === eventId && i.tierId === tierId)));
  };

  const handleOrderConfirmed = (order: OrderRecord, tickets: HeldTicket[]) => {
    setOrders((prev) =>
      prev.some((o) => o.orderNumber === order.orderNumber) ? prev : [order, ...prev]
    );
    setHeldTickets((prev) => [...tickets, ...prev]);
    setCart([]);
  };

  const handleBuyNow = (eventId: string, tierId: string, quantity: number) => {
    handleAddToCart(eventId, tierId, quantity);
    navigateToTab('cart');
  };

  const handleSearchTrigger = () => {
    if (selectedEventId || (activeTab !== 'discover' && activeTab !== 'schedule')) {
      navigateToTab('discover');
    }
    searchInputRef.current?.focus();
  };

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  const selectedEvent = selectedEventId
    ? EVENTS.find((e) => e.id === selectedEventId) ?? null
    : null;

  return (
    <div className="min-h-screen flex bg-background text-ink">
      <SidebarNav
        activeTab={activeTab}
        cartCount={cartCount}
        userCity={userCity}
        userName={firebaseUser?.displayName ?? undefined}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onNavigate={navigateToTab}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky App Bar */}
        <header className="sticky top-0 z-20 bg-background/95 backdrop-blur-sm border-b border-line px-4 sm:px-8 py-4 flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation menu"
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded bg-surface text-ink border border-line hover:bg-surface-2 transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]">menu</span>
          </button>

          <label className="relative flex-1 flex items-center">
            <span
              className="material-symbols-outlined text-[20px] text-ink-2 absolute left-3 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (selectedEventId) {
                  setSelectedEventId(null);
                  setActiveTab('discover');
                }
              }}
              placeholder="Search artists, venues, or events"
              aria-label="Search artists, venues, or events"
              className="w-full rounded bg-surface-2 border border-line pl-10 pr-4 py-2 font-body text-body-md text-ink placeholder:text-ink-2 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </label>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSearchTrigger}
              aria-label="Search"
              className="inline-flex items-center justify-center w-10 h-10 rounded bg-surface text-ink-2 border border-line transition-colors duration-150 hover:bg-surface-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="material-symbols-outlined text-[20px]">search</span>
            </button>

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                aria-expanded={notifOpen}
                className="relative inline-flex items-center justify-center w-10 h-10 rounded bg-surface text-ink-2 border border-line transition-colors duration-150 hover:bg-surface-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="material-symbols-outlined text-[20px]">notifications</span>
                {unreadNotifs > 0 && (
                  <span
                    aria-label={`${unreadNotifs} unread notifications`}
                    className="absolute top-2 right-2 w-2 h-2 rounded-full bg-primary"
                  />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-lg bg-surface border border-line shadow-2xl overflow-hidden z-30">
                  <div className="px-4 py-3 border-b border-line flex items-center justify-between">
                    <span className="font-title text-title-md text-ink">Notifications</span>
                    {unreadNotifs > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="font-label text-label-sm text-primary hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <ul className="divide-y divide-line max-h-80 overflow-y-auto">
                    {notifications.map((notif) => (
                      <li key={notif.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setNotifications((prev) =>
                              prev.map((n) => (n.id === notif.id ? { ...n, unread: false } : n))
                            );
                            setNotifOpen(false);
                            if (notif.eventId) openEventDetails(notif.eventId);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-surface-2 transition-colors flex flex-col gap-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-label text-label-md text-ink">
                              {notif.title}
                            </span>
                            <span className="font-body text-body-sm text-ink-2 shrink-0">
                              {notif.time}
                            </span>
                          </div>
                          <p className="font-body text-body-sm text-ink-2">{notif.detail}</p>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1">
          {selectedEvent ? (
            <EventDetailsScreen
              event={selectedEvent}
              heldTickets={heldTickets}
              savedArtistIds={savedArtistIds}
              onToggleSaveArtist={handleToggleSaveArtist}
              onBack={() => setSelectedEventId(null)}
              onAddToCart={handleAddToCart}
              onBuyNow={handleBuyNow}
              onOpenCart={() => navigateToTab('cart')}
              onOpenTicketPass={(ticket) => setActiveTicketPass(ticket)}
            />
          ) : activeTab === 'discover' ? (
            <DiscoverScreen
              events={EVENTS}
              heldTickets={heldTickets}
              savedArtistIds={savedArtistIds}
              searchQuery={searchQuery}
              onClearSearch={() => setSearchQuery('')}
              onSelectEvent={openEventDetails}
              onOpenTicketPass={(ticket) => setActiveTicketPass(ticket)}
              onOpenGuarantee={() => setGuaranteeOpen(true)}
              onViewAllArtists={() => navigateToTab('profile')}
              onViewSchedule={() => navigateToTab('schedule')}
            />
          ) : activeTab === 'schedule' ? (
            <ScheduleScreen
              events={EVENTS}
              heldTickets={heldTickets}
              savedArtistIds={savedArtistIds}
              searchQuery={searchQuery}
              onSelectEvent={openEventDetails}
              onOpenTicketPass={(ticket) => setActiveTicketPass(ticket)}
              onBrowseDiscover={() => navigateToTab('discover')}
            />
          ) : activeTab === 'payments' ? (
            <PaymentsScreen
              firebaseUser={firebaseUser}
              authReady={authReady}
              isAdminSignedIn={isAdminSignedIn}
              payoutConfig={payoutConfig}
              onGoogleSignIn={handleGoogleSignIn}
              onGoogleSignOut={handleGoogleSignOut}
              onOpenPayoutSettings={() => navigateToTab('profile')}
            />
          ) : activeTab === 'cart' ? (
            <CartScreen
              cart={cart}
              events={EVENTS}
              firebaseUser={firebaseUser}
              onGoogleSignIn={handleGoogleSignIn}
              payoutConfig={payoutConfig}
              confirmedOrderFromStripe={confirmedStripeOrder}
              verifyingStripePayment={verifyingStripePayment}
              checkoutCancelledNotice={checkoutCancelledNotice}
              onDismissCancelledNotice={() => setCheckoutCancelledNotice(false)}
              onClearStripeOrderBanner={() => setConfirmedStripeOrder(null)}
              onUpdateQuantity={handleUpdateCartQuantity}
              onRemoveItem={handleRemoveCartItem}
              onOrderConfirmed={handleOrderConfirmed}
              onSelectEvent={openEventDetails}
              onOpenPayoutSettings={() => navigateToTab('profile')}
              onBrowseDiscover={() => navigateToTab('discover')}
              onViewTickets={() => navigateToTab('schedule')}
            />
          ) : (
            <ProfileScreen
              userCity={userCity}
              onUpdateCity={setUserCity}
              firebaseUser={firebaseUser}
              isAdminSignedIn={isAdminSignedIn}
              onGoogleSignIn={handleGoogleSignIn}
              onGoogleSignOut={handleGoogleSignOut}
              payoutConfig={payoutConfig}
              onUpdatePayoutConfig={setPayoutConfig}
              onOpenPayments={() => navigateToTab('payments')}
              heldTickets={heldTickets}
              savedArtistIds={savedArtistIds}
              orders={orders}
              onClearLocalOrders={() => setOrders([])}
              onToggleSaveArtist={handleToggleSaveArtist}
              onSelectEvent={openEventDetails}
              onViewSchedule={() => navigateToTab('schedule')}
            />
          )}
        </main>
      </div>

      <TicketPassModal
        ticket={activeTicketPass}
        onClose={() => setActiveTicketPass(null)}
      />
      <GuaranteeModal open={guaranteeOpen} onClose={() => setGuaranteeOpen(false)} />
    </div>
  );
}

import React, { useState } from 'react';
import { EventItem, formatInr, HeldTicket, SAVED_ARTISTS } from '../data/events';
import { MediaImage } from './MediaImage';

interface EventDetailsScreenProps {
  event: EventItem;
  heldTickets: HeldTicket[];
  savedArtistIds: string[];
  onToggleSaveArtist: (artistId: string) => void;
  onBack: () => void;
  onAddToCart: (eventId: string, tierId: string, quantity: number) => void;
  onBuyNow: (eventId: string, tierId: string, quantity: number) => void;
  onOpenCart: () => void;
  onOpenTicketPass: (ticket: HeldTicket) => void;
}

export const EventDetailsScreen: React.FC<EventDetailsScreenProps> = ({
  event,
  heldTickets,
  savedArtistIds,
  onToggleSaveArtist,
  onBack,
  onAddToCart,
  onBuyNow,
  onOpenCart,
  onOpenTicketPass,
}) => {
  const [selectedTierId, setSelectedTierId] = useState<string>(event.tiers[0]?.id ?? '');
  const [quantity, setQuantity] = useState<number>(2);
  const [justAdded, setJustAdded] = useState(false);

  const selectedTier = event.tiers.find((t) => t.id === selectedTierId) ?? event.tiers[0];
  const matchingArtist = SAVED_ARTISTS.find((a) => a.eventId === event.id);
  const isArtistSaved = matchingArtist ? savedArtistIds.includes(matchingArtist.id) : false;
  const userHeldTicket = heldTickets.find((t) => t.eventId === event.id);

  const subtotal = (selectedTier?.price ?? event.price) * quantity;
  const serviceFee = Number((subtotal * 0.08).toFixed(2));
  const total = subtotal + serviceFee;

  const handleAdd = () => {
    if (!selectedTier) return;
    onAddToCart(event.id, selectedTier.id, quantity);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 3000);
  };

  return (
    <div className="p-4 sm:p-8 max-w-6xl w-full mx-auto flex flex-col gap-8">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 font-label text-label-lg text-ink-2 hover:text-ink transition-colors"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            arrow_back
          </span>
          <span>Back to Discover</span>
        </button>

        {matchingArtist && (
          <button
            type="button"
            onClick={() => onToggleSaveArtist(matchingArtist.id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded border font-label text-label-md transition-colors ${
              isArtistSaved
                ? 'bg-primary-soft border-primary text-on-primary-soft'
                : 'bg-surface border-line text-ink-2 hover:text-ink'
            }`}
          >
            <span
              className="material-symbols-outlined text-[18px]"
              style={{ fontVariationSettings: isArtistSaved ? "'FILL' 1" : "'FILL' 0" }}
              aria-hidden="true"
            >
              favorite
            </span>
            <span>{isArtistSaved ? 'Artist Saved' : 'Save Artist'}</span>
          </button>
        )}
      </div>

      {/* Hero Showcase */}
      <section className="rounded-lg bg-surface border border-line overflow-hidden">
        <div className="relative h-72 sm:h-80 w-full overflow-hidden">
          <MediaImage
            src={event.image}
            alt={event.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/35 to-transparent" />
        </div>
        <div className="p-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-primary uppercase tracking-wider">
              {event.category} · {event.genres.join(' / ')}
            </span>
            <h1 className="font-display text-display-lg text-ink text-balance">{event.title}</h1>
            <p className="font-body text-body-md text-ink-2">
              {event.venue} · {event.city}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 border-t md:border-t-0 pt-4 md:pt-0 border-line">
            <div>
              <span className="block font-label text-label-sm text-ink-2 uppercase">Date &amp; Time</span>
              <span className="font-title text-title-md text-ink tabular-nums">
                {event.dateLabel} · {event.timeLabel}
              </span>
            </div>
            <div>
              <span className="block font-label text-label-sm text-ink-2 uppercase">Doors Open</span>
              <span className="font-title text-title-md text-ink tabular-nums">{event.doorsOpen}</span>
            </div>
            <div>
              <span className="block font-label text-label-sm text-ink-2 uppercase">Age Policy</span>
              <span className="font-title text-title-md text-ink">{event.ageLimit}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Held Ticket Callout if user owns a pass */}
      {userHeldTicket && (
        <section className="rounded-lg bg-inverse border border-line p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded bg-primary-soft flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">
                qr_code_2
              </span>
            </div>
            <div>
              <h2 className="font-title text-title-md text-ink">
                You hold {userHeldTicket.quantity}{' '}
                {userHeldTicket.quantity === 1 ? 'ticket' : 'tickets'} for this show
              </h2>
              <p className="font-body text-body-sm text-ink-2 tabular-nums">
                {userHeldTicket.tierName} · Sec {userHeldTicket.section} · Order #{userHeldTicket.orderNumber}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenTicketPass(userHeldTicket)}
            className="shrink-0 px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            Show Mobile QR Pass
          </button>
        </section>
      )}

      {/* Split Content: Info Left, Purchase Module Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 flex flex-col gap-6">
          <section className="rounded-lg bg-surface border border-line p-6 flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-ink">About This Event</h2>
            <p className="font-body text-body-lg text-ink-2 leading-relaxed">{event.description}</p>
          </section>

          <section className="rounded-lg bg-surface border border-line p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-md text-ink">Lineup &amp; Billing</h2>
            <ul className="flex flex-col divide-y divide-line">
              {event.lineup.map((act, idx) => (
                <li key={act} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                  <span className="font-title text-title-md text-ink">{act}</span>
                  <span className="font-label text-label-md text-ink-2">
                    {idx === 0 ? 'Headliner' : 'Featured Guest'}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-lg bg-surface border border-line p-6 flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-ink">Venue &amp; Entry Information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="p-4 rounded bg-surface-2 border border-line">
                <span className="block font-label text-label-sm text-ink-2 uppercase">Location</span>
                <span className="font-title text-title-md text-ink mt-1 block">{event.venue}</span>
                <span className="font-body text-body-sm text-ink-2">{event.city}</span>
              </div>
              <div className="p-4 rounded bg-surface-2 border border-line">
                <span className="block font-label text-label-sm text-ink-2 uppercase">Ticket Delivery</span>
                <span className="font-title text-title-md text-ink mt-1 block">Mobile QR Pass</span>
                <span className="font-body text-body-sm text-ink-2">Verified entry via TicketWave app</span>
              </div>
            </div>
          </section>
        </div>

        {/* Contiguous Purchase Module */}
        <aside className="lg:col-span-5 rounded-lg bg-surface border border-line p-6 flex flex-col gap-6 lg:sticky lg:top-24">
          <div className="flex items-baseline justify-between border-b border-line pb-4">
            <h2 className="font-headline text-headline-md text-ink">Select Tickets</h2>
            <span className="font-body text-body-sm text-ink-2">Mobile QR Delivery</span>
          </div>

          <div className="flex flex-col gap-3" role="radiogroup" aria-label="Ticket tiers">
            {event.tiers.map((tier) => {
              const active = tier.id === selectedTier?.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelectedTierId(tier.id)}
                  className={`w-full text-left p-4 rounded-md border transition-colors ${
                    active
                      ? 'bg-primary-soft/60 border-primary'
                      : 'bg-surface-2 border-line hover:border-ink-2'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <span className="font-title text-title-md text-ink">{tier.name}</span>
                      <span className="font-body text-body-sm text-ink-2">{tier.description}</span>
                      <span className="font-label text-label-sm text-tertiary tabular-nums mt-1">
                        {tier.remaining} remaining
                      </span>
                    </div>
                    <span className="font-title text-title-md text-ink tabular-nums shrink-0">
                      {formatInr(tier.price)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-b border-line py-4">
            <div>
              <span className="block font-title text-title-md text-ink">Quantity</span>
              <span className="font-body text-body-sm text-ink-2">Max 6 per order</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Decrease ticket quantity"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-10 h-10 rounded bg-surface-2 border border-line text-ink hover:border-ink-2 flex items-center justify-center transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">remove</span>
              </button>
              <span className="w-8 text-center font-title text-title-md text-ink tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Increase ticket quantity"
                onClick={() => setQuantity((q) => Math.min(6, q + 1))}
                className="w-10 h-10 rounded bg-surface-2 border border-line text-ink hover:border-ink-2 flex items-center justify-center transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2 text-body-md">
            <div className="flex items-center justify-between text-ink-2">
              <span>
                {quantity} &times; {selectedTier?.name}
              </span>
              <span className="tabular-nums text-ink">{formatInr(subtotal, true)}</span>
            </div>
            <div className="flex items-center justify-between text-ink-2">
              <span>TicketWave Service Fee (8%)</span>
              <span className="tabular-nums text-ink">{formatInr(serviceFee, true)}</span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-line font-title text-title-md text-ink">
              <span>Estimated Total</span>
              <span className="tabular-nums">{formatInr(total, true)}</span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={handleAdd}
              className="w-full py-3 px-6 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
            >
              {justAdded ? 'Added to Cart' : `Add ${quantity} to Cart · ${formatInr(subtotal)}`}
            </button>
            <button
              type="button"
              onClick={() => selectedTier && onBuyNow(event.id, selectedTier.id, quantity)}
              className="w-full py-2.5 px-6 rounded bg-surface-2 border border-line text-ink font-label text-label-md hover:border-primary transition-colors"
            >
              Order Now &amp; Choose Payment · {formatInr(total, true)}
            </button>
            {justAdded && (
              <button
                type="button"
                onClick={onOpenCart}
                className="w-full py-2 px-6 rounded text-primary font-label text-label-md hover:underline"
              >
                View Cart
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};

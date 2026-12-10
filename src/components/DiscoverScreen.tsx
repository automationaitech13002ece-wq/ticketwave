import React, { useMemo, useState } from 'react';
import { EventItem, formatInr, HeldTicket, SAVED_ARTISTS, SavedArtist } from '../data/events';
import { MediaImage } from './MediaImage';

export type DiscoverFilter = 'All Events' | 'Concerts' | 'Festivals' | 'Electronic' | 'Indie Rock';

interface DiscoverScreenProps {
  events: EventItem[];
  heldTickets: HeldTicket[];
  savedArtistIds: string[];
  searchQuery: string;
  onClearSearch: () => void;
  onSelectEvent: (eventId: string) => void;
  onOpenTicketPass: (ticket: HeldTicket) => void;
  onOpenGuarantee: () => void;
  onViewAllArtists: () => void;
  onViewSchedule: () => void;
}

const FILTER_OPTIONS: DiscoverFilter[] = [
  'All Events',
  'Concerts',
  'Festivals',
  'Electronic',
  'Indie Rock',
];

export const DiscoverScreen: React.FC<DiscoverScreenProps> = ({
  events,
  heldTickets,
  savedArtistIds,
  searchQuery,
  onClearSearch,
  onSelectEvent,
  onOpenTicketPass,
  onOpenGuarantee,
  onViewAllArtists,
  onViewSchedule,
}) => {
  const [activeFilter, setActiveFilter] = useState<DiscoverFilter>('All Events');
  const [carouselIndex, setCarouselIndex] = useState(0);

  const upcomingTicket = heldTickets[0];
  const upcomingEvent = events.find((e) => e.id === upcomingTicket?.eventId) ?? events[0];

  const displayedArtists: SavedArtist[] = useMemo(() => {
    const filtered = SAVED_ARTISTS.filter((a) => savedArtistIds.includes(a.id));
    return filtered.length > 0 ? filtered : SAVED_ARTISTS;
  }, [savedArtistIds]);

  const safeIndex = carouselIndex % displayedArtists.length;

  const visibleSlides = useMemo(() => {
    if (displayedArtists.length === 1) {
      return [{ artist: displayedArtists[0], spanClass: 'md:col-span-12', isFeatured: true }];
    }
    if (displayedArtists.length === 2) {
      return [
        { artist: displayedArtists[safeIndex], spanClass: 'md:col-span-8', isFeatured: true },
        { artist: displayedArtists[(safeIndex + 1) % 2], spanClass: 'md:col-span-4', isFeatured: false },
      ];
    }
    return [
      { artist: displayedArtists[safeIndex], spanClass: 'md:col-span-7', isFeatured: true },
      {
        artist: displayedArtists[(safeIndex + 1) % displayedArtists.length],
        spanClass: 'md:col-span-3',
        isFeatured: false,
      },
      {
        artist: displayedArtists[(safeIndex + 2) % displayedArtists.length],
        spanClass: 'md:col-span-2',
        isFeatured: false,
      },
    ];
  }, [displayedArtists, safeIndex]);

  const q = searchQuery.trim().toLowerCase();

  const matchesQuery = (ev: EventItem) => {
    if (!q) return true;
    return (
      ev.title.toLowerCase().includes(q) ||
      ev.venue.toLowerCase().includes(q) ||
      ev.dateLabel.toLowerCase().includes(q) ||
      ev.genres.some((g) => g.toLowerCase().includes(q)) ||
      (ev.passNote && ev.passNote.toLowerCase().includes(q))
    );
  };

  const matchesFilter = (ev: EventItem) => {
    if (activeFilter === 'All Events') return true;
    if (activeFilter === 'Concerts') return ev.category === 'Concerts';
    if (activeFilter === 'Festivals') return ev.category === 'Festivals';
    if (activeFilter === 'Electronic') return ev.genres.includes('Electronic') || ev.genres.includes('House & Techno');
    if (activeFilter === 'Indie Rock') return ev.genres.includes('Indie Rock');
    return true;
  };

  const trendingConcerts = useMemo(
    () =>
      events.filter(
        (ev) =>
          ev.category === 'Concerts' &&
          ev.id !== 'lcd-soundsystem' &&
          matchesFilter(ev) &&
          matchesQuery(ev)
      ),
    [events, activeFilter, q]
  );

  const upcomingFestivals = useMemo(
    () =>
      events.filter(
        (ev) => ev.category === 'Festivals' && matchesFilter(ev) && matchesQuery(ev)
      ),
    [events, activeFilter, q]
  );

  const showConcertsSection =
    activeFilter !== 'Festivals' && (trendingConcerts.length > 0 || activeFilter === 'All Events');
  const showFestivalsSection =
    activeFilter !== 'Concerts' && (upcomingFestivals.length > 0 || activeFilter === 'All Events');

  const noResults = q !== '' && trendingConcerts.length === 0 && upcomingFestivals.length === 0;

  const badgeToneClass = (tone: SavedArtist['badgeTone']) => {
    if (tone === 'primary') return 'text-primary';
    if (tone === 'tertiary') return 'text-tertiary';
    return 'text-secondary';
  };

  return (
    <div className="p-4 sm:p-8 max-w-6xl w-full mx-auto flex flex-col gap-8">
      {/* 1. Banner */}
      <section className="rounded-lg bg-inverse border border-line p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded bg-primary-soft flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">
              shield
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="font-title text-title-md text-on-inverse">TicketWave Guarantee</h2>
            <p className="font-body text-body-md text-ink-2">
              100% verified INR tickets for India concerts &amp; festivals with mobile QR delivery.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenGuarantee}
          className="shrink-0 inline-flex items-center justify-center px-6 py-2 rounded bg-surface-2 text-ink border border-line font-label text-label-lg hover:bg-primary-soft hover:text-on-primary-soft transition-colors duration-150 whitespace-nowrap"
        >
          Learn more
        </button>
      </section>

      {/* 2. Status Card (Upcoming Ticket) */}
      {!q && upcomingEvent && (
        <section>
          <article className="rounded-lg bg-surface border border-line overflow-hidden">
            <button
              type="button"
              onClick={() => onSelectEvent(upcomingEvent.id)}
              className="relative h-64 w-full overflow-hidden block text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <MediaImage
                src={upcomingEvent.image}
                alt={`${upcomingEvent.title} live at ${upcomingEvent.venue}`}
                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/30 to-transparent" />
            </button>
            <div className="p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4 sm:gap-6">
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-primary uppercase tracking-wider">
                  Upcoming Ticket
                </span>
                <h1 className="font-display text-display-lg text-ink text-balance">
                  {upcomingEvent.title}
                </h1>
                <p className="font-body text-body-md text-ink-2">
                  {upcomingEvent.venue} · {upcomingEvent.city}
                </p>
                <p className="font-body text-body-sm text-ink tabular-nums">
                  {upcomingEvent.dateLabel} · {upcomingEvent.timeLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  upcomingTicket
                    ? onOpenTicketPass(upcomingTicket)
                    : onSelectEvent(upcomingEvent.id)
                }
                className="shrink-0 inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 transition-opacity duration-150 whitespace-nowrap"
              >
                View Ticket
              </button>
            </div>
          </article>
        </section>
      )}

      {/* 3. Carousel (Saved Artists) */}
      {!q && (
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-ink">Saved Artists</h2>
            <button
              type="button"
              onClick={onViewAllArtists}
              className="font-label text-label-lg text-primary hover:underline whitespace-nowrap"
            >
              View all {displayedArtists.length}
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            {visibleSlides.map(({ artist, spanClass, isFeatured }) => (
              <button
                key={artist.id}
                type="button"
                onClick={() => onSelectEvent(artist.eventId)}
                className={`${spanClass} relative rounded-lg overflow-hidden border border-line bg-surface h-64 group text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
              >
                <MediaImage
                  src={artist.image}
                  alt={`${artist.name} live concert`}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/45 to-transparent" />
                <div
                  className={`absolute bottom-0 left-0 right-0 ${
                    isFeatured ? 'p-6' : 'p-4'
                  } flex flex-col gap-1`}
                >
                  <span
                    className={`font-label text-label-md uppercase tracking-wider ${badgeToneClass(
                      artist.badgeTone
                    )}`}
                  >
                    {artist.badgeText}
                  </span>
                  <h3
                    className={
                      isFeatured
                        ? 'font-headline text-headline-md text-ink'
                        : 'font-title text-title-md text-ink truncate'
                    }
                  >
                    {artist.name}
                  </h3>
                  <p className="font-body text-body-sm text-ink-2 truncate">
                    {isFeatured ? artist.subtitle : artist.followers}
                  </p>
                </div>
              </button>
            ))}
          </div>

          {displayedArtists.length > 1 && (
            <div className="flex items-center justify-center gap-2 pt-1" aria-label="Carousel pagination">
              {displayedArtists.map((artist, idx) => (
                <button
                  key={artist.id}
                  type="button"
                  aria-label={`Show ${artist.name}`}
                  onClick={() => setCarouselIndex(idx)}
                  className={`h-1.5 rounded-full transition-all duration-150 ${
                    idx === safeIndex ? 'w-6 bg-primary' : 'w-1.5 bg-line hover:bg-ink-2'
                  }`}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. Filter Chips */}
      <section className="flex flex-wrap items-center gap-2" aria-label="Event categories">
        {FILTER_OPTIONS.map((filter) => {
          const isActive = activeFilter === filter;
          return (
            <button
              key={filter}
              type="button"
              aria-pressed={isActive}
              onClick={() => setActiveFilter(filter)}
              className={`inline-flex items-center px-4 py-1.5 rounded-full font-label text-label-md transition-colors duration-150 whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-primary-soft border border-primary text-on-primary-soft'
                  : 'bg-surface-2 border border-line text-ink-2 hover:text-ink hover:border-ink-2'
              }`}
            >
              {filter}
            </button>
          );
        })}
        {q && (
          <button
            type="button"
            onClick={onClearSearch}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface border border-line text-ink-2 hover:text-ink font-label text-label-md transition-colors"
          >
            <span>Clear &ldquo;{searchQuery}&rdquo;</span>
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        )}
      </section>

      {noResults && (
        <section className="rounded-lg bg-surface border border-line p-8 text-center flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-[32px] text-ink-2" aria-hidden="true">
            search_off
          </span>
          <h3 className="font-headline text-headline-sm text-ink">No matching India events</h3>
          <p className="font-body text-body-md text-ink-2 max-w-md">
            Try searching another artist, city like Mumbai or Bengaluru, or reset your category filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveFilter('All Events');
              onClearSearch();
            }}
            className="mt-1 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90"
          >
            Reset Filters
          </button>
        </section>
      )}

      {/* 5. List: Trending Concerts */}
      {showConcertsSection && trendingConcerts.length > 0 && (
        <section className="flex flex-col gap-4">
          <div className="flex items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <div className="flex items-baseline gap-3">
                <h2 className="font-headline text-headline-md text-ink">Trending Concerts</h2>
                <span className="font-label text-label-md text-ink-2 tabular-nums">
                  {activeFilter === 'All Events' && !q ? '18 shows' : `${trendingConcerts.length} shown`}
                </span>
              </div>
              <p className="font-body text-body-sm text-ink-2">
                Delivery: Mobile QR · {heldTickets.length} upcoming{' '}
                {heldTickets.length === 1 ? 'ticket' : 'tickets'} held
              </p>
            </div>
            <button
              type="button"
              onClick={onViewSchedule}
              className="inline-flex items-center gap-1 font-label text-label-lg text-primary hover:underline whitespace-nowrap shrink-0"
            >
              <span>See all</span>
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                chevron_right
              </span>
            </button>
          </div>

          <ul className="flex flex-col gap-2">
            {trendingConcerts.map((ev) => (
              <li key={ev.id}>
                <button
                  type="button"
                  onClick={() => onSelectEvent(ev.id)}
                  className="w-full text-left flex items-center justify-between gap-4 p-4 rounded-md bg-surface border border-line hover:bg-surface-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <MediaImage
                      src={ev.image}
                      alt={ev.title}
                      className="w-24 h-16 rounded object-cover shrink-0"
                    />
                    <div className="flex flex-col gap-1 min-w-0">
                      <span className="font-title text-title-md text-ink truncate">{ev.title}</span>
                      <span className="font-body text-body-sm text-ink-2 truncate">
                        {ev.venue} · {ev.city} · {ev.dateLabel} · {ev.timeLabel}
                      </span>
                    </div>
                  </div>
                  <span className="font-title text-title-md text-ink tabular-nums shrink-0">
                    {formatInr(ev.price)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 6. List: Upcoming Festivals */}
      {showFestivalsSection && upcomingFestivals.length > 0 && (
        <section className="flex flex-col gap-4 pb-8">
          <div className="flex items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <div className="flex items-baseline gap-3">
                <h2 className="font-headline text-headline-md text-ink">Upcoming Festivals</h2>
                <span className="font-label text-label-md text-ink-2 tabular-nums">
                  {activeFilter === 'All Events' && !q ? '6 festivals' : `${upcomingFestivals.length} shown`}
                </span>
              </div>
              <p className="font-body text-body-sm text-ink-2">
                Updated hourly · TicketWave India Hub
              </p>
            </div>
            <button
              type="button"
              onClick={onViewSchedule}
              className="inline-flex items-center gap-1 font-label text-label-lg text-primary hover:underline whitespace-nowrap shrink-0"
            >
              <span>See all</span>
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                chevron_right
              </span>
            </button>
          </div>

          <ul className="flex flex-col gap-2">
            {upcomingFestivals.map((ev) => (
              <li key={ev.id}>
                <button
                  type="button"
                  onClick={() => onSelectEvent(ev.id)}
                  className="w-full text-left flex items-center justify-between gap-4 p-4 rounded-md bg-surface border border-line hover:bg-surface-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <MediaImage
                      src={ev.image}
                      alt={ev.title}
                      className="w-24 h-16 rounded object-cover shrink-0"
                    />
                    <div className="flex flex-col gap-1 min-w-0">
                      <span className="font-title text-title-md text-ink truncate">{ev.title}</span>
                      <span className="font-body text-body-sm text-ink-2 truncate">
                        {ev.venue} · {ev.city} · {ev.dateLabel} · {ev.passNote ?? ev.timeLabel}
                      </span>
                    </div>
                  </div>
                  <span className="font-title text-title-md text-ink tabular-nums shrink-0">
                    {formatInr(ev.price)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

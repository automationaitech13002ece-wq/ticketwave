import React, { useMemo, useState } from 'react';
import { EventItem, formatInr, HeldTicket, SAVED_ARTISTS } from '../data/events';
import { MediaImage } from './MediaImage';

interface ScheduleScreenProps {
  events: EventItem[];
  heldTickets: HeldTicket[];
  savedArtistIds: string[];
  searchQuery: string;
  onSelectEvent: (eventId: string) => void;
  onOpenTicketPass: (ticket: HeldTicket) => void;
  onBrowseDiscover: () => void;
}

type ScheduleTab = 'tickets' | 'calendar' | 'saved';

export const ScheduleScreen: React.FC<ScheduleScreenProps> = ({
  events,
  heldTickets,
  savedArtistIds,
  searchQuery,
  onSelectEvent,
  onOpenTicketPass,
  onBrowseDiscover,
}) => {
  const [activeTab, setActiveTab] = useState<ScheduleTab>('tickets');
  const q = searchQuery.trim().toLowerCase();

  const filteredHeldTickets = useMemo(() => {
    if (!q) return heldTickets;
    return heldTickets.filter(
      (t) =>
        t.eventTitle.toLowerCase().includes(q) ||
        t.venue.toLowerCase().includes(q) ||
        t.dateLabel.toLowerCase().includes(q)
    );
  }, [heldTickets, q]);

  const savedEventIds = useMemo(
    () => SAVED_ARTISTS.filter((a) => savedArtistIds.includes(a.id)).map((a) => a.eventId),
    [savedArtistIds]
  );

  const calendarGroups = useMemo(() => {
    const base = activeTab === 'saved' ? events.filter((e) => savedEventIds.includes(e.id)) : events;
    const searched = q
      ? base.filter(
          (e) =>
            e.title.toLowerCase().includes(q) ||
            e.venue.toLowerCase().includes(q) ||
            e.monthGroup.toLowerCase().includes(q)
        )
      : base;

    const map = new Map<string, EventItem[]>();
    searched.forEach((ev) => {
      const list = map.get(ev.monthGroup) ?? [];
      list.push(ev);
      map.set(ev.monthGroup, list);
    });
    return Array.from(map.entries());
  }, [events, activeTab, savedEventIds, q]);

  return (
    <div className="p-4 sm:p-8 max-w-6xl w-full mx-auto flex flex-col gap-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="font-label text-label-md text-primary uppercase tracking-wider">
            India Live Calendar
          </span>
          <h1 className="font-display text-display-lg text-ink">Schedule</h1>
          <p className="font-body text-body-md text-ink-2">
            Manage your upcoming QR passes and track concerts across Indian venues.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-md bg-surface border border-line self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('tickets')}
            className={`px-4 py-2 rounded font-label text-label-md transition-colors whitespace-nowrap ${
              activeTab === 'tickets'
                ? 'bg-primary-soft text-on-primary-soft'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            My Tickets ({heldTickets.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('calendar')}
            className={`px-4 py-2 rounded font-label text-label-md transition-colors whitespace-nowrap ${
              activeTab === 'calendar'
                ? 'bg-primary-soft text-on-primary-soft'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            All Shows ({events.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('saved')}
            className={`px-4 py-2 rounded font-label text-label-md transition-colors whitespace-nowrap ${
              activeTab === 'saved'
                ? 'bg-primary-soft text-on-primary-soft'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            Saved Artists ({savedEventIds.length})
          </button>
        </div>
      </div>

      {activeTab === 'tickets' ? (
        <section className="flex flex-col gap-4">
          {filteredHeldTickets.length === 0 ? (
            <div className="rounded-lg bg-surface border border-line p-8 text-center flex flex-col items-center gap-3">
              <span className="material-symbols-outlined text-[32px] text-ink-2" aria-hidden="true">
                confirmation_number
              </span>
              <h2 className="font-headline text-headline-sm text-ink">No tickets match your filter</h2>
              <p className="font-body text-body-md text-ink-2">
                Explore upcoming India concerts and festivals to add mobile QR tickets.
              </p>
              <button
                type="button"
                onClick={onBrowseDiscover}
                className="mt-1 px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90"
              >
                Explore Discover
              </button>
            </div>
          ) : (
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredHeldTickets.map((ticket) => (
                <li
                  key={ticket.id}
                  className="rounded-lg bg-surface border border-line overflow-hidden flex flex-col"
                >
                  <div className="relative h-40 w-full overflow-hidden">
                    <MediaImage
                      src={ticket.image}
                      alt={ticket.eventTitle}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/35 to-transparent" />
                    <div className="absolute bottom-3 left-5 right-5 flex items-end justify-between gap-2">
                      <div>
                        <span className="font-label text-label-sm text-success uppercase tracking-wider">
                          Confirmed · Mobile QR
                        </span>
                        <h2 className="font-headline text-headline-md text-ink">{ticket.eventTitle}</h2>
                      </div>
                      <span className="font-label text-label-md text-ink tabular-nums">
                        &times;{ticket.quantity}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="flex flex-col gap-1">
                      <p className="font-body text-body-md text-ink">{ticket.tierName}</p>
                      <p className="font-body text-body-sm text-ink-2">
                        {ticket.venue} · {ticket.city}
                      </p>
                      <p className="font-body text-body-sm text-ink-2 tabular-nums">
                        {ticket.dateLabel} · {ticket.timeLabel} · Sec {ticket.section}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 pt-2 border-t border-line">
                      <button
                        type="button"
                        onClick={() => onOpenTicketPass(ticket)}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90 transition-opacity"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          qr_code_2
                        </span>
                        <span>View QR Pass</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectEvent(ticket.eventId)}
                        className="px-4 py-2.5 rounded bg-surface-2 border border-line text-ink font-label text-label-md hover:border-ink-2 transition-colors"
                      >
                        Details
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <div className="flex flex-col gap-8">
          {calendarGroups.length === 0 ? (
            <div className="rounded-lg bg-surface border border-line p-8 text-center flex flex-col items-center gap-3">
              <h2 className="font-headline text-headline-sm text-ink">No shows found</h2>
              <p className="font-body text-body-md text-ink-2">
                Follow artists from Discover or adjust your search query.
              </p>
            </div>
          ) : (
            calendarGroups.map(([month, monthEvents]) => (
              <section key={month} className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between border-b border-line pb-2">
                  <h2 className="font-headline text-headline-md text-ink">{month}</h2>
                  <span className="font-label text-label-md text-ink-2 tabular-nums">
                    {monthEvents.length} {monthEvents.length === 1 ? 'event' : 'events'}
                  </span>
                </div>
                <ul className="flex flex-col gap-2">
                  {monthEvents.map((ev) => {
                    const hasTicket = heldTickets.some((t) => t.eventId === ev.id);
                    return (
                      <li key={ev.id}>
                        <button
                          type="button"
                          onClick={() => onSelectEvent(ev.id)}
                          className="w-full text-left flex items-center justify-between gap-4 p-4 rounded-md bg-surface border border-line hover:bg-surface-2 transition-colors"
                        >
                          <div className="flex items-center gap-4 min-w-0">
                            <MediaImage
                              src={ev.image}
                              alt={ev.title}
                              className="w-20 h-14 rounded object-cover shrink-0"
                            />
                            <div className="flex flex-col gap-1 min-w-0">
                              <div className="flex items-center gap-2.5">
                                <span className="font-title text-title-md text-ink truncate">
                                  {ev.title}
                                </span>
                                {hasTicket && (
                                  <span className="font-label text-label-sm text-success uppercase tracking-wider shrink-0">
                                    Ticket Held
                                  </span>
                                )}
                              </div>
                              <span className="font-body text-body-sm text-ink-2 truncate">
                                {ev.venue} · {ev.dateLabel} · {ev.passNote ?? ev.timeLabel}
                              </span>
                            </div>
                          </div>
                          <span className="font-title text-title-md text-ink tabular-nums shrink-0">
                            {formatInr(ev.price)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </div>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { HeldTicket } from '../data/events';
import { MediaImage } from './MediaImage';

interface TicketPassModalProps {
  ticket: HeldTicket | null;
  onClose: () => void;
}

function buildQrMatrix(seed: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isEdge = r === 0 || r === 6 || c === 0 || c === 6;
        const isCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = isEdge || isCore;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inFinder =
        (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8);
      if (!inFinder) {
        hash ^= (r * 31 + c * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        grid[r][c] = (hash >>> 0) % 11 < 6;
      }
    }
  }
  return grid;
}

export const TicketPassModal: React.FC<TicketPassModalProps> = ({ ticket, onClose }) => {
  const [highContrast, setHighContrast] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const matrix = useMemo(() => buildQrMatrix(ticket?.qrSeed ?? 'TW-DEFAULT'), [ticket?.qrSeed]);

  if (!ticket) return null;

  const handleCopy = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(ticket.qrSeed).catch(() => {});
    }
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const handleDownloadCalendar = () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//TicketWave//India Events//EN',
      'BEGIN:VEVENT',
      `UID:${ticket.qrSeed}@ticketwave.in`,
      `SUMMARY:${ticket.eventTitle} (${ticket.tierName})`,
      `LOCATION:${ticket.venue}, ${ticket.city}`,
      `DESCRIPTION:Order #${ticket.orderNumber} · Pass ID: ${ticket.qrSeed} · Quantity: ${ticket.quantity}`,
      'DTSTART:20261212T020000Z',
      'DTEND:20261212T053000Z',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ticket.eventId}-ticketwave.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-ticket-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg bg-surface border border-line overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-32 w-full overflow-hidden">
          <MediaImage src={ticket.image} alt={ticket.eventTitle} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/50 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ticket pass"
            className="absolute top-3 right-3 w-9 h-9 rounded bg-background/80 text-ink border border-line flex items-center justify-center hover:bg-surface-2 transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
          <div className="absolute bottom-3 left-5 right-5 flex items-end justify-between gap-2">
            <div>
              <p className="font-label text-label-sm text-primary uppercase tracking-wider">Mobile QR Pass</p>
              <h2 id="qr-ticket-title" className="font-headline text-headline-md text-ink">
                {ticket.eventTitle}
              </h2>
            </div>
            <span className="font-label text-label-md text-success tabular-nums">
              {ticket.quantity} {ticket.quantity === 1 ? 'Ticket' : 'Tickets'}
            </span>
          </div>
        </div>

        <div className="p-6 flex flex-col gap-5">
          <div className="grid grid-cols-3 gap-3 border-b border-line pb-4">
            <div>
              <span className="block font-label text-label-sm text-ink-2 uppercase">Section</span>
              <span className="font-title text-title-md text-ink tabular-nums">{ticket.section}</span>
            </div>
            <div>
              <span className="block font-label text-label-sm text-ink-2 uppercase">Row</span>
              <span className="font-title text-title-md text-ink tabular-nums">{ticket.row}</span>
            </div>
            <div>
              <span className="block font-label text-label-sm text-ink-2 uppercase">Seat</span>
              <span className="font-title text-title-md text-ink tabular-nums">{ticket.seat}</span>
            </div>
          </div>

          <div className="flex flex-col items-center gap-3">
            <div
              className={`p-4 rounded-lg border transition-colors ${
                highContrast ? 'bg-white border-white' : 'bg-ink border-line'
              }`}
            >
              <svg
                viewBox="0 0 21 21"
                className="w-44 h-44"
                shapeRendering="crispEdges"
                aria-label={`QR code for ${ticket.eventTitle}`}
              >
                <rect width="21" height="21" fill="#FFFFFF" />
                {matrix.map((row, r) =>
                  row.map((filled, c) =>
                    filled ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#060606" /> : null
                  )
                )}
              </svg>
            </div>
            <div className="text-center">
              <p className="font-body text-body-sm text-ink tabular-nums">{ticket.qrSeed}</p>
              <p className="font-body text-body-sm text-ink-2 mt-0.5">
                {ticket.venue} · {ticket.dateLabel} · {ticket.timeLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 pt-2">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setHighContrast((v) => !v)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-surface-2 border border-line text-ink font-label text-label-md hover:border-ink-2 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">brightness_high</span>
                <span>{highContrast ? 'Normal Glow' : 'Scanner Bright'}</span>
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90 transition-opacity"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {copiedId ? 'check' : 'content_copy'}
                </span>
                <span>{copiedId ? 'Pass ID Copied' : 'Copy Pass ID'}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={handleDownloadCalendar}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-surface-2 border border-line text-ink-2 hover:text-ink font-label text-label-md transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">event</span>
              <span>Add Event to Calendar (.ics)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

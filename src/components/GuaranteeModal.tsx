import React from 'react';

interface GuaranteeModalProps {
  open: boolean;
  onClose: () => void;
}

export const GuaranteeModal: React.FC<GuaranteeModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guarantee-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-lg bg-surface border border-line p-6 flex flex-col gap-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded bg-primary-soft flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">shield</span>
            </div>
            <div>
              <h2 id="guarantee-modal-title" className="font-headline text-headline-md text-ink">
                TicketWave Guarantee
              </h2>
              <p className="font-body text-body-sm text-ink-2">India Verified Venue &amp; Festival Network</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guarantee details"
            className="w-9 h-9 rounded bg-surface-2 border border-line text-ink-2 hover:text-ink flex items-center justify-center transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="flex flex-col gap-4 border-t border-b border-line py-5">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-[20px] text-success mt-0.5" aria-hidden="true">verified</span>
            <div>
              <h3 className="font-title text-title-md text-ink">100% Authentic Entry</h3>
              <p className="font-body text-body-sm text-ink-2 mt-0.5">
                Every pass is verified with venue box offices across Mumbai, Bengaluru, New Delhi, and Goa.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-[20px] text-tertiary mt-0.5" aria-hidden="true">qr_code_2</span>
            <div>
              <h3 className="font-title text-title-md text-ink">PhonePe / UPI &amp; Mobile QR</h3>
              <p className="font-body text-body-sm text-ink-2 mt-0.5">
                Pay seamlessly in INR via PhonePe UPI QR or Box Office and receive your QR entry pass in Schedule.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-[20px] text-warning mt-0.5" aria-hidden="true">currency_exchange</span>
            <div>
              <h3 className="font-title text-title-md text-ink">Full INR Refund on Cancelled Shows</h3>
              <p className="font-body text-body-sm text-ink-2 mt-0.5">
                If an event is cancelled and not rescheduled, 100% of your ticket amount is refunded to your UPI/source account.
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};

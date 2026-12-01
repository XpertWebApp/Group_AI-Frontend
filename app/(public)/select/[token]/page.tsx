'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import axios from 'axios';

// ─── Types ───────────────────────────────────────────────────────────────────

interface HotelOption {
  hotelCode: string;
  hotelName: string | null;
  starRating: number | null;
  address: string | null;
  city: string | null;
  totalPrice: number;
  currency: string;
  nonRefundable: boolean;
  isHeld: boolean;
  optionEndsAt: string | null;
  cancellationDeadline: string | null;
  cancellationPolicy: string;
  requiresExplicitAcceptance: boolean;
}

interface SelectionState {
  proposalId: string;
  options: HotelOption[];
  selected: {
    hotelCode: string;
    hotelName: string | null;
    selectedAt: string;
    nonRefundable: boolean;
  } | null;
  priceHeldUntil: string | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function Stars({ count }: { count: number | null }) {
  if (!count) return null;
  return <span className="text-yellow-400">{'★'.repeat(Math.min(count, 5))}</span>;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function SelectionPage() {
  const { token } = useParams<{ token: string }>();

  const [state, setState] = useState<SelectionState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selecting, setSelecting] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    axios
      .get<{ success: boolean; data: SelectionState }>(`${API_BASE}/select/${token}`)
      .then((r) => setState(r.data.data))
      .catch(() => setError('This selection link is not valid or has already been used.'))
      .finally(() => setLoading(false));
  }, [token]);

  async function handleSelect(hotelCode: string, requiresAcceptance: boolean) {
    if (requiresAcceptance && !accepted[hotelCode]) return;
    setSelecting(hotelCode);
    try {
      await axios.post(`${API_BASE}/select/${token}`, {
        hotelCode,
        acceptTerms: accepted[hotelCode] ?? false,
      });
      setDone(hotelCode);
      // Refresh to show confirmed state
      const r = await axios.get<{ success: boolean; data: SelectionState }>(`${API_BASE}/select/${token}`);
      setState(r.data.data);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })
        ?.response?.data?.error?.message;
      if (msg === 'ALREADY_SELECTED') {
        setError('A selection has already been recorded for this offer.');
      } else {
        setError(msg ?? 'Something went wrong. Please try again or contact your travel consultant.');
      }
    } finally {
      setSelecting(null);
    }
  }

  // ── Loading / error states ──────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-sett-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !state) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-lg p-8 text-center">
          <div className="text-4xl mb-4">⚠️</div>
          <h1 className="text-xl font-bold text-sett-text-primary mb-2">Link not available</h1>
          <p className="text-sett-text-secondary">{error ?? 'This link is no longer valid.'}</p>
        </div>
      </div>
    );
  }

  // ── Already selected ────────────────────────────────────────────────────────

  if (state.selected) {
    const sel = state.selected;
    return (
      <div className="min-h-screen bg-sett-bg px-4 py-12">
        <div className="max-w-lg mx-auto">
          <div className="bg-white rounded-2xl shadow-lg p-8 text-center">
            <div className="text-5xl mb-4">✅</div>
            <h1 className="text-2xl font-bold text-sett-text-primary mb-2">Selection confirmed</h1>
            <p className="text-sett-text-secondary mb-4">
              You selected <strong>{sel.hotelName ?? sel.hotelCode}</strong> on {formatDate(sel.selectedAt)}.
              Your travel consultant will be in touch with next steps.
            </p>
            {state.priceHeldUntil && (
              <p className="text-sm text-sett-primary font-medium">
                Price held until {formatDate(state.priceHeldUntil)}.
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── Option list ─────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-sett-bg px-4 py-12">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-block mb-4">
            <span className="text-3xl font-bold tracking-tight text-sett-text-primary">S-E-T-T</span>
          </div>
          <h1 className="text-2xl font-bold text-sett-text-primary">Select your hotel</h1>
          <p className="text-sett-text-secondary mt-1">
            Please choose one option from your offer. Only one selection is possible.
          </p>
        </div>

        {/* Hotel cards */}
        {state.options.map((hotel) => {
          const isSelecting = selecting === hotel.hotelCode;
          const needsAcceptance = hotel.requiresExplicitAcceptance;
          const hasAccepted = !!accepted[hotel.hotelCode];
          const canSelect = !needsAcceptance || hasAccepted;

          return (
            <div
              key={hotel.hotelCode}
              className="bg-white rounded-2xl shadow-card border border-sett-border p-6 space-y-4"
            >
              {/* Name + stars */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-sett-text-primary">
                    {hotel.hotelName ?? hotel.hotelCode}
                  </h2>
                  <Stars count={hotel.starRating} />
                  {hotel.city && (
                    <p className="text-sm text-sett-text-secondary mt-0.5">{hotel.city}</p>
                  )}
                </div>
                <div className="text-right flex-shrink-0">
                  <span className="text-xl font-bold text-sett-text-primary">
                    {hotel.currency} {hotel.totalPrice.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Hold / pricing notice */}
              {hotel.isHeld ? (
                <div className="rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-800">
                  <strong>Price fixed</strong> — this hotel is held on option for you.
                  {hotel.optionEndsAt && (
                    <> The option expires on <strong>{formatDate(hotel.optionEndsAt)}</strong>.</>
                  )}
                </div>
              ) : (
                <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
                  No option possible. The price can change at any time until booked.
                </div>
              )}

              {/* Cancellation policy */}
              <p className="text-sm text-sett-text-secondary">{hotel.cancellationPolicy}</p>

              {/* Non-refundable acceptance */}
              {needsAcceptance && (
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5 w-4 h-4 accent-sett-primary"
                    checked={hasAccepted}
                    onChange={(e) => setAccepted((prev) => ({ ...prev, [hotel.hotelCode]: e.target.checked }))}
                  />
                  <span className="text-sm text-sett-text-secondary">
                    I understand this booking is <strong>non-refundable</strong> and cannot be cancelled or amended without charge.
                  </span>
                </label>
              )}

              {/* Select button */}
              <button
                type="button"
                disabled={!canSelect || isSelecting || !!selecting}
                onClick={() => handleSelect(hotel.hotelCode, needsAcceptance)}
                className="w-full py-3 px-6 rounded-lg font-semibold text-white bg-sett-primary hover:bg-sett-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {isSelecting ? 'Selecting…' : done === hotel.hotelCode ? 'Selected ✓' : 'Select this hotel'}
              </button>
            </div>
          );
        })}

        <p className="text-center text-xs text-sett-text-secondary pb-4">
          Questions? Contact your S-E-T-T travel consultant directly.
        </p>
      </div>
    </div>
  );
}

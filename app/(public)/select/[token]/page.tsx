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

// ─── Helpers ─────────────────────────────────────────────────────────────────

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function StarRow({ count }: { count: number | null }) {
  if (!count) return null;
  const filled = Math.min(Math.max(Math.round(count), 0), 5);
  return (
    <div className="flex gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <svg
          key={i}
          className={`w-3.5 h-3.5 ${i < filled ? 'text-amber-400' : 'text-gray-200'}`}
          fill="currentColor"
          viewBox="0 0 20 20"
        >
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  );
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
      // Optimistically show confirmation immediately — don't block on the GET.
      setState(prev => {
        if (!prev) return prev;
        const hotel = prev.options.find(h => h.hotelCode === hotelCode);
        return {
          ...prev,
          selected: {
            hotelCode,
            hotelName: hotel?.hotelName ?? null,
            selectedAt: new Date().toISOString(),
            nonRefundable: hotel?.nonRefundable ?? false,
          },
        };
      });
      // Refresh in background so priceHeldUntil and hold status are up to date.
      axios
        .get<{ success: boolean; data: SelectionState }>(`${API_BASE}/select/${token}`)
        .then(r => setState(r.data.data))
        .catch(() => {/* silent — optimistic state already shows confirmation */});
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

  // ── Loading ───────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#f7f9ee] to-[#edf2df] flex items-center justify-center">
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white shadow-lg mb-5">
            <div className="w-7 h-7 border-[3px] border-[#AAC737] border-t-transparent rounded-full animate-spin" />
          </div>
          <p className="text-sm text-gray-400 font-medium tracking-wide">Loading your offer…</p>
        </div>
      </div>
    );
  }

  // ── Error ─────────────────────────────────────────────────────────────────

  if (error || !state) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#f7f9ee] to-[#edf2df] flex items-center justify-center px-5">
        <div className="max-w-sm w-full">
          <div className="bg-white rounded-3xl shadow-xl overflow-hidden">
            <div className="bg-amber-400 px-8 py-8 text-center">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-white/20 mb-3">
                <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M5.07 19h13.86c1.54 0 2.5-1.667 1.73-3L13.73 4c-.77-1.333-2.69-1.333-3.46 0L3.34 16c-.77 1.333.19 3 1.73 3z" />
                </svg>
              </div>
              <h1 className="text-white font-bold text-lg">Link unavailable</h1>
            </div>
            <div className="px-8 py-7 text-center">
              <p className="text-sm text-gray-500 leading-relaxed">
                {error ?? 'This link is no longer valid.'}
              </p>
            </div>
          </div>
          <p className="text-center text-xs text-gray-400 mt-5 tracking-widest font-semibold">S·E·T·T</p>
        </div>
      </div>
    );
  }

  // ── Already selected ──────────────────────────────────────────────────────

  if (state.selected) {
    const sel = state.selected;
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#f7f9ee] to-[#edf2df] flex items-center justify-center px-5">
        <div className="max-w-sm w-full text-center">
          <div className="bg-white rounded-3xl shadow-xl overflow-hidden">
            <div className="bg-[#AAC737] px-8 py-10">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white/20 backdrop-blur-sm mb-4">
                <svg className="w-9 h-9 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h1 className="text-white text-xl font-bold">Selection confirmed!</h1>
              <p className="text-white/80 text-sm mt-1">Your choice has been recorded.</p>
            </div>
            <div className="px-8 py-7">
              <p className="font-bold text-gray-900 text-base">{sel.hotelName ?? sel.hotelCode}</p>
              <p className="text-xs text-gray-400 mt-1 mb-5">
                Selected on {formatDate(sel.selectedAt)}
              </p>
              {state.priceHeldUntil && (
                <div className="rounded-xl bg-[#f7f9ee] border border-[#AAC737]/30 px-4 py-3 mb-5">
                  <p className="text-sm text-[#5a6e1a] font-medium">
                    Price held until{' '}
                    <span className="font-bold">{formatDate(state.priceHeldUntil)}</span>
                  </p>
                </div>
              )}
              <p className="text-xs text-gray-400 leading-relaxed">
                Your travel consultant will be in touch with next steps shortly.
              </p>
            </div>
          </div>
          <p className="text-center text-xs tracking-widest font-bold text-[#AAC737]/70 mt-6">S·E·T·T</p>
        </div>
      </div>
    );
  }

  // ── Option list ───────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#f7f9ee] via-white to-[#edf2df]">

      {/* Sticky top bar */}
      <div className="bg-white/80 backdrop-blur-md border-b border-gray-100 sticky top-0 z-20">
        <div className="max-w-2xl mx-auto px-5 h-14 flex items-center justify-between">
          <span className="text-base font-black tracking-widest text-[#AAC737]">S·E·T·T</span>
          <span className="text-[11px] font-semibold text-gray-400 bg-gray-100 px-3 py-1 rounded-full tracking-wide uppercase">
            Group Travel
          </span>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 sm:px-5 py-8 space-y-4">

        {/* Intro */}
        <div className="text-center pt-2 pb-3">
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight mb-2">
            Choose your hotel
          </h1>
          <p className="text-sm text-gray-500 max-w-sm mx-auto leading-relaxed">
            Your travel consultant prepared{' '}
            <span className="font-semibold text-gray-700">
              {state.options.length} option{state.options.length !== 1 ? 's' : ''}
            </span>{' '}
            for your group. Select one to confirm your preference.
          </p>
        </div>

        {/* Hotel cards */}
        {state.options.map((hotel) => {
          const isSelecting = selecting === hotel.hotelCode;
          const needsAcceptance = hotel.requiresExplicitAcceptance;
          const hasAccepted = !!accepted[hotel.hotelCode];
          const canSelect = !needsAcceptance || hasAccepted;
          const isNonRefundable = hotel.nonRefundable || needsAcceptance;
          const isDisabled = !!selecting && !isSelecting;

          return (
            <div
              key={hotel.hotelCode}
              className="bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow overflow-hidden"
            >
              {/* Top colour strip */}
              <div
                className={`h-1 w-full ${isNonRefundable ? 'bg-orange-400' : 'bg-[#AAC737]'}`}
              />

              <div className="p-5 sm:p-6 space-y-4">

                {/* Row 1: avatar + name + badge */}
                <div className="flex items-start gap-4">
                  {/* Initial avatar */}
                  <div className="flex-shrink-0 w-11 h-11 rounded-xl bg-gradient-to-br from-[#AAC737]/20 to-[#8fa82e]/30 flex items-center justify-center">
                    <span className="text-[#4d6218] font-black text-base">
                      {(hotel.hotelName ?? hotel.hotelCode).charAt(0).toUpperCase()}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0">
                    {/* Name + cancellation badge in same row */}
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <h2 className="font-bold text-gray-900 text-base sm:text-lg leading-snug">
                        {hotel.hotelName ?? hotel.hotelCode}
                      </h2>
                      {isNonRefundable ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-orange-50 text-orange-600 border border-orange-200 px-2.5 py-0.5 rounded-full whitespace-nowrap flex-shrink-0">
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M5.07 19h13.86c1.54 0 2.5-1.667 1.73-3L13.73 4c-.77-1.333-2.69-1.333-3.46 0L3.34 16c-.77 1.333.19 3 1.73 3z" />
                          </svg>
                          Non-refundable
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-green-50 text-green-700 border border-green-200 px-2.5 py-0.5 rounded-full whitespace-nowrap flex-shrink-0">
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          Free cancellation
                        </span>
                      )}
                    </div>

                    {/* Stars */}
                    {hotel.starRating && (
                      <div className="mt-1.5">
                        <StarRow count={hotel.starRating} />
                      </div>
                    )}

                    {/* City */}
                    {hotel.city && (
                      <div className="flex items-center gap-1 mt-1.5">
                        <svg className="w-3 h-3 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a2 2 0 01-2.828 0l-4.244-4.243a8 8 0 1111.314 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                        <span className="text-xs text-gray-400">{hotel.city}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Row 2: price + hold status */}
                <div className="grid grid-cols-2 gap-3">
                  {/* Price tile */}
                  <div className="col-span-1 bg-gray-50 rounded-xl px-4 py-3">
                    <p className="text-[11px] text-gray-400 font-medium uppercase tracking-wide mb-0.5">
                      Total price
                    </p>
                    <p className="text-xl font-black text-gray-900 leading-none">
                      {hotel.currency}{' '}
                      {hotel.totalPrice.toLocaleString('en-GB', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </p>
                  </div>

                  {/* Hold status tile */}
                  {hotel.isHeld ? (
                    <div className="col-span-1 bg-[#f7f9ee] border border-[#AAC737]/30 rounded-xl px-4 py-3">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <svg className="w-3.5 h-3.5 text-[#AAC737] flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                        </svg>
                        <p className="text-[11px] font-semibold text-[#4d6218] uppercase tracking-wide">
                          Price fixed
                        </p>
                      </div>
                      <p className="text-xs text-gray-500">
                        {hotel.optionEndsAt
                          ? `Until ${formatDate(hotel.optionEndsAt)}`
                          : 'Held on option'}
                      </p>
                    </div>
                  ) : (
                    <div className="col-span-1 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <svg className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <p className="text-[11px] font-semibold text-amber-700 uppercase tracking-wide">
                          Live price
                        </p>
                      </div>
                      <p className="text-xs text-amber-600">May change until booked</p>
                    </div>
                  )}
                </div>

                {/* Row 3: Cancellation deadline + policy */}
                {(hotel.cancellationDeadline || hotel.cancellationPolicy) && (
                  <div className="border-t border-gray-100 pt-3 space-y-1.5">
                    {hotel.cancellationDeadline && !isNonRefundable && (
                      <div className="flex items-center gap-2">
                        <svg className="w-3.5 h-3.5 text-green-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        <p className="text-xs text-gray-600">
                          Free cancellation until{' '}
                          <span className="font-semibold text-gray-800">
                            {formatDate(hotel.cancellationDeadline)}
                          </span>
                        </p>
                      </div>
                    )}
                    {hotel.cancellationPolicy && (
                      <p className="text-xs text-gray-400 leading-relaxed">
                        {hotel.cancellationPolicy}
                      </p>
                    )}
                  </div>
                )}

                {/* Row 4: Non-refundable acceptance */}
                {needsAcceptance && (
                  <label className="flex items-start gap-3 cursor-pointer p-4 bg-orange-50 rounded-xl border border-orange-200 group">
                    {/* Custom checkbox */}
                    <div className="relative flex-shrink-0 mt-0.5">
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={hasAccepted}
                        onChange={(e) =>
                          setAccepted((prev) => ({ ...prev, [hotel.hotelCode]: e.target.checked }))
                        }
                      />
                      <div
                        className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all ${
                          hasAccepted
                            ? 'bg-orange-500 border-orange-500'
                            : 'border-orange-300 bg-white group-hover:border-orange-400'
                        }`}
                      >
                        {hasAccepted && (
                          <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </div>
                    </div>
                    <span className="text-xs text-orange-800 leading-relaxed">
                      I understand this booking is{' '}
                      <strong>non-refundable</strong> and cannot be cancelled or
                      amended without charge.
                    </span>
                  </label>
                )}

                {/* Row 5: Select button */}
                <button
                  type="button"
                  disabled={!canSelect || isSelecting || isDisabled}
                  onClick={() => handleSelect(hotel.hotelCode, needsAcceptance)}
                  className={`w-full py-3.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all duration-200 ${
                    done === hotel.hotelCode
                      ? 'bg-[#AAC737] text-white cursor-default'
                      : isSelecting
                      ? 'bg-[#AAC737]/70 text-white cursor-wait'
                      : canSelect && !isDisabled
                      ? 'bg-[#AAC737] hover:bg-[#9ab52e] text-white shadow-sm hover:shadow active:scale-[0.98]'
                      : needsAcceptance && !hasAccepted
                      ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                      : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  }`}
                >
                  {isSelecting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Confirming…
                    </>
                  ) : done === hotel.hotelCode ? (
                    <>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      Selected
                    </>
                  ) : needsAcceptance && !hasAccepted ? (
                    'Accept the terms above to continue'
                  ) : (
                    'Select this hotel'
                  )}
                </button>

              </div>
            </div>
          );
        })}

        {/* Footer */}
        <div className="text-center pt-4 pb-10 space-y-2">
          <p className="text-xs text-gray-400">
            Questions? Contact your S·E·T·T travel consultant directly.
          </p>
          <p className="text-xs font-black tracking-widest text-[#AAC737]/50 mt-1">S·E·T·T</p>
        </div>
      </div>
    </div>
  );
}

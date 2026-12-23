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
  isBooked?: boolean;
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
  /** Language the offer was sent in. The page follows it (SoW 8.6). */
  language?: 'en' | 'de';
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

type Lang = 'en' | 'de';

// One source for every text on this page, in the two offer languages
// (SoW 8.6: "The selection page is in English and German, like the offer").
// Both the options list and the "Selection confirmed" screen read from here,
// so they always say the same thing. noOptionTitle + noOptionBody is the R4
// note from the signed Scope of Work, word for word in English.
const TEXT = {
  en: {
    loading: 'Loading your offer…',
    linkUnavailable: 'Link unavailable',
    linkInvalid: 'This selection link is not valid or has already been used.',
    linkNoLongerValid: 'This link is no longer valid.',
    alreadySelected: 'A selection has already been recorded for this offer.',
    genericError: 'Something went wrong. Please try again or contact your travel consultant.',
    confirmedTitle: 'Selection confirmed!',
    confirmedSub: 'Your choice has been recorded.',
    selectedOn: 'Selected on',
    nextSteps: 'Your travel consultant will be in touch with next steps shortly.',
    groupTravel: 'Group Travel',
    chooseHotel: 'Choose your hotel',
    introBefore: 'Your travel consultant prepared',
    optionOne: 'option',
    optionMany: 'options',
    introAfter: 'for your group. Select one to confirm your preference.',
    nonRefundable: 'Non-refundable',
    freeCancellation: 'Free cancellation',
    totalPrice: 'Total price',
    priceFixed: 'Price fixed',
    priceFixedUntil: 'Price fixed until',
    until: 'Until',
    heldOnOption: 'Held on option',
    noOptionTitle: 'No option possible',
    noOptionBody: 'The price can change at any time until booked.',
    freeCancellationUntil: 'Free cancellation until',
    nonRefundablePolicy: 'Non-refundable. This booking cannot be cancelled or amended without charge.',
    deadlineTbc: 'Free cancellation, deadline to be confirmed.',
    acceptBefore: 'I understand this booking is',
    acceptStrong: 'non-refundable',
    acceptAfter: 'and cannot be cancelled or amended without charge.',
    confirming: 'Confirming…',
    selected: 'Selected',
    acceptToContinue: 'Accept the terms above to continue',
    selectHotel: 'Select this hotel',
    questions: 'Questions? Contact your S·E·T·T travel consultant directly.',
  },
  de: {
    loading: 'Ihr Angebot wird geladen…',
    linkUnavailable: 'Link nicht verfügbar',
    linkInvalid: 'Dieser Auswahl-Link ist ungültig oder wurde bereits verwendet.',
    linkNoLongerValid: 'Dieser Link ist nicht mehr gültig.',
    alreadySelected: 'Für dieses Angebot wurde bereits eine Auswahl getroffen.',
    genericError: 'Etwas ist schiefgelaufen. Bitte versuchen Sie es erneut oder wenden Sie sich an Ihre Reiseberatung.',
    confirmedTitle: 'Auswahl bestätigt!',
    confirmedSub: 'Ihre Auswahl wurde gespeichert.',
    selectedOn: 'Ausgewählt am',
    nextSteps: 'Ihre Reiseberatung meldet sich in Kürze mit den nächsten Schritten.',
    groupTravel: 'Gruppenreisen',
    chooseHotel: 'Wählen Sie Ihr Hotel',
    introBefore: 'Ihre Reiseberatung hat',
    optionOne: 'Option',
    optionMany: 'Optionen',
    introAfter: 'für Ihre Gruppe vorbereitet. Bitte wählen Sie eine aus, um Ihre Wahl zu bestätigen.',
    nonRefundable: 'Nicht erstattbar',
    freeCancellation: 'Kostenfreie Stornierung',
    totalPrice: 'Gesamtpreis',
    priceFixed: 'Preis fest',
    priceFixedUntil: 'Preis fest bis',
    until: 'Bis',
    heldOnOption: 'Auf Option gehalten',
    noOptionTitle: 'Keine Option möglich',
    noOptionBody: 'Der Preis kann sich bis zur Buchung jederzeit ändern.',
    freeCancellationUntil: 'Kostenfreie Stornierung bis',
    nonRefundablePolicy: 'Nicht erstattbar. Diese Buchung kann nicht kostenfrei storniert oder geändert werden.',
    deadlineTbc: 'Kostenfreie Stornierung, Frist wird noch bestätigt.',
    acceptBefore: 'Mir ist bewusst, dass diese Buchung',
    acceptStrong: 'nicht erstattbar',
    acceptAfter: 'ist und nicht kostenfrei storniert oder geändert werden kann.',
    confirming: 'Wird bestätigt…',
    selected: 'Ausgewählt',
    acceptToContinue: 'Bitte bestätigen Sie die obigen Bedingungen',
    selectHotel: 'Dieses Hotel wählen',
    questions: 'Fragen? Wenden Sie sich direkt an Ihre S·E·T·T Reiseberatung.',
  },
} as const;

/** Before the offer has loaded, follow the browser; afterwards, the offer. */
function browserLang(): Lang {
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('de')) return 'de';
  return 'en';
}

// Dates are shown in UTC, the time zone WBE gives deadlines in, so every
// customer sees the same date as the supplier's own cancellation text
// (before, a browser in India showed 11 April for a 10 April 20:00 UTC
// deadline).
function formatDate(iso: string | null, lang: Lang): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatPrice(amount: number, lang: Lang): string {
  return amount.toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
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
  const lang: Lang = state?.language ?? browserLang();
  const t = TEXT[lang];

  useEffect(() => {
    if (!token) return;
    axios
      .get<{ success: boolean; data: SelectionState }>(`${API_BASE}/select/${token}`)
      .then((r) => setState(r.data.data))
      .catch(() => setError('LINK_INVALID'))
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
      // The API sends the code either as `error: "CODE"` or `error: { code }`.
      // Only known codes are shown; backend text is English and never shown raw.
      const data = (err as { response?: { data?: { error?: string | { code?: string } } } })
        ?.response?.data;
      const code = typeof data?.error === 'string' ? data.error : data?.error?.code;
      setError(code === 'ALREADY_SELECTED' ? 'ALREADY_SELECTED' : 'GENERIC');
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
          <p className="text-sm text-gray-400 font-medium tracking-wide">{t.loading}</p>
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
              <h1 className="text-white font-bold text-lg">{t.linkUnavailable}</h1>
            </div>
            <div className="px-8 py-7 text-center">
              <p className="text-sm text-gray-500 leading-relaxed">
                {error === 'LINK_INVALID'
                  ? t.linkInvalid
                  : error === 'ALREADY_SELECTED'
                    ? t.alreadySelected
                    : error === 'GENERIC'
                      ? t.genericError
                      : error ?? t.linkNoLongerValid}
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
    // The price of a held hotel is fixed until its option ends (R3, R5).
    // A hotel without a hold has no fixed price (R4).
    const selectedOption = state.options.find(o => o.hotelCode === sel.hotelCode);
    const heldUntil = selectedOption?.isHeld ? selectedOption.optionEndsAt : null;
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
              <h1 className="text-white text-xl font-bold">{t.confirmedTitle}</h1>
              <p className="text-white/80 text-sm mt-1">{t.confirmedSub}</p>
            </div>
            <div className="px-8 py-7">
              <p className="font-bold text-gray-900 text-base">{sel.hotelName ?? sel.hotelCode}</p>
              <p className="text-xs text-gray-400 mt-1 mb-5">
                {t.selectedOn} {formatDate(sel.selectedAt, lang)}
              </p>
              {selectedOption?.isBooked ? null : heldUntil ? (
                <div className="rounded-xl bg-[#f7f9ee] border border-[#AAC737]/30 px-4 py-3 mb-5">
                  <p className="text-sm text-[#5a6e1a] font-medium">
                    {t.priceFixedUntil}{' '}
                    <span className="font-bold">{formatDate(heldUntil, lang)}</span>
                  </p>
                </div>
              ) : (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 mb-5">
                  <p className="text-sm text-amber-700 font-medium">
                    {t.noOptionTitle}. {t.noOptionBody}
                  </p>
                </div>
              )}
              <p className="text-xs text-gray-400 leading-relaxed">
                {t.nextSteps}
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
            {t.groupTravel}
          </span>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 sm:px-5 py-8 space-y-4">

        {/* Intro */}
        <div className="text-center pt-2 pb-3">
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight mb-2">
            {t.chooseHotel}
          </h1>
          <p className="text-sm text-gray-500 max-w-sm mx-auto leading-relaxed">
            {t.introBefore}{' '}
            <span className="font-semibold text-gray-700">
              {state.options.length} {state.options.length === 1 ? t.optionOne : t.optionMany}
            </span>{' '}
            {t.introAfter}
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
                          {t.nonRefundable}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-green-50 text-green-700 border border-green-200 px-2.5 py-0.5 rounded-full whitespace-nowrap flex-shrink-0">
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          {t.freeCancellation}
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
                      {t.totalPrice}
                    </p>
                    <p className="text-xl font-black text-gray-900 leading-none">
                      {hotel.currency}{' '}
                      {formatPrice(hotel.totalPrice, lang)}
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
                          {t.priceFixed}
                        </p>
                      </div>
                      <p className="text-xs text-gray-500">
                        {hotel.optionEndsAt
                          ? `${t.until} ${formatDate(hotel.optionEndsAt, lang)}`
                          : t.heldOnOption}
                      </p>
                    </div>
                  ) : (
                    <div className="col-span-1 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <svg className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <p className="text-[11px] font-semibold text-amber-700 uppercase tracking-wide">
                          {t.noOptionTitle}
                        </p>
                      </div>
                      <p className="text-xs text-amber-600">{t.noOptionBody}</p>
                    </div>
                  )}
                </div>

                {/* Row 3: Cancellation deadline + policy */}
                {/* The deadline row already shows the date; the policy line is
                    only needed for non-refundable rates or an unknown deadline,
                    so the card never shows the same deadline twice. */}
                {(hotel.cancellationDeadline || isNonRefundable) && (
                  <div className="border-t border-gray-100 pt-3 space-y-1.5">
                    {hotel.cancellationDeadline && !isNonRefundable && (
                      <div className="flex items-center gap-2">
                        <svg className="w-3.5 h-3.5 text-green-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        <p className="text-xs text-gray-600">
                          {t.freeCancellationUntil}{' '}
                          <span className="font-semibold text-gray-800">
                            {formatDate(hotel.cancellationDeadline, lang)}
                          </span>
                        </p>
                      </div>
                    )}
                    {(isNonRefundable || !hotel.cancellationDeadline) && (
                      <p className="text-xs text-gray-400 leading-relaxed">
                        {isNonRefundable ? t.nonRefundablePolicy : t.deadlineTbc}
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
                      {t.acceptBefore}{' '}
                      <strong>{t.acceptStrong}</strong> {t.acceptAfter}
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
                      {t.confirming}
                    </>
                  ) : done === hotel.hotelCode ? (
                    <>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      {t.selected}
                    </>
                  ) : needsAcceptance && !hasAccepted ? (
                    t.acceptToContinue
                  ) : (
                    t.selectHotel
                  )}
                </button>

              </div>
            </div>
          );
        })}

        {/* Footer */}
        <div className="text-center pt-4 pb-10 space-y-2">
          <p className="text-xs text-gray-400">
            {t.questions}
          </p>
          <p className="text-xs font-black tracking-widest text-[#AAC737]/50 mt-1">S·E·T·T</p>
        </div>
      </div>
    </div>
  );
}

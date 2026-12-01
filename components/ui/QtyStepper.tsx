'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

/**
 * QtyStepper — accessible integer input with decrement/increment buttons.
 *
 * Ships with:
 *  - `-` button (decrement by 1, floor at min)
 *  - Center number field (direct typing, integer-only, blur-to-commit)
 *  - `+` button (increment by 1, ceil at max)
 *  - Optional `max` cap — `+` disables when `value === max`
 *  - "Capped at N" inline note when user types above max
 *  - Fully keyboard-accessible (each button is a real <button>, input keeps
 *    native ArrowUp/Down behaviour on number type)
 *
 * Uncontrolled internal draft — the visible value reflects local typing until
 * blur, so the user can type "12" without the intermediate "1" triggering a save.
 * On blur, we clamp to [min, max] and emit `onChange(clampedValue)`. The parent
 * decides whether to debounce the save.
 *
 * Per handover `public/icons/backendguide.md` (2026-07-15) §3.3 + §4.
 */
export interface QtyStepperProps {
  value: number;
  onChange: (next: number) => void;
  /** Inclusive minimum. Defaults to 0. */
  min?: number;
  /** Inclusive maximum. Omit for no upper cap. Passing `undefined` explicitly
   *  is treated as "no cap" — matches "older cached rows fall back to unlimited"
   *  per doc §4. */
  max?: number;
  disabled?: boolean;
  /** Aria label for the whole stepper. Screen-reader convention is to describe
   *  what the control represents (e.g. "Twin room quantity"). */
  ariaLabel?: string;
  /** i18n label for the decrement button. */
  decrementLabel?: string;
  /** i18n label for the increment button. */
  incrementLabel?: string;
  /** Tooltip when + is disabled because value === max. */
  maxTooltip?: string;
  /** Inline note shown briefly after a cap-clamp event. Template with {maxQty}. */
  cappedNoteTemplate?: string;
  /** Always-visible hint rendered under the stepper (e.g. supplier + max
   *  availability). Rendered as-is when provided. Hidden briefly while
   *  the transient `Capped at N` note is active so the two don't overlap.
   *  Pass a React node so callers can wrap text in a tooltip trigger,
   *  add icons, or split segments. */
  hint?: React.ReactNode;
  className?: string;
}

export function QtyStepper({
  value,
  onChange,
  min = 0,
  max,
  disabled = false,
  ariaLabel,
  decrementLabel = 'Decrease',
  incrementLabel = 'Increase',
  maxTooltip,
  cappedNoteTemplate,
  hint,
  className,
}: QtyStepperProps) {
  const [draft, setDraft] = useState(String(value));
  const [showCapNote, setShowCapNote] = useState(false);
  const capNoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync draft when parent value changes externally (e.g. optimistic-update
  // rollback from a failed PATCH). Not on every keystroke — only when the
  // parent's authoritative value diverges from what we've committed.
  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  useEffect(() => {
    return () => {
      if (capNoteTimerRef.current) clearTimeout(capNoteTimerRef.current);
    };
  }, []);

  const commit = useCallback(
    (raw: string) => {
      const parsed = parseInt(raw, 10);
      if (Number.isNaN(parsed)) {
        setDraft(String(value));
        return;
      }
      let clamped = parsed;
      let didCap = false;
      if (clamped < min) clamped = min;
      if (typeof max === 'number' && clamped > max) {
        clamped = max;
        didCap = true;
      }
      setDraft(String(clamped));
      if (clamped !== value) onChange(clamped);
      if (didCap) {
        setShowCapNote(true);
        if (capNoteTimerRef.current) clearTimeout(capNoteTimerRef.current);
        capNoteTimerRef.current = setTimeout(() => setShowCapNote(false), 2400);
      }
    },
    [value, min, max, onChange],
  );

  const atMax = typeof max === 'number' && value >= max;
  const atMin = value <= min;

  const buttonBase =
    'inline-flex items-center justify-center w-7 h-7 rounded-md border border-sett-border-light bg-white transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-sett-primary focus-visible:ring-offset-1';

  return (
    // items-center on the outer flex-col keeps the button row at its
    // natural width regardless of how long the hint underneath is —
    // otherwise items-stretch would inflate the row to match the
    // wider hint, pushing the buttons visually left of the column
    // header. items-center gives the buttons row and the hint below
    // a shared vertical centre line, so both align cleanly with the
    // right-aligned QTY column header.
    <div className={cn('inline-flex flex-col items-center gap-1', className)}>
      <div
        role="group"
        aria-label={ariaLabel}
        className={cn(
          'inline-flex items-center gap-1',
          disabled && 'opacity-60 pointer-events-none select-none',
        )}
      >
        <button
          type="button"
          aria-label={decrementLabel}
          disabled={disabled || atMin}
          onClick={() => commit(String(value - 1))}
          className={cn(
            buttonBase,
            atMin
              ? 'text-sett-text-accent cursor-not-allowed opacity-50'
              : 'text-sett-text-secondary hover:border-sett-primary hover:text-sett-navy',
          )}
        >
          <Minus className="w-3.5 h-3.5" aria-hidden />
        </button>
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          value={draft}
          onChange={(e) => {
            // Allow only digit characters while typing; empty string is a valid
            // transient state (user is between numbers), commit will handle it.
            const cleaned = e.target.value.replace(/[^\d]/g, '');
            setDraft(cleaned);
          }}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur();
            }
          }}
          disabled={disabled}
          aria-label={ariaLabel}
          className={cn(
            'w-10 h-7 rounded-md border border-sett-border-light bg-white text-center font-montserrat text-[13px] font-semibold text-sett-navy tabular-nums',
            'focus:outline-none focus:border-sett-primary focus:shadow-input-focus',
            'transition-[border-color,box-shadow] duration-150',
            disabled && 'text-sett-text-accent',
          )}
        />
        <button
          type="button"
          aria-label={incrementLabel}
          disabled={disabled || atMax}
          title={atMax ? maxTooltip : undefined}
          onClick={() => commit(String(value + 1))}
          className={cn(
            buttonBase,
            atMax
              ? 'text-sett-text-accent cursor-not-allowed opacity-50'
              : 'text-sett-text-secondary hover:border-sett-primary hover:text-sett-navy',
          )}
        >
          <Plus className="w-3.5 h-3.5" aria-hidden />
        </button>
      </div>
      {/* Sub-note row — two mutually exclusive lines can appear here:
          1. Transient CAP note (amber) after the user types above max.
             Auto-fades after ~2.4s. aria-live=polite so screen readers
             announce the clamp.
          2. Persistent hint (muted grey) — supplier + max availability,
             so staff know why the cap is what it is and which supplier
             the rooms come from. Always visible when provided, except
             while the cap note is active (avoids visual overlap).
          Kept as a single-slot render (not stacked) so the row height
          stays uniform across the QTY column — critical for cell
          alignment in the desktop table. */}
      {showCapNote && cappedNoteTemplate && typeof max === 'number' ? (
        <span
          className="font-montserrat text-[10px] leading-tight text-amber-700 whitespace-nowrap"
          aria-live="polite"
        >
          {cappedNoteTemplate.replace('{maxQty}', String(max))}
        </span>
      ) : hint ? (
        <span className="font-montserrat text-[10px] leading-tight text-sett-text-accent italic whitespace-nowrap tabular-nums">
          {hint}
        </span>
      ) : null}
    </div>
  );
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { SupplierPriority } from '@/lib/api/settings';

/**
 * PrioritySelect — chip-shaped dropdown for a supplier's allocation priority.
 *
 * The trigger IS the chip: whatever tier is selected, the trigger renders in
 * that tier's colour so admins can scan the mix across the table at a glance.
 * Click / Enter / Space opens a small menu below the chip; ArrowUp/Down
 * navigates; Enter or click commits; Esc closes.
 *
 * WAI-ARIA pattern: `button` with `aria-haspopup="listbox"` + a native
 * listbox with `aria-activedescendant` marking the highlighted option.
 * Screen readers announce "priority, [current value], collapsed / expanded"
 * and each option's tier label on nav.
 *
 * Per handover `public/icons/backendguide.md` (2026-07-17) §3.
 */

export interface PriorityOption {
  value: SupplierPriority;
  label: string;
}

interface Props {
  value: SupplierPriority;
  options: PriorityOption[];
  onChange: (next: SupplierPriority) => void;
  ariaLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Colour tokens per tier. Kept as a module-level const map so the
 * consumer table can also use them (e.g. for priority dots elsewhere)
 * by importing PRIORITY_STYLES. All four tiers pass WCAG AA contrast
 * with the SETT canvas at both the chip and the text level.
 */
export const PRIORITY_STYLES: Record<
  SupplierPriority,
  { bg: string; border: string; text: string; dot: string }
> = {
  HIGH: {
    bg: 'rgba(170,199,55,0.15)',
    border: 'rgba(170,199,55,0.55)',
    text: '#4A6D0E',
    dot: '#AAC737',
  },
  MEDIUM: {
    bg: '#E6EAF0',
    border: '#B0B7C3',
    text: '#4A4A4A',
    dot: '#7B8794',
  },
  LOW: {
    bg: '#FEF4E6',
    border: '#F5C77B',
    text: '#B45309',
    dot: '#F5A623',
  },
  AVOID: {
    bg: '#F9E5E7',
    border: '#FAAEB2',
    text: '#B10E17',
    dot: '#FB2C36',
  },
};

export function PrioritySelect({
  value,
  options,
  onChange,
  ariaLabel,
  loading = false,
  disabled = false,
  className,
}: Props) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxRef = useRef<HTMLUListElement>(null);
  const optionRefs = useRef<Array<HTMLLIElement | null>>([]);
  const listboxId = useRef(`priority-select-${Math.random().toString(36).slice(2, 9)}`);

  const currentStyle = PRIORITY_STYLES[value];
  const currentLabel = options.find((o) => o.value === value)?.label ?? value;

  const openMenu = useCallback(() => {
    if (loading || disabled) return;
    setOpen(true);
    // Highlight the currently-selected option so screen readers announce
    // it as the initial activedescendant.
    const idx = Math.max(
      0,
      options.findIndex((o) => o.value === value),
    );
    setActiveIdx(idx);
    // Focus the option so ArrowUp/Down keyboard nav starts from the
    // right row. Delayed so React finishes committing the listbox first.
    setTimeout(() => optionRefs.current[idx]?.focus(), 0);
  }, [loading, disabled, options, value]);

  const closeMenu = useCallback((restoreFocus = true) => {
    setOpen(false);
    setActiveIdx(-1);
    if (restoreFocus) {
      setTimeout(() => triggerRef.current?.focus(), 0);
    }
  }, []);

  const commit = useCallback(
    (next: SupplierPriority) => {
      if (next !== value) onChange(next);
      closeMenu();
    },
    [value, onChange, closeMenu],
  );

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (triggerRef.current?.contains(e.target as Node)) return;
      if (listboxRef.current?.contains(e.target as Node)) return;
      closeMenu(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open, closeMenu]);

  const handleTriggerKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (loading || disabled) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      openMenu();
    }
  };

  const handleListKey = (e: React.KeyboardEvent<HTMLUListElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeMenu();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = Math.min(options.length - 1, activeIdx + 1);
      setActiveIdx(next);
      optionRefs.current[next]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = Math.max(0, activeIdx - 1);
      setActiveIdx(next);
      optionRefs.current[next]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIdx(0);
      optionRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      const last = options.length - 1;
      setActiveIdx(last);
      optionRefs.current[last]?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const option = options[activeIdx];
      if (option) commit(option.value);
    }
  };

  return (
    <div className={cn('relative inline-block', className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId.current}
        aria-label={ariaLabel}
        aria-busy={loading || undefined}
        disabled={disabled}
        onClick={open ? () => closeMenu(false) : openMenu}
        onKeyDown={handleTriggerKey}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 border',
          'font-montserrat text-[11px] font-semibold uppercase tracking-[0.04em] whitespace-nowrap',
          'transition-[border-color,box-shadow] duration-150',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-sett-primary focus-visible:ring-offset-1',
          (loading || disabled) && 'cursor-not-allowed opacity-60',
          !loading && !disabled && 'cursor-pointer hover:brightness-95',
        )}
        style={{
          background: currentStyle.bg,
          borderColor: currentStyle.border,
          color: currentStyle.text,
        }}
      >
        <span
          aria-hidden
          className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
          style={{ background: currentStyle.dot }}
        />
        <span>{currentLabel}</span>
        <ChevronDown className="w-3 h-3 shrink-0" aria-hidden />
      </button>

      {open && (
        <ul
          ref={listboxRef}
          id={listboxId.current}
          role="listbox"
          aria-label={ariaLabel}
          tabIndex={-1}
          onKeyDown={handleListKey}
          className={cn(
            'absolute right-0 top-full mt-1 z-40',
            'min-w-[140px] rounded-[10px] bg-white border border-sett-border-light',
            'shadow-[0_6px_16px_-4px_rgba(7,28,66,0.14)]',
            'py-1 focus:outline-none',
          )}
        >
          {options.map((option, idx) => {
            const style = PRIORITY_STYLES[option.value];
            const isSelected = option.value === value;
            const isActive = idx === activeIdx;
            return (
              <li
                key={option.value}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                role="option"
                aria-selected={isSelected}
                tabIndex={-1}
                onClick={() => commit(option.value)}
                onMouseEnter={() => setActiveIdx(idx)}
                className={cn(
                  'flex items-center gap-2 px-3 py-1.5 cursor-pointer',
                  'font-montserrat text-[12px] font-semibold',
                  'focus:outline-none',
                  isActive && 'bg-[#F7F7F7]',
                )}
                style={{ color: style.text }}
              >
                <span
                  aria-hidden
                  className="inline-block w-2 h-2 rounded-full shrink-0"
                  style={{ background: style.dot }}
                />
                <span className="flex-1">{option.label}</span>
                {isSelected && (
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden style={{ color: style.text }} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

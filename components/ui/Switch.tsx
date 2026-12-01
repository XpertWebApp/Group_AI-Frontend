'use client';

import { cn } from '@/lib/utils/cn';

/**
 * Accessible brand-styled binary switch. Semantic pattern:
 * `<button role="switch" aria-checked={checked}>` — the WAI-ARIA
 * best practice for a two-state control that isn't a form checkbox.
 * Screen readers announce "switch, on" or "switch, off", and the
 * aria-label describes the action the click will take (per the
 * handover: "Enable {name}" / "Disable {name}").
 *
 * Visual:
 * - ON: brand-green track (§5.1 primary), white thumb slid right
 * - OFF: muted grey track, white thumb at left
 * - LOADING: same visual as its target state (optimistic update) but
 *   with a small dim + disabled cursor so a second click is ignored
 * - DISABLED: 40% opacity + not-allowed cursor
 *
 * Sized for use in table Actions columns — width 40px, height 22px,
 * thumb 18px. Larger callers can override via `className`.
 */
export interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Describes the ACTION the click will take (e.g. "Enable HotelBeds ApiTude"). */
  ariaLabel: string;
  /** Dim + block clicks while a network mutation is in flight. */
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}

export function Switch({
  checked,
  onChange,
  ariaLabel,
  loading = false,
  disabled = false,
  className,
}: SwitchProps) {
  const handleClick = () => {
    if (loading || disabled) return;
    onChange(!checked);
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-busy={loading || undefined}
      disabled={disabled}
      onClick={handleClick}
      className={cn(
        'relative inline-flex items-center h-[22px] w-[40px] rounded-full',
        'transition-colors duration-200 ease-out',
        // Focus ring — SETT §5.5: 2px ring + brand-primary on focus-visible
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-sett-primary focus-visible:ring-offset-1',
        checked
          ? 'bg-sett-primary hover:bg-sett-green-dark'
          : 'bg-[#D1D5DB] hover:bg-[#A3A3A3]',
        (loading || disabled) && 'cursor-not-allowed opacity-60',
        !loading && !disabled && 'cursor-pointer',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'inline-block h-[18px] w-[18px] rounded-full bg-white',
          'shadow-[0_1px_2px_rgba(0,0,0,0.15)]',
          'transition-transform duration-200 ease-out',
          checked ? 'translate-x-[20px]' : 'translate-x-[2px]',
        )}
      />
    </button>
  );
}

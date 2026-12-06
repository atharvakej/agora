import type { Urgency } from '@/lib/time/deadline';

// Tailwind only generates classes it finds verbatim in source files, so every class below is a
// complete string literal. Never build class names from interpolated fragments.

type ClassValue = string | false | null | undefined;

export function cx(...classes: ClassValue[]): string {
  return classes.filter(Boolean).join(' ');
}

// The outline color is set at rest so `transition-colors` never fades the ring in from the
// text color; the outline itself only appears on keyboard focus.
export const focusRing =
  'outline-clay-600 focus-visible:outline-2 focus-visible:outline-offset-2 dark:outline-clay-400';

export const container = 'mx-auto w-full max-w-6xl px-4 sm:px-6';

export const kicker =
  'text-xs font-semibold tracking-wide text-stone-600 uppercase dark:text-stone-400';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'icon' | 'icon-sm';

const BUTTON_BASE =
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap no-underline transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-clay-700 text-white shadow-xs hover:bg-clay-800 dark:bg-clay-300 dark:text-stone-950 dark:hover:bg-clay-200',
  secondary:
    'border border-stone-300 bg-white text-stone-800 shadow-xs hover:border-stone-400 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:border-stone-500 dark:hover:bg-stone-800',
  ghost:
    'text-stone-700 hover:bg-stone-200/70 hover:text-stone-900 dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-stone-50',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-sm',
  md: 'h-10 px-4 text-sm',
  icon: 'size-9',
  'icon-sm': 'size-8',
};

export function button({
  variant = 'secondary',
  size = 'md',
}: { variant?: ButtonVariant; size?: ButtonSize } = {}): string {
  return cx(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], focusRing);
}

export type ToggleSize = 'md' | 'icon';

const TOGGLE_BASE =
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors duration-150';

const TOGGLE_SIZES: Record<ToggleSize, string> = {
  md: 'h-10 border px-4 text-sm shadow-xs',
  icon: 'size-9',
};

// Pressed toggles keep their label and switch to the accent tone.
const TOGGLE_STATES: Record<ToggleSize, { off: string; on: string }> = {
  md: {
    off: 'border-stone-300 bg-white text-stone-800 hover:border-stone-400 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:border-stone-500 dark:hover:bg-stone-800',
    on: 'border-clay-300 bg-clay-50 text-clay-800 hover:border-clay-400 hover:bg-clay-100 dark:border-clay-800 dark:bg-clay-950/60 dark:text-clay-100 dark:hover:border-clay-600',
  },
  icon: {
    off: 'text-stone-500 hover:bg-stone-200/70 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-50',
    on: 'text-clay-700 hover:bg-clay-100 hover:text-clay-800 dark:text-clay-300 dark:hover:bg-clay-950/60 dark:hover:text-clay-200',
  },
};

/** A button with `aria-pressed`, such as Save. */
export function toggleButton({
  pressed = false,
  size = 'md',
}: { pressed?: boolean; size?: ToggleSize } = {}): string {
  const state = TOGGLE_STATES[size];
  return cx(TOGGLE_BASE, TOGGLE_SIZES[size], pressed ? state.on : state.off, focusRing);
}

export type BadgeTone = Urgency | 'neutral' | 'accent' | 'info' | 'notice';

const BADGE_BASE =
  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral:
    'bg-stone-100 text-stone-700 ring-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:ring-stone-700',
  accent:
    'bg-clay-50 text-clay-800 ring-clay-200 dark:bg-clay-950/60 dark:text-clay-200 dark:ring-clay-900',
  info: 'bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:ring-sky-900',
  notice:
    'bg-violet-50 text-violet-800 ring-violet-200 dark:bg-violet-950/60 dark:text-violet-200 dark:ring-violet-900',
  urgent:
    'bg-red-50 text-red-800 ring-red-200 dark:bg-red-950/60 dark:text-red-200 dark:ring-red-900',
  soon: 'bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-900',
  later:
    'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:ring-emerald-900',
  closed:
    'bg-stone-100 text-stone-600 ring-stone-200 dark:bg-stone-800 dark:text-stone-400 dark:ring-stone-700',
};

export function badge(tone: BadgeTone = 'neutral'): string {
  return cx(BADGE_BASE, BADGE_TONES[tone]);
}

export const URGENCY_TEXT: Record<Urgency, string> = {
  urgent: 'text-red-700 dark:text-red-300',
  soon: 'text-amber-800 dark:text-amber-300',
  later: 'text-emerald-700 dark:text-emerald-300',
  closed: 'text-stone-600 dark:text-stone-400',
};

const CHIP_BASE =
  'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-sm transition-colors duration-150';

export function chip({ active = false }: { active?: boolean } = {}): string {
  return cx(
    CHIP_BASE,
    active
      ? 'border-clay-200 bg-clay-50 text-clay-900 hover:border-clay-400 hover:bg-clay-100 dark:border-clay-800 dark:bg-clay-950/60 dark:text-clay-100 dark:hover:border-clay-600'
      : 'border-stone-300 bg-white text-stone-700 hover:border-stone-400 hover:text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300 dark:hover:border-stone-500 dark:hover:text-stone-100',
    focusRing,
  );
}

export interface SegmentedClasses {
  group: string;
  /** For a `label` wrapping a visually hidden radio input. */
  option: string;
  input: string;
}

export type SegmentedSize = 'md' | 'sm';

// `md` fills its container (the status control); `sm` is a 32 px tall inline control that lines
// up with `sm` buttons in toolbars, with room for an icon before each label.
const SEGMENTED: Record<SegmentedSize, Omit<SegmentedClasses, 'input'>> = {
  md: {
    group: 'flex w-full gap-0.5 rounded-lg bg-stone-200/70 p-1 dark:bg-stone-800',
    option:
      'flex-1 cursor-pointer rounded-md px-2 py-1.5 text-center text-sm font-medium whitespace-nowrap text-stone-600 outline-clay-600 transition-colors duration-150 hover:text-stone-900 has-checked:bg-white has-checked:text-stone-900 has-checked:shadow-xs has-focus-visible:outline-2 has-focus-visible:outline-offset-1 dark:text-stone-400 dark:outline-clay-400 dark:hover:text-stone-100 dark:has-checked:bg-stone-950 dark:has-checked:text-stone-50',
  },
  sm: {
    group: 'inline-flex shrink-0 gap-0.5 rounded-lg bg-stone-200/70 p-0.5 dark:bg-stone-800',
    option:
      'inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium whitespace-nowrap text-stone-600 outline-clay-600 transition-colors duration-150 hover:text-stone-900 has-checked:bg-white has-checked:text-stone-900 has-checked:shadow-xs has-focus-visible:outline-2 has-focus-visible:outline-offset-1 dark:text-stone-400 dark:outline-clay-400 dark:hover:text-stone-100 dark:has-checked:bg-stone-950 dark:has-checked:text-stone-50',
  },
};

export function segmented({ size = 'md' }: { size?: SegmentedSize } = {}): SegmentedClasses {
  return { ...SEGMENTED[size], input: 'sr-only' };
}

export function card(): string {
  return 'rounded-xl border border-stone-200 bg-white shadow-xs dark:border-stone-800 dark:bg-stone-900 dark:shadow-none';
}

export const field = cx(
  'rounded-lg border border-stone-300 bg-white text-stone-900 shadow-xs transition-colors duration-150 placeholder:text-stone-500 hover:border-stone-400 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:placeholder:text-stone-400 dark:hover:border-stone-500',
  focusRing,
);

export const checkbox = cx(
  'size-4 shrink-0 cursor-pointer accent-clay-700 dark:accent-clay-400',
  focusRing,
);

export const link = cx(
  'rounded-sm font-medium text-clay-700 underline decoration-clay-700/30 underline-offset-2 transition-colors duration-150 hover:decoration-clay-700 dark:text-clay-300 dark:decoration-clay-300/40 dark:hover:decoration-clay-300',
  focusRing,
);

export const subtleLink = cx(
  'rounded-sm text-stone-700 underline decoration-stone-400/50 underline-offset-2 transition-colors duration-150 hover:text-clay-700 hover:decoration-clay-700 dark:text-stone-300 dark:decoration-stone-500/60 dark:hover:text-clay-300 dark:hover:decoration-clay-300',
  focusRing,
);

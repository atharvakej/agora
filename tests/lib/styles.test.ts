import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { badge, button, card, chip, cx, focusRing, segmented, toggleButton } from '@/lib/ui/styles';

const classes = (value: string) => value.split(' ');

describe('cx', () => {
  it('joins classes and skips falsy values', () => {
    expect(cx('a', false, 'b', null, undefined, '', 'c')).toBe('a b c');
  });
});

describe('class recipes', () => {
  it('keeps every class a complete string literal', () => {
    const source = readFileSync(new URL('../../src/lib/ui/styles.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/\$\{/);
  });

  it('builds buttons from variant and size, with a focus ring', () => {
    expect(classes(button({ variant: 'primary', size: 'sm' }))).toEqual(
      expect.arrayContaining(['bg-clay-700', 'h-8', 'focus-visible:outline-2']),
    );
    expect(classes(button({ variant: 'ghost', size: 'icon' }))).toEqual(
      expect.arrayContaining(['size-9', 'hover:bg-stone-200/70']),
    );
    expect(button()).toBe(button({ variant: 'secondary', size: 'md' }));
    expect(button({ variant: 'ghost' })).not.toContain('bg-clay-700');
  });

  it('maps badge tones to distinct status colors', () => {
    expect(badge('urgent')).toContain('text-red-800');
    expect(badge('soon')).toContain('text-amber-900');
    expect(badge('later')).toContain('text-emerald-800');
    expect(badge('accent')).toContain('text-clay-800');
    expect(badge()).toBe(badge('neutral'));
  });

  it('switches chips between active and inactive styles', () => {
    expect(chip({ active: true })).toContain('bg-clay-50');
    expect(chip({ active: false })).not.toContain('bg-clay-50');
    expect(chip()).toBe(chip({ active: false }));
    expect(chip({ active: true })).toContain(focusRing);
  });

  it('switches toggle buttons to the accent tone when pressed, at a fixed size', () => {
    expect(toggleButton({ pressed: true })).toContain('bg-clay-50');
    expect(toggleButton({ pressed: false })).not.toContain('bg-clay-50');
    expect(toggleButton({ size: 'icon', pressed: true })).toContain('text-clay-700');
    expect(classes(toggleButton({ size: 'icon' }))).toContain('size-9');
    expect(toggleButton()).toBe(toggleButton({ pressed: false, size: 'md' }));
    expect(toggleButton({ pressed: true })).toContain(focusRing);
    const size = (pressed: boolean) =>
      classes(toggleButton({ pressed })).filter((c) => /^(h-|px-|border$)/.test(c));
    expect(size(true)).toEqual(size(false));
  });

  it('styles segmented options from the checked and focused radio inside them', () => {
    const { group, option, input } = segmented();
    expect(group).toContain('rounded-lg');
    expect(classes(option)).toEqual(
      expect.arrayContaining(['has-checked:bg-white', 'has-focus-visible:outline-2']),
    );
    expect(input).toBe('sr-only');
    expect(segmented()).toEqual(segmented({ size: 'md' }));
  });

  it('offers a compact segmented control that lines up with small buttons', () => {
    const { group, option, input } = segmented({ size: 'sm' });
    expect(classes(group)).toEqual(expect.arrayContaining(['inline-flex', 'p-0.5']));
    expect(classes(group)).not.toContain('w-full');
    expect(classes(option)).toEqual(
      expect.arrayContaining(['py-1', 'has-checked:bg-white', 'has-focus-visible:outline-2']),
    );
    expect(input).toBe('sr-only');
    expect(classes(button({ size: 'icon-sm' }))).toContain('size-8');
  });

  it('uses dark variants for surfaces', () => {
    expect(card()).toContain('dark:bg-stone-900');
    expect(focusRing).toContain('dark:outline-clay-400');
  });
});

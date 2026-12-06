import { describe, expect, it } from 'vitest';
import { isSearchShortcut, type ShortcutEvent } from '@/lib/ui/shortcut';

const press = (overrides: Partial<ShortcutEvent> = {}): ShortcutEvent => ({
  key: '/',
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  isComposing: false,
  defaultPrevented: false,
  target: { tagName: 'BODY', isContentEditable: false } as unknown as EventTarget,
  ...overrides,
});

const target = (tagName: string, isContentEditable = false) =>
  ({ tagName, isContentEditable }) as unknown as EventTarget;

describe('isSearchShortcut', () => {
  it('accepts a plain "/" on the page', () => {
    expect(isSearchShortcut(press(), false)).toBe(true);
    expect(isSearchShortcut(press({ target: null }), false)).toBe(true);
  });

  it('ignores other keys', () => {
    expect(isSearchShortcut(press({ key: '?' }), false)).toBe(false);
    expect(isSearchShortcut(press({ key: 'k' }), false)).toBe(false);
  });

  it('ignores the key while typing in a field or editable element', () => {
    for (const tag of ['INPUT', 'TEXTAREA', 'SELECT', 'input']) {
      expect(isSearchShortcut(press({ target: target(tag) }), false)).toBe(false);
    }
    expect(isSearchShortcut(press({ target: target('DIV', true) }), false)).toBe(false);
  });

  it('ignores the key with Ctrl, Alt, or Meta held, and during composition', () => {
    expect(isSearchShortcut(press({ ctrlKey: true }), false)).toBe(false);
    expect(isSearchShortcut(press({ altKey: true }), false)).toBe(false);
    expect(isSearchShortcut(press({ metaKey: true }), false)).toBe(false);
    expect(isSearchShortcut(press({ isComposing: true }), false)).toBe(false);
  });

  it('ignores the key while a dialog is open or another handler took it', () => {
    expect(isSearchShortcut(press(), true)).toBe(false);
    expect(isSearchShortcut(press({ defaultPrevented: true }), false)).toBe(false);
  });
});

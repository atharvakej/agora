export interface ShortcutEvent {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  isComposing?: boolean;
  defaultPrevented: boolean;
  target: EventTarget | null;
}

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

function isEditable(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const { tagName, isContentEditable } = target as {
    tagName?: unknown;
    isContentEditable?: unknown;
  };
  return (
    isContentEditable === true ||
    (typeof tagName === 'string' && EDITABLE_TAGS.has(tagName.toUpperCase()))
  );
}

/**
 * Whether a keydown should move focus to the search box. Shift is allowed because some keyboard
 * layouts need it to type "/"; `key` already reflects the produced character.
 */
export function isSearchShortcut(event: ShortcutEvent, dialogOpen: boolean): boolean {
  return (
    event.key === '/' &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.isComposing &&
    !event.defaultPrevented &&
    !dialogOpen &&
    !isEditable(event.target)
  );
}

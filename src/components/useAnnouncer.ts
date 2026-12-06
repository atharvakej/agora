import { useCallback, useState } from 'react';

/**
 * Text for a polite `role="status"` region. Repeating a message alternates a trailing no-break
 * space, so screen readers announce it again.
 */
export function useAnnouncer(): [message: string, announce: (message: string) => void] {
  const [message, setMessage] = useState('');
  const announce = useCallback(
    (next: string) => setMessage((previous) => (previous === next ? `${next}\u00a0` : next)),
    [],
  );
  return [message, announce];
}

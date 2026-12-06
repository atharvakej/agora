/** "Anywhere on Earth": a deadline holds until the date has ended everywhere (UTC-12). */
export const AOE = 'AoE';

export function isValidTimeZone(timeZone: string): boolean {
  if (timeZone === AOE) return true;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function describeTimeZone(timeZone: string): string {
  return timeZone === AOE ? 'Anywhere on Earth (UTC-12)' : timeZone.replace(/_/g, ' ');
}

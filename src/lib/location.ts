export function formatLocation(location: { city?: string; country?: string }): string {
  return [location.city, location.country].filter(Boolean).join(', ') || 'Location to be announced';
}

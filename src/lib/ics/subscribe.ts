export interface SubscriptionLinks {
  /** The feed itself, for copying into any calendar app. */
  https: string;
  /** Opens the subscribe dialog in Apple Calendar and Outlook. */
  webcal: string;
  /** Google Calendar's "add by URL" page, prefilled with the feed. */
  google: string;
}

/** Ways to subscribe to an absolute `https://` feed URL. */
export function subscriptionLinks(feedUrl: string): SubscriptionLinks {
  const webcal = feedUrl.replace(/^https?:/, 'webcal:');
  return {
    https: feedUrl,
    webcal,
    google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
  };
}

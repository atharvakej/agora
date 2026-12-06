export const EVENT_TYPES = ['conference', 'workshop', 'symposium', 'colloquium'] as const;
export const EVENT_FORMATS = ['in-person', 'hybrid', 'online'] as const;
export const REGIONS = [
  'africa',
  'asia',
  'europe',
  'latin-america',
  'middle-east',
  'north-america',
  'oceania',
  'global',
] as const;
export const PROVENANCE_STATUSES = ['verified', 'auto-discovered'] as const;

export type EventType = (typeof EVENT_TYPES)[number];
export type EventFormat = (typeof EVENT_FORMATS)[number];
export type Region = (typeof REGIONS)[number];

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  conference: 'Conference',
  workshop: 'Workshop',
  symposium: 'Symposium',
  colloquium: 'Colloquium',
};

export const EVENT_FORMAT_LABELS: Record<EventFormat, string> = {
  'in-person': 'In person',
  hybrid: 'Hybrid',
  online: 'Online',
};

export const REGION_LABELS: Record<Region, string> = {
  africa: 'Africa',
  asia: 'Asia',
  europe: 'Europe',
  'latin-america': 'Latin America & Caribbean',
  'middle-east': 'Middle East',
  'north-america': 'North America',
  oceania: 'Oceania',
  global: 'Global / Online',
};

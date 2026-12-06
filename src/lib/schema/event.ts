import { z } from 'zod';
import { AOE, HttpUrlSchema, IsoDateSchema, SlugSchema, TimeZoneSchema } from './common';
import { EVENT_FORMATS, EVENT_TYPES, PROVENANCE_STATUSES, REGIONS } from './enums';

export const EventTypeSchema = z.enum(EVENT_TYPES);
export const EventFormatSchema = z.enum(EVENT_FORMATS);
export const RegionSchema = z.enum(REGIONS);

export const LocationSchema = z.strictObject({
  city: z.string().min(1).optional(),
  country: z.string().min(2).optional(),
  region: RegionSchema,
});

export const DateRangeSchema = z
  .strictObject({
    start: IsoDateSchema,
    end: IsoDateSchema,
  })
  .refine((d) => d.start <= d.end, { message: 'dates.start must be on or before dates.end' });

export const CfpSchema = z
  .strictObject({
    abstractDeadline: IsoDateSchema.optional(),
    paperDeadline: IsoDateSchema.optional(),
    notification: IsoDateSchema.optional(),
    timezone: TimeZoneSchema.default(AOE),
    url: HttpUrlSchema.optional(),
  })
  .refine((c) => c.abstractDeadline !== undefined || c.paperDeadline !== undefined, {
    message: 'cfp needs an abstractDeadline or a paperDeadline',
  });

export const ProvenanceSchema = z.strictObject({
  status: z.enum(PROVENANCE_STATUSES),
  source: z.string().min(1),
  sourceUrl: HttpUrlSchema.optional(),
  lastVerifiedAt: IsoDateSchema,
});

export const EventSchema = z
  .strictObject({
    id: SlugSchema,
    title: z.string().min(3),
    shortName: z.string().min(2).optional(),
    organizer: z.string().min(2),
    discipline: SlugSchema,
    subfields: z.array(SlugSchema).default([]),
    eventType: EventTypeSchema,
    format: EventFormatSchema,
    location: LocationSchema,
    dates: DateRangeSchema,
    cfp: CfpSchema.optional(),
    websiteUrl: HttpUrlSchema,
    summary: z.string().max(600).optional(),
    tags: z.array(z.string().min(1)).default([]),
    provenance: ProvenanceSchema,
  })
  .refine(
    (e) =>
      e.cfp === undefined ||
      [e.cfp.abstractDeadline, e.cfp.paperDeadline].every(
        (deadline) => deadline === undefined || deadline <= e.dates.end,
      ),
    { message: 'CFP deadlines must fall on or before dates.end', path: ['cfp'] },
  );

export type Cfp = z.output<typeof CfpSchema>;
export type AgoraEvent = z.output<typeof EventSchema>;
export type AgoraEventInput = z.input<typeof EventSchema>;

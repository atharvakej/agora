import { z } from 'zod';
import { isValidTimeZone } from '@/lib/time/zones';

export { AOE } from '@/lib/time/zones';

export const SlugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be lowercase kebab-case (a-z, 0-9, hyphens)');

export const IsoDateSchema = z.iso.date();

export const HttpUrlSchema = z.url({ protocol: /^https?$/ });

export const TimeZoneSchema = z
  .string()
  .refine(isValidTimeZone, 'must be "AoE" or an IANA time zone such as "Europe/Paris"');

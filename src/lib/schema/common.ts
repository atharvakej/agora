import { z } from 'zod';
import { SLUG_PATTERN } from '@/lib/slug';
import { isValidTimeZone } from '@/lib/time/zones';

export { AOE } from '@/lib/time/zones';

export const SlugSchema = z
  .string()
  .regex(SLUG_PATTERN, 'must be lowercase kebab-case (a-z, 0-9, hyphens)');

export const IsoDateSchema = z.iso.date();

export const HttpUrlSchema = z.url({ protocol: /^https?$/ });

export const TimeZoneSchema = z
  .string()
  .refine(isValidTimeZone, 'must be "AoE" or an IANA time zone such as "Europe/Paris"');

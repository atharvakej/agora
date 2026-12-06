import { z } from 'zod';
import { SlugSchema } from './common';

export const SubfieldSchema = z.strictObject({
  id: SlugSchema,
  name: z.string().min(2),
});

export const DisciplineSchema = z.strictObject({
  id: SlugSchema,
  name: z.string().min(2),
  description: z.string().optional(),
  subfields: z.array(SubfieldSchema).min(1),
});

export const DisciplinesFileSchema = z.strictObject({
  disciplines: z.array(DisciplineSchema).min(1),
});

export type Subfield = z.output<typeof SubfieldSchema>;
export type Discipline = z.output<typeof DisciplineSchema>;

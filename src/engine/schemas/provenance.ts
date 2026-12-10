import { z } from 'zod';

export const DataSourceEnum = z.enum([
  'tkgm_geojson',
  'dxf_import',
  'imar_pdf_ocr',
  'plan_note_override',
  'paiy_default',
  'user_manual',
]);
export type DataSource = z.infer<typeof DataSourceEnum>;

export const SourcedNumberSchema = z.object({
  value: z.number(),
  source: DataSourceEnum,
  confirmedByUser: z.boolean().default(false),
  note: z.string().optional(),
});
export type SourcedNumber = z.infer<typeof SourcedNumberSchema>;

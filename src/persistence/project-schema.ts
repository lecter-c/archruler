import { z } from 'zod';
import { BuildingProgramSchema, ParcelSchema, ZoningRulesSchema } from '../engine';

export const AlternativeSchema = z.object({
  id: z.string(),
  label: z.string(),
  createdAt: z.string(),
  parcel: ParcelSchema,
  zoning: ZoningRulesSchema,
  program: BuildingProgramSchema,
});
export type Alternative = z.input<typeof AlternativeSchema>;

export const ArchRulerProjectSchema = z.object({
  format: z.literal('archruler-project'),
  schemaVersion: z.literal(1),
  id: z.string(),
  name: z.string(),
  updatedAt: z.string(),
  notes: z.string().default(''),
  appliedPresetId: z.string().nullable(),
  parcel: ParcelSchema,
  zoning: ZoningRulesSchema,
  program: BuildingProgramSchema,
  alternatives: z.array(AlternativeSchema).max(4).default([]),
});
export type ArchRulerProject = z.input<typeof ArchRulerProjectSchema>;

export class ProjectFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProjectFileError';
  }
}

export function serializeProject(p: ArchRulerProject): string {
  return JSON.stringify(p, null, 2);
}

/** Zod şemasıyla doğrular; Türkçe, alan yollu hata fırlatır. */
export function parseProjectValue(value: unknown): ArchRulerProject {
  const r = ArchRulerProjectSchema.safeParse(value);
  if (r.success) return r.data;
  const detail = r.error.issues
    .slice(0, 3)
    .map((i) => `${i.path.join('.') || '(kök)'}: ${i.message}`)
    .join(' · ');
  throw new ProjectFileError(`Proje dosyası geçersiz — ${detail}`);
}

export function parseProjectFile(text: string): ArchRulerProject {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProjectFileError('Proje dosyası geçerli JSON değil');
  }
  return parseProjectValue(raw);
}

export function isProjectFileText(text: string): boolean {
  try {
    const raw: unknown = JSON.parse(text);
    return typeof raw === 'object' && raw !== null && (raw as { format?: unknown }).format === 'archruler-project';
  } catch {
    return false;
  }
}

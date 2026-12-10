import { z } from 'zod';
import { RegulationOverridesSchema, type ZoningRulesInput } from '../schemas/zoning';

export const TEYIT_UYARISI = 'Ada bazlı güncel imar çapı ve plan notlarıyla teyit edilmelidir';

export const MunicipalityPresetSchema = z.object({
  id: z.string(),
  name: z.string(),
  il: z.string(),
  ilce: z.string(),
  sourceTitle: z.string(),
  sourceDate: z.string(),
  sourceUrl: z.string().url().optional(),
  verificationStatus: z.enum(['regional_reference', 'user_custom']),
  disclaimer: z.string(),
  overrides: RegulationOverridesSchema.partial(),
});
export type MunicipalityPreset = z.infer<typeof MunicipalityPresetSchema>;

export const MUNICIPALITY_PRESETS: MunicipalityPreset[] = z.array(MunicipalityPresetSchema).parse([
  {
    id: 'paiy-default',
    name: 'Türkiye Geneli — PAİY + Güncel Otopark & Sığınak (Varsayılan)',
    il: 'Türkiye',
    ilce: '—',
    sourceTitle: 'Planlı Alanlar İmar Yönetmeliği, Otopark ve Sığınak Yönetmelikleri',
    sourceDate: '—',
    verificationStatus: 'regional_reference',
    disclaimer: TEYIT_UYARISI,
    overrides: {},
  },
  {
    id: 'gaziantep-sahinbey-ref',
    name: 'Gaziantep / Şahinbey — Referans Plan Notu Profili',
    il: 'Gaziantep',
    ilce: 'Şahinbey',
    sourceTitle: 'Şahinbey Uygulama İmar Planı Plan Notu Revizyonu (Madde 13–14)',
    sourceDate: '—',
    verificationStatus: 'regional_reference',
    disclaimer: `${TEYIT_UYARISI} Mahalle/plan bölgesi bazında farklılık gösterebilir.`,
    overrides: { minParkingPerResidentialUnit: 1, minResidentialUnitGrossM2: 80, allowRoofDuplex: true },
  },
  {
    id: 'kati-emsal-harici-20',
    name: 'Sıkı Plan Notu Örneği (Emsal harici %20, ön bahçe 7 m)',
    il: '—',
    ilce: '—',
    sourceTitle: 'Örnek plan notu profili',
    sourceDate: '—',
    verificationStatus: 'regional_reference',
    disclaimer: TEYIT_UYARISI,
    overrides: { maxExemptionRatio: 0.2, defaultFrontSetbackM: 7 },
  },
]);

/** Önceki override'lar sıfırlanır; yalnız şablon değerleri uygulanır. */
export function applyMunicipalityPreset(zoning: ZoningRulesInput, preset: MunicipalityPreset): ZoningRulesInput {
  return { ...zoning, overrides: { ...preset.overrides, sourceNote: preset.name } };
}

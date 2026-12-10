import { z } from 'zod';
import type { RegulationOverrides, ZoningRulesInput } from '../engine';

export const ConfidenceEnum = z.enum(['high', 'medium', 'low']);
export type Confidence = z.infer<typeof ConfidenceEnum>;

function field<T extends z.ZodType>(value: T) {
  return z.object({
    value: value.nullable(),
    confidence: ConfidenceEnum,
    sourceText: z.string().nullable(),
  });
}

export const OverrideKeyEnum = z.enum([
  'maxExemptionRatio',
  'balconyNetExemptionRatio',
  'extraSetbackPerFloorAbove4M',
  'defaultFrontSetbackM',
  'defaultSideSetbackM',
  'defaultRearSetbackM',
]);
export type OverrideKey = z.infer<typeof OverrideKeyEnum>;

export const ImarExtractionSchema = z.object({
  buildingOrder: field(z.enum(['ayrik', 'bitisik', 'blok', 'ikiz'])),
  taks: field(z.number()),
  kaks: field(z.number()),
  maxFloors: field(z.number()),
  yencokM: field(z.number()),
  frontSetbackM: field(z.number()),
  sideSetbackM: field(z.number()),
  rearSetbackM: field(z.number()),
  usage: field(z.enum(['konut', 'ticaret', 'ticaret_konut', 'turizm', 'sanayi'])),
  planNotes: z.array(
    z.object({
      text: z.string(),
      overrideKey: OverrideKeyEnum.nullable(),
      value: z.number().nullable(),
      confidence: ConfidenceEnum,
    }),
  ),
  documentInfo: z.object({
    il: z.string().nullable(),
    ilce: z.string().nullable(),
    mahalle: z.string().nullable(),
    ada: z.string().nullable(),
    parsel: z.string().nullable(),
  }),
});
export type ImarExtraction = z.infer<typeof ImarExtractionSchema>;

export const IMAR_EXTRACTION_JSON_SCHEMA: Record<string, unknown> = (() => {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(ImarExtractionSchema) as Record<string, unknown>;
  void _ignored;
  return rest;
})();

export const IMAR_EXTRACTION_PROMPT = `Ekteki belge bir Türkiye imar durumu belgesidir (imar durumu yazısı, plan notları veya paftası olabilir). Görevin, belgeden yapılaşma koşullarını yapılandırılmış biçimde çıkarmaktır.

KURALLAR
- Yalnızca belgede AÇIKÇA yazan değerleri çıkar. Uydurma, tahmin etme, varsayılan değer koyma.
- Emin olmadığın veya belgede bulamadığın her alan için value: null, confidence: "low", sourceText: null yaz.
- Her alanda sourceText, değeri belgede gösteren KISA bir alıntı olsun (birebir metin); yoksa null.
- confidence: değer net ve tek anlamlıysa "high"; okunaklılık/yorum belirsizliği varsa "medium"; zayıf dayanak veya çelişki varsa "low".

ALANLAR VE BİRİMLER
- taks, kaks: oran olarak ver. 0.35 gibi; belgede "%35" yazıyorsa 0.35 yaz. KAKS (Emsal) 1.40 ise 1.4.
- maxFloors: azami kat sayısı (tam sayı).
- yencokM: Hmax / Yençok değeri, metre cinsinden. Belgede yalnızca kat sayısı varsa null bırak.
- frontSetbackM, sideSetbackM, rearSetbackM: ön, yan, arka çekme mesafeleri, metre cinsinden.
- buildingOrder (yapı nizamı): A veya "Ayrık" → "ayrik"; B veya "Bitişik" → "bitisik"; BL veya "Blok" → "blok"; "İkiz" → "ikiz".
- usage (kullanım): konut → "konut"; ticaret → "ticaret"; ticaret+konut → "ticaret_konut"; turizm → "turizm"; sanayi → "sanayi".

PLAN NOTLARI
- planNotes içine, hesabı etkileyen plan notu istisnalarını yaz (her not için bir kayıt): text = notun kısa metni.
- Eşleşen overrideKey değerleri:
  - "maxExemptionRatio": emsal harici alan oranı (ör. "%30 emsal harici" → value 0.30)
  - "balconyNetExemptionRatio": balkonların net alana oranı istisnası (ör. %20 → 0.20)
  - "extraSetbackPerFloorAbove4M": 4. kattan sonra her kat için ek çekme (metre)
  - "defaultFrontSetbackM", "defaultSideSetbackM", "defaultRearSetbackM": plan notunda belirtilen varsayılan ön/yan/arka çekme (metre)
- Hiçbir anahtara uymayan notlar için overrideKey: null ve value: null yaz.
- Oranlar yine 0-1 arası ondalıktır (%30 → 0.30).

BELGE KÜNYESİ
- documentInfo: il, ilce, mahalle, ada, parsel (metin olarak). Bulunamazsa null.`;

const JSON_INSTRUCTION = 'Yalnızca şu JSON şemasına uyan tek bir JSON nesnesi döndür:';

export function buildManualPrompt(): string {
  return `${IMAR_EXTRACTION_PROMPT}\n\n${JSON_INSTRUCTION}\n${JSON.stringify(IMAR_EXTRACTION_JSON_SCHEMA, null, 2)}`;
}

export class ImarParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImarParseError';
  }
}

export function parseImarJson(text: string): ImarExtraction {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) {
    throw new ImarParseError('Metinde JSON nesnesi bulunamadı ({ ... } aralığı yok).');
  }
  const slice = text.slice(start, end + 1);
  let raw: unknown;
  try {
    raw = JSON.parse(slice);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new ImarParseError(`JSON ayrıştırılamadı: ${detail}`);
  }
  const result = ImarExtractionSchema.safeParse(raw);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `${i.path.join('.') || '(kök)'}: ${i.message}`);
    throw new ImarParseError(`JSON şemaya uymuyor — ${lines.join('; ')}`);
  }
  return result.data;
}

export interface ImarPatch {
  zoning: Partial<ZoningRulesInput>;
  specifiedSetbacks: Partial<Record<'front' | 'side' | 'rear', number>>;
  overrides: Partial<RegulationOverrides>;
}

export function buildZoningPatch(ex: ImarExtraction, accepted: ReadonlySet<string>): ImarPatch {
  const zoning: Partial<ZoningRulesInput> = {};
  const specifiedSetbacks: ImarPatch['specifiedSetbacks'] = {};
  const overrides: Partial<RegulationOverrides> = {};

  if (accepted.has('buildingOrder') && ex.buildingOrder.value !== null) zoning.buildingOrder = ex.buildingOrder.value;
  if (accepted.has('taks') && ex.taks.value !== null) zoning.taks = ex.taks.value;
  if (accepted.has('kaks') && ex.kaks.value !== null) zoning.kaks = ex.kaks.value;
  if (accepted.has('maxFloors') && ex.maxFloors.value !== null) zoning.maxFloors = Math.round(ex.maxFloors.value);
  if (accepted.has('yencokM') && ex.yencokM.value !== null) zoning.yencokM = ex.yencokM.value;
  if (accepted.has('usage') && ex.usage.value !== null) zoning.usage = ex.usage.value;
  if (accepted.has('frontSetbackM') && ex.frontSetbackM.value !== null) specifiedSetbacks.front = ex.frontSetbackM.value;
  if (accepted.has('sideSetbackM') && ex.sideSetbackM.value !== null) specifiedSetbacks.side = ex.sideSetbackM.value;
  if (accepted.has('rearSetbackM') && ex.rearSetbackM.value !== null) specifiedSetbacks.rear = ex.rearSetbackM.value;

  ex.planNotes.forEach((n, i) => {
    if (accepted.has(`planNote:${i}`) && n.overrideKey !== null && n.value !== null) {
      overrides[n.overrideKey] = n.value;
    }
  });

  return { zoning, specifiedSetbacks, overrides };
}

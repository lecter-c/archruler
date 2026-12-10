import Anthropic from '@anthropic-ai/sdk';
import {
  IMAR_EXTRACTION_JSON_SCHEMA,
  IMAR_EXTRACTION_PROMPT,
  parseImarJson,
  type ImarExtraction,
} from '../../ingestion/imar-extractor';

const KEY_STORAGE = 'archruler.anthropicApiKey';
const MAX_BYTES = 30 * 1024 * 1024;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

export function loadSessionKey(): string {
  try {
    return sessionStorage.getItem(KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function saveSessionKey(k: string): void {
  try {
    sessionStorage.setItem(KEY_STORAGE, k);
  } catch {
    /* sessionStorage kullanılamıyor */
  }
}

export function clearSessionKey(): void {
  try {
    sessionStorage.removeItem(KEY_STORAGE);
  } catch {
    /* sessionStorage kullanılamıyor */
  }
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function imageType(t: string): ImageType | null {
  return IMAGE_TYPES.find((x) => x === t) ?? null;
}

function mapError(err: unknown): Error {
  if (err instanceof Anthropic.AuthenticationError) return new Error('API anahtarı geçersiz.');
  if (err instanceof Anthropic.PermissionDeniedError)
    return new Error('Bu API anahtarının bu isteğe izni yok (erişim reddedildi).');
  if (err instanceof Anthropic.RateLimitError) return new Error('Hız sınırı, biraz sonra deneyin.');
  if (err instanceof Anthropic.BadRequestError) return new Error(`Geçersiz istek: ${err.message}`);
  if (err instanceof Anthropic.APIConnectionError) return new Error('Bağlantı kurulamadı.');
  if (err instanceof Anthropic.APIError) return new Error(`API hatası (${err.status ?? '?'}): ${err.message}`);
  return err instanceof Error ? err : new Error('Bilinmeyen hata');
}

export async function extractImarWithClaude(file: File, apiKey: string): Promise<ImarExtraction> {
  if (apiKey.trim() === '') throw new Error('API anahtarı girilmedi.');
  if (file.size > MAX_BYTES) throw new Error('Dosya 30 MB sınırını aşıyor.');

  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const img = imageType(file.type);
  if (!isPdf && img === null) {
    throw new Error('Desteklenmeyen dosya türü. PDF, PNG, JPEG, WEBP veya GIF yükleyin.');
  }
  const data = toBase64(await file.arrayBuffer());

  const media: Anthropic.Beta.BetaContentBlockParam = isPdf
    ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
    : { type: 'image', source: { type: 'base64', media_type: img ?? 'image/png', data } };

  const client = new Anthropic({ apiKey: apiKey.trim(), dangerouslyAllowBrowser: true });

  try {
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: {
        effort: 'medium',
        format: { type: 'json_schema', schema: IMAR_EXTRACTION_JSON_SCHEMA },
      },
      messages: [
        {
          role: 'user',
          content: [media, { type: 'text', text: IMAR_EXTRACTION_PROMPT }],
        },
      ],
    });

    if (response.stop_reason === 'refusal') {
      throw new Error('Model bu belgeyi işlemeyi reddetti.');
    }
    if (response.stop_reason === 'max_tokens') {
      throw new Error('Yanıt token sınırına takıldı; çıktı eksik kaldı. Daha kısa bir belge deneyin.');
    }
    const text = response.content
      .map((b) => (b.type === 'text' ? b.text : ''))
      .join('');
    return parseImarJson(text);
  } catch (err) {
    throw mapError(err);
  }
}

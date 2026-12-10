import { ParcelSchema, isConvexPolygon, polygonArea, toLocalMetric, type Parcel, type Point } from '../engine';

export interface ParcelImportResult {
  parcel: Parcel;
  format: 'geojson' | 'kml';
  areaSource: 'properties' | 'computed';
  isConcave: boolean;
  warnings: string[];
}

export class ParcelImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParcelImportError';
  }
}

const CONCAVE_WARNING = 'Parsel konkav: zarf boolean fark yöntemiyle hesaplanır; içbükey köşeleri kontrol edin';

// ---------------------------------------------------------------------------
// Anahtar normalizasyonu
// ---------------------------------------------------------------------------

const TR_MAP: Record<string, string> = {
  İ: 'i',
  I: 'i',
  ı: 'i',
  Ş: 's',
  ş: 's',
  Ç: 'c',
  ç: 'c',
  Ğ: 'g',
  ğ: 'g',
  Ö: 'o',
  ö: 'o',
  Ü: 'u',
  ü: 'u',
};

/** Büyük/küçük harf ve Türkçe karakter duyarsız anahtar: `İlçe` → `ilce`, `Ada_No` → `adano`. */
export function normalizeKey(key: string): string {
  let mapped = '';
  for (const ch of key) mapped += TR_MAP[ch] ?? ch;
  return mapped
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[\s_\-.]/g, '');
}

const ALIASES = {
  il: ['il', 'ilad', 'iladi'],
  ilce: ['ilce', 'ilcead', 'ilceadi'],
  mahalle: ['mahalle', 'mahallead', 'mahalleadi'],
  ada: ['ada', 'adano'],
  parsel: ['parsel', 'parselno'],
  alan: ['alan', 'yuzolcum', 'yuzolcumu', 'tapualani'],
} as const;

type Props = Map<string, unknown>;

function lookup(props: Props, aliases: readonly string[]): unknown {
  for (const a of aliases) {
    if (!props.has(a)) continue;
    const v = props.get(a);
    if (typeof v === 'string' ? v.trim() !== '' : v !== null && v !== undefined) return v;
  }
  return undefined;
}

function textValue(v: unknown): string {
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return '';
}

// ---------------------------------------------------------------------------
// Alan ayrıştırma
// ---------------------------------------------------------------------------

const UNIT_SUFFIX = /(metrekare|m\^2|m²|m2)$/i;
const THOUSANDS_DOT = /^\d{1,3}(\.\d{3})+$/;

/**
 * Türkçe biçimli alan değerini sayıya çevirir. Geçersiz/negatif/0 → null.
 * `ambiguous`: "1.234" gibi iki okuması olan değer; hesaplanan alana yakın okuma seçilir.
 */
export function parseAreaValue(
  raw: unknown,
  computedAreaM2?: number,
): { value: number; ambiguous: boolean } | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? { value: raw, ambiguous: false } : null;
  }
  if (typeof raw !== 'string') return null;
  const s = raw
    .trim()
    .replace(UNIT_SUFFIX, '')
    .replace(/[\s ]+/g, '');
  if (s === '') return null;

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  let normalized: string;
  if (lastComma >= 0) {
    // Hem virgül hem nokta varsa sonuncusu ondalık ayracıdır.
    normalized = lastDot > lastComma ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  } else if (THOUSANDS_DOT.test(s)) {
    const asThousands = Number(s.replace(/\./g, ''));
    const asDecimal = Number(s);
    if (!Number.isFinite(asThousands) || asThousands <= 0) return null;
    if (computedAreaM2 === undefined || !(computedAreaM2 > 0)) {
      return { value: asThousands, ambiguous: true };
    }
    const dist = (c: number): number => Math.abs(Math.log(c / computedAreaM2));
    const pick = asDecimal > 0 && dist(asDecimal) < dist(asThousands) ? asDecimal : asThousands;
    return { value: pick, ambiguous: true };
  } else {
    normalized = s;
  }

  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const n = Number(normalized);
  return Number.isFinite(n) && n > 0 ? { value: n, ambiguous: false } : null;
}

// ---------------------------------------------------------------------------
// Yardımcılar
// ---------------------------------------------------------------------------

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

interface Extracted {
  ring: Point[];
  props: Props;
  metricCrs: boolean;
}

function toPoints(raw: unknown): Point[] | null {
  if (!Array.isArray(raw)) return null;
  const pts: Point[] = [];
  for (const c of raw as unknown[]) {
    if (!Array.isArray(c) || c.length < 2) return null;
    const x: unknown = c[0];
    const y: unknown = c[1];
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
      return null;
    }
    pts.push([x, y]);
  }
  return pts;
}

function outerRingOf(geometry: unknown): Point[] | null {
  if (!isRecord(geometry)) return null;
  const coords = geometry['coordinates'];
  if (geometry['type'] === 'Polygon') {
    return Array.isArray(coords) ? toPoints((coords as unknown[])[0]) : null;
  }
  if (geometry['type'] === 'MultiPolygon') {
    if (!Array.isArray(coords)) return null;
    const first: unknown = (coords as unknown[])[0];
    return Array.isArray(first) ? toPoints((first as unknown[])[0]) : null;
  }
  return null;
}

function propsOf(raw: unknown): Props {
  const m: Props = new Map();
  if (isRecord(raw)) {
    for (const [k, v] of Object.entries(raw)) {
      const nk = normalizeKey(k);
      if (!m.has(nk)) m.set(nk, v);
    }
  }
  return m;
}

function crsIsMetric(holder: unknown): boolean {
  if (!isRecord(holder)) return false;
  const crs = holder['crs'];
  if (!isRecord(crs)) return false;
  const p = crs['properties'];
  const name = isRecord(p) ? p['name'] : undefined;
  if (typeof name !== 'string') return false;
  return !/4326|CRS84/i.test(name);
}

function extractGeoJson(text: string): Extracted {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    throw new ParcelImportError('GeoJSON dosyası okunamadı: geçersiz JSON.');
  }
  if (!isRecord(root)) throw new ParcelImportError('GeoJSON dosyası beklenen yapıda değil.');

  let ring: Point[] | null = null;
  let props: Props = new Map();
  let metricCrs = crsIsMetric(root);

  if (root['type'] === 'FeatureCollection') {
    const features = root['features'];
    if (Array.isArray(features)) {
      for (const f of features as unknown[]) {
        if (!isRecord(f)) continue;
        const r = outerRingOf(f['geometry']);
        if (r) {
          ring = r;
          props = propsOf(f['properties']);
          metricCrs = metricCrs || crsIsMetric(f);
          break;
        }
      }
    }
  } else if (root['type'] === 'Feature') {
    ring = outerRingOf(root['geometry']);
    props = propsOf(root['properties']);
  } else {
    ring = outerRingOf(root);
  }

  if (!ring) throw new ParcelImportError('Dosyada Polygon veya MultiPolygon geometrisi bulunamadı.');
  return { ring, props, metricCrs };
}

function decodeXml(s: string): string {
  const entities = (t: string): string =>
    t
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, '&');
  let out = '';
  let last = 0;
  const cdata = /<!\[CDATA\[([\s\S]*?)\]\]>/g;
  let m: RegExpExecArray | null;
  while ((m = cdata.exec(s)) !== null) {
    out += entities(s.slice(last, m.index)) + (m[1] ?? '');
    last = m.index + m[0].length;
  }
  return out + entities(s.slice(last));
}

function extractKml(text: string): Extracted {
  let scope = text;
  const placemarks = text.match(/<(?:\w+:)?Placemark[\s>][\s\S]*?<\/(?:\w+:)?Placemark>/g);
  if (placemarks) {
    const withPoly = placemarks.find((p) => /<(?:\w+:)?Polygon[\s>]/.test(p));
    if (withPoly) scope = withPoly;
  }
  const poly = /<(?:\w+:)?Polygon[\s>][\s\S]*?<\/(?:\w+:)?Polygon>/.exec(scope);
  if (!poly) throw new ParcelImportError('KML dosyasında Polygon bulunamadı.');
  const outer = /<(?:\w+:)?outerBoundaryIs[\s>][\s\S]*?<\/(?:\w+:)?outerBoundaryIs>/.exec(poly[0]);
  const coordMatch = /<(?:\w+:)?coordinates[^>]*>([\s\S]*?)<\/(?:\w+:)?coordinates>/.exec(
    outer ? outer[0] : poly[0],
  );
  if (!coordMatch) throw new ParcelImportError('KML Polygon içinde koordinat bulunamadı.');

  const ring: Point[] = [];
  for (const tok of decodeXml(coordMatch[1] ?? '').trim().split(/\s+/)) {
    if (tok === '') continue;
    const parts = tok.split(',').map(Number);
    const x = parts[0];
    const y = parts[1];
    if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y)) {
      throw new ParcelImportError('KML koordinatları okunamadı.');
    }
    ring.push([x, y]);
  }

  const props: Props = new Map();
  const dataRe = /<(?:\w+:)?Data\s+name\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>\s*<(?:\w+:)?value>([\s\S]*?)<\/(?:\w+:)?value>/g;
  const simpleRe = /<(?:\w+:)?SimpleData\s+name\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/(?:\w+:)?SimpleData>/g;
  for (const re of [dataRe, simpleRe]) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(scope)) !== null) {
      const name = decodeXml(m[1] ?? m[2] ?? '');
      const nk = normalizeKey(name);
      if (!props.has(nk)) props.set(nk, decodeXml(m[3] ?? '').trim());
    }
  }
  return { ring, props, metricCrs: false };
}

function isKml(fileName: string, text: string): boolean {
  if (fileName.toLowerCase().endsWith('.kml')) return true;
  const head = text.trimStart().slice(0, 100).toLowerCase();
  return head.startsWith('<kml') || head.startsWith('<?xml');
}

// ---------------------------------------------------------------------------
// Ana akış
// ---------------------------------------------------------------------------

export function importParcelFile(fileName: string, text: string): ParcelImportResult {
  const format: 'geojson' | 'kml' = isKml(fileName, text) ? 'kml' : 'geojson';
  const { ring: rawRing, props, metricCrs } = format === 'kml' ? extractKml(text) : extractGeoJson(text);
  const warnings: string[] = [];

  // Ardışık tekrar noktaları temizle, kapanış noktasını at.
  const ring: Point[] = [];
  for (const p of rawRing) {
    const prev = ring[ring.length - 1];
    if (prev && prev[0] === p[0] && prev[1] === p[1]) continue;
    ring.push(p);
  }
  if (ring.length > 1) {
    const f = ring[0];
    const l = ring[ring.length - 1];
    if (f && l && f[0] === l[0] && f[1] === l[1]) ring.pop();
  }
  if (ring.length < 3) throw new ParcelImportError('Parsel poligonu en az 3 farklı köşe içermeli.');

  const inRange = ring.every((p) => Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90);
  const coordinateSystem: 'wgs84_lnglat' | 'metric_xy' = !metricCrs && inRange ? 'wgs84_lnglat' : 'metric_xy';
  if (coordinateSystem === 'metric_xy') warnings.push('Koordinatlar metrik varsayıldı');

  const local = toLocalMetric(ring, coordinateSystem);
  const computedArea = polygonArea(local);
  const isConcave = !isConvexPolygon(local);
  if (isConcave) warnings.push(CONCAVE_WARNING);

  // Alan
  const rawArea = lookup(props, ALIASES.alan);
  let grossAreaM2 = computedArea;
  let areaSource: 'properties' | 'computed' = 'computed';
  if (rawArea !== undefined) {
    const parsed = parseAreaValue(rawArea, computedArea);
    if (parsed) {
      grossAreaM2 = parsed.value;
      areaSource = 'properties';
      if (parsed.ambiguous) {
        warnings.push(
          `Alan değeri "${textValue(rawArea)}" belirsiz; hesaplanan alana yakın okuma seçildi (${parsed.value} m²), kontrol edin`,
        );
      }
      if (computedArea > 0) {
        const dev = Math.abs(parsed.value - computedArea) / computedArea;
        if (dev > 0.5) {
          warnings.push(
            `Tapu alanı (${parsed.value} m²) çizimden hesaplanan alandan (${computedArea.toFixed(2)} m²) %${(dev * 100).toFixed(0)} sapıyor: alan bilgisi şüpheli, kontrol edin`,
          );
        } else if (dev > 0.02) {
          warnings.push(
            `Tapu alanı (${parsed.value} m²) çizimden hesaplanan alandan (${computedArea.toFixed(2)} m²) %${(dev * 100).toFixed(1)} sapıyor`,
          );
        }
      }
    } else {
      warnings.push(`Alan değeri "${textValue(rawArea)}" okunamadı; poligondan hesaplandı`);
    }
  }
  if (!(grossAreaM2 > 0)) throw new ParcelImportError('Parsel alanı hesaplanamadı (poligon dejenere).');

  const il = textValue(lookup(props, ALIASES.il));
  const ilce = textValue(lookup(props, ALIASES.ilce));
  const mahalle = textValue(lookup(props, ALIASES.mahalle));
  const ada = textValue(lookup(props, ALIASES.ada));
  const parsel = textValue(lookup(props, ALIASES.parsel));

  try {
    const parcel = ParcelSchema.parse({
      id: ada !== '' && parsel !== '' ? `${ada}-${parsel}` : 'imported',
      il,
      ilce,
      mahalle,
      ada,
      parsel,
      grossAreaM2,
      abandonmentAreaM2: 0,
      coordinateSystem,
      polygonCoordinates: ring,
      edges: ring.map((_, i) => ({ edgeIndex: i, role: i === 0 ? 'front_road' : 'side_neighbor' })),
    });
    return { parcel, format, areaSource, isConcave, warnings };
  } catch (e) {
    throw new ParcelImportError(`Parsel doğrulanamadı: ${e instanceof Error ? e.message : String(e)}`);
  }
}

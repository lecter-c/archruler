import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ParcelImportError,
  importParcelFile,
  normalizeKey,
  parseAreaValue,
} from '../parcel-importer';

type Ring = [number, number][];

/** Ankara civarında w×h metre dikdörtgen (lng,lat), kapalı halka. */
function rectRing(w: number, h: number): Ring {
  const lng0 = 32.854;
  const lat0 = 39.92;
  const dlat = h / 111195;
  const dlng = w / (111195 * Math.cos((lat0 * Math.PI) / 180));
  return [
    [lng0, lat0],
    [lng0 + dlng, lat0],
    [lng0 + dlng, lat0 + dlat],
    [lng0, lat0 + dlat],
    [lng0, lat0],
  ];
}

function feature(ring: Ring, properties: Record<string, unknown> = {}): unknown {
  return { type: 'Feature', properties, geometry: { type: 'Polygon', coordinates: [ring] } };
}

const TR_PROPS = {
  İl: 'İzmir',
  İlçe: 'Konak',
  Mahalle: 'Alsancak',
  Ada: '12',
  Parsel: '3',
  Alan: '450,25 m2',
};

describe('parseAreaValue', () => {
  it.each([
    ['1.245,67', 1245.67],
    ['450,25 m2', 450.25],
    ['450,25 m²', 450.25],
    ['450,25m2', 450.25],
    [' 1.245,67 M2 ', 1245.67],
    ['1245.67', 1245.67],
    ['1 245,67', 1245.67],
    ['450,25 metrekare', 450.25],
    ['450,25 MetreKare', 450.25],
  ])('%j → %f', (raw, expected) => {
    const r = parseAreaValue(raw);
    expect(r).not.toBeNull();
    expect(r?.value).toBeCloseTo(expected, 6);
    expect(r?.ambiguous).toBe(false);
  });

  it('number tipi aynen', () => {
    expect(parseAreaValue(612.5)).toEqual({ value: 612.5, ambiguous: false });
  });

  it('geçersiz / negatif / sıfır → null', () => {
    for (const bad of ['abc', '', '   ', '-5', '-450,25 m2', '0', '0,00', 0, -3, NaN, null, undefined, {}, '12,3,4x']) {
      expect(parseAreaValue(bad)).toBeNull();
    }
  });

  it('belirsiz "1.234": hesaplanan alana yakın okuma seçilir', () => {
    expect(parseAreaValue('1.234', 1200)).toEqual({ value: 1234, ambiguous: true });
    expect(parseAreaValue('1.234', 1.3)).toEqual({ value: 1.234, ambiguous: true });
    expect(parseAreaValue('1.234')).toEqual({ value: 1234, ambiguous: true });
  });
});

describe('normalizeKey', () => {
  it('Türkçe karakter ve harf duyarsız', () => {
    expect(normalizeKey('İlçe')).toBe('ilce');
    expect(normalizeKey('İL')).toBe('il');
    expect(normalizeKey('ILCE')).toBe('ilce');
    expect(normalizeKey('Ada_No')).toBe('adano');
    expect(normalizeKey('İlçeAd')).toBe('ilcead');
    expect(normalizeKey('ilAd')).toBe('ilad');
    expect(normalizeKey('Tapu Alanı')).toBe('tapualani');
    expect(normalizeKey('YÜZÖLÇÜMÜ')).toBe('yuzolcumu');
  });
});

describe('importParcelFile — GeoJSON', () => {
  it('FeatureCollection künye ve alan eşler', () => {
    const fc = {
      type: 'FeatureCollection',
      features: [
        feature(rectRing(20, 30), {
          ilAd: 'Ankara',
          ilceAd: 'Çankaya',
          mahalleAd: 'Kızılay',
          adaNo: '1234',
          parselNo: '5',
          alan: '1.234,56',
        }),
      ],
    };
    const r = importParcelFile('p.geojson', JSON.stringify(fc));
    expect(r.format).toBe('geojson');
    expect(r.areaSource).toBe('properties');
    expect(r.parcel.il).toBe('Ankara');
    expect(r.parcel.ilce).toBe('Çankaya');
    expect(r.parcel.mahalle).toBe('Kızılay');
    expect(r.parcel.ada).toBe('1234');
    expect(r.parcel.parsel).toBe('5');
    expect(r.parcel.id).toBe('1234-5');
    expect(r.parcel.grossAreaM2).toBeCloseTo(1234.56, 6);
    expect(r.parcel.coordinateSystem).toBe('wgs84_lnglat');
    expect(r.parcel.edges[0]?.role).toBe('front_road');
    expect(r.parcel.edges.slice(1).every((e) => e.role === 'side_neighbor')).toBe(true);
    expect(r.isConcave).toBe(false);
  });

  it('Türkçe karakterli/büyük harfli anahtarlar ve birimli alan', () => {
    const r = importParcelFile('p.json', JSON.stringify(feature(rectRing(15, 30), TR_PROPS)));
    expect(r.parcel.il).toBe('İzmir');
    expect(r.parcel.ilce).toBe('Konak');
    expect(r.parcel.mahalle).toBe('Alsancak');
    expect(r.parcel.ada).toBe('12');
    expect(r.parcel.parsel).toBe('3');
    expect(r.parcel.grossAreaM2).toBeCloseTo(450.25, 6);
    expect(r.areaSource).toBe('properties');
  });

  it('büyük harfli anahtar varyantları', () => {
    const props = { IL: 'Bursa', ILCE: 'Nilüfer', MAHALLE_AD: 'Özlüce', ADA_NO: '7', PARSEL_NO: '9', ALAN: '600' };
    const r = importParcelFile('p.json', JSON.stringify(feature(rectRing(20, 30), props)));
    expect(r.parcel.il).toBe('Bursa');
    expect(r.parcel.ilce).toBe('Nilüfer');
    expect(r.parcel.mahalle).toBe('Özlüce');
    expect(r.parcel.ada).toBe('7');
    expect(r.parcel.parsel).toBe('9');
    expect(r.parcel.grossAreaM2).toBe(600);
  });

  it('Feature + MultiPolygon → ilk dış halka', () => {
    const f = {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'MultiPolygon',
        coordinates: [[rectRing(20, 30)], [rectRing(5, 5)]],
      },
    };
    const r = importParcelFile('p.geojson', JSON.stringify(f));
    expect(r.parcel.polygonCoordinates).toHaveLength(4);
    expect(r.parcel.grossAreaM2).toBeCloseTo(600, -1);
  });

  it('özelliksiz dörtgen → computed', () => {
    const r = importParcelFile('p.geojson', JSON.stringify(feature(rectRing(20, 30))));
    expect(r.areaSource).toBe('computed');
    expect(r.parcel.grossAreaM2).toBeCloseTo(600, -1);
    expect(r.parcel.id).toBe('imported');
    expect(r.parcel.il).toBe('');
  });

  it('belirsiz "1.234" + hesaplanan ~1200 → 1234 + uyarı', () => {
    const r = importParcelFile('p.geojson', JSON.stringify(feature(rectRing(40, 30), { alan: '1.234' })));
    expect(r.parcel.grossAreaM2).toBe(1234);
    expect(r.warnings.some((w) => w.includes('belirsiz'))).toBe(true);
  });

  it('geçersiz alan yok sayılır + uyarı', () => {
    const r = importParcelFile('p.geojson', JSON.stringify(feature(rectRing(20, 30), { alan: '-5' })));
    expect(r.areaSource).toBe('computed');
    expect(r.warnings.some((w) => w.includes('okunamadı'))).toBe(true);
  });

  it('alan sapması uyarıları', () => {
    const small = importParcelFile('p.geojson', JSON.stringify(feature(rectRing(20, 30), { alan: '640' })));
    expect(small.warnings.some((w) => w.includes('sapıyor') && !w.includes('şüpheli'))).toBe(true);
    const big = importParcelFile('p.geojson', JSON.stringify(feature(rectRing(20, 30), { alan: '2000' })));
    expect(big.warnings.some((w) => w.includes('şüpheli'))).toBe(true);
    expect(big.parcel.grossAreaM2).toBe(2000);
  });

  it('L-parsel → isConcave + uyarı', () => {
    const l = [0, 0, 20, 0, 20, 10, 10, 10, 10, 20, 0, 20];
    const ring: Ring = [];
    for (let i = 0; i < l.length; i += 2) ring.push([l[i] as number, l[i + 1] as number]);
    ring.push([0, 0]);
    const lngRing = ring.map(([x, y]): [number, number] => [32.854 + x * 0.00001, 39.92 + y * 0.00001]);
    const r = importParcelFile('p.geojson', JSON.stringify(feature(lngRing)));
    expect(r.isConcave).toBe(true);
    expect(r.warnings).toContain('Parsel konkav: zarf boolean fark yöntemiyle hesaplanır; içbükey köşeleri kontrol edin');
  });

  it('crs EPSG:5254 + 6 haneli koordinatlar → metric_xy', () => {
    const fc = {
      type: 'FeatureCollection',
      crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::5254' } },
      features: [
        feature([
          [500000, 4400000],
          [500020, 4400000],
          [500020, 4400030],
          [500000, 4400030],
          [500000, 4400000],
        ]),
      ],
    };
    const r = importParcelFile('p.geojson', JSON.stringify(fc));
    expect(r.parcel.coordinateSystem).toBe('metric_xy');
    expect(r.parcel.grossAreaM2).toBeCloseTo(600, 6);
  });

  it('crs olmadan büyük koordinatlar → metric_xy + uyarı', () => {
    const f = feature([
      [500000, 4400000],
      [500020, 4400000],
      [500020, 4400030],
      [500000, 4400030],
    ]);
    const r = importParcelFile('p.geojson', JSON.stringify(f));
    expect(r.parcel.coordinateSystem).toBe('metric_xy');
    expect(r.warnings.some((w) => w.includes('metrik varsayıldı'))).toBe(true);
  });

  it('kapalı halka (son=ilk) → 4 köşe', () => {
    const r = importParcelFile('p.geojson', JSON.stringify(feature(rectRing(20, 30))));
    expect(r.parcel.polygonCoordinates).toHaveLength(4);
    expect(r.parcel.edges).toHaveLength(4);
  });

  it('ardışık tekrar noktalar temizlenir', () => {
    const ring = rectRing(20, 30);
    const dup: Ring = [ring[0] as [number, number], ...ring];
    const r = importParcelFile('p.geojson', JSON.stringify(feature(dup)));
    expect(r.parcel.polygonCoordinates).toHaveLength(4);
  });

  it('poligonsuz → ParcelImportError', () => {
    const f = { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [32, 39] } };
    expect(() => importParcelFile('p.geojson', JSON.stringify(f))).toThrow(ParcelImportError);
  });

  it('bozuk JSON → ParcelImportError', () => {
    expect(() => importParcelFile('p.geojson', '{ bozuk')).toThrow(ParcelImportError);
  });
});

describe('importParcelFile — KML', () => {
  const coords = (ring: Ring): string => ring.map((p) => `${p[0]},${p[1]},0`).join(' ');

  it('ExtendedData + CDATA → künye ve koordinatlar', () => {
    const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark>
<ExtendedData>
  <Data name="İl"><value>Ankara</value></Data>
  <Data name="ilceAd"><value>Çankaya</value></Data>
  <Data name="Mahalle"><value><![CDATA[Kızılay & Çevresi]]></value></Data>
  <Data name="Ada_No"><value>1234</value></Data>
  <Data name="Parsel"><value>5</value></Data>
</ExtendedData>
<Polygon><outerBoundaryIs><LinearRing><coordinates>
${coords(rectRing(20, 30))}
</coordinates></LinearRing></outerBoundaryIs></Polygon>
</Placemark></Document></kml>`;
    const r = importParcelFile('p.kml', kml);
    expect(r.format).toBe('kml');
    expect(r.parcel.il).toBe('Ankara');
    expect(r.parcel.ilce).toBe('Çankaya');
    expect(r.parcel.mahalle).toBe('Kızılay & Çevresi');
    expect(r.parcel.ada).toBe('1234');
    expect(r.parcel.polygonCoordinates).toHaveLength(4);
    expect(r.parcel.polygonCoordinates[0]).toEqual([32.854, 39.92]);
    expect(r.areaSource).toBe('computed');
    expect(r.parcel.grossAreaM2).toBeCloseTo(600, -1);
  });

  it('Data name="İlçe" ve Türkçe alan künye/alan eşler', () => {
    const data = Object.entries(TR_PROPS)
      .map(([k, v]) => `<Data name="${k}"><value>${v}</value></Data>`)
      .join('');
    const kml = `<kml><Placemark><ExtendedData>${data}</ExtendedData><Polygon><outerBoundaryIs><LinearRing><coordinates>${coords(rectRing(15, 30))}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>`;
    const r = importParcelFile('x.txt', kml);
    expect(r.format).toBe('kml');
    expect(r.parcel.il).toBe('İzmir');
    expect(r.parcel.ilce).toBe('Konak');
    expect(r.parcel.mahalle).toBe('Alsancak');
    expect(r.parcel.ada).toBe('12');
    expect(r.parcel.parsel).toBe('3');
    expect(r.parcel.grossAreaM2).toBeCloseTo(450.25, 6);
  });

  it('SimpleData desteklenir', () => {
    const kml = `<kml><Placemark><ExtendedData><SchemaData><SimpleData name="MAHALLE">Çiğli &amp; Köy</SimpleData></SchemaData></ExtendedData><Polygon><outerBoundaryIs><LinearRing><coordinates>${coords(rectRing(20, 30))}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>`;
    expect(importParcelFile('a.kml', kml).parcel.mahalle).toBe('Çiğli & Köy');
  });

  it('Polygon yoksa → ParcelImportError', () => {
    expect(() => importParcelFile('a.kml', '<kml><Placemark></Placemark></kml>')).toThrow(ParcelImportError);
  });
});

describe('samples/', () => {
  const dir = resolve(__dirname, '../../../samples');

  it('ornek-tkgm.geojson hatasız içe aktarılır', () => {
    const r = importParcelFile('ornek-tkgm.geojson', readFileSync(resolve(dir, 'ornek-tkgm.geojson'), 'utf8'));
    expect(r.format).toBe('geojson');
    expect(r.areaSource).toBe('properties');
    expect(r.parcel.grossAreaM2).toBeCloseTo(601.35, 6);
    expect(r.parcel.ilce).toBe('Çankaya');
    expect(r.parcel.polygonCoordinates).toHaveLength(4);
    expect(r.isConcave).toBe(false);
  });

  it('ornek-tkgm.kml hatasız içe aktarılır', () => {
    const r = importParcelFile('ornek-tkgm.kml', readFileSync(resolve(dir, 'ornek-tkgm.kml'), 'utf8'));
    expect(r.format).toBe('kml');
    expect(r.areaSource).toBe('properties');
    expect(r.parcel.grossAreaM2).toBeCloseTo(601.35, 6);
    expect(r.parcel.mahalle).toBe('Kızılay');
    expect(r.parcel.polygonCoordinates).toHaveLength(4);
  });
});

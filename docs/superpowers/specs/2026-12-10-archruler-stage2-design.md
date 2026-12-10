# ArchRuler Aşama 2 — Stüdyo Arayüzü, TKGM İçe Aktarıcı, Yençok Kontrolü

Tarih: 2026-12-10 · Durum: taslak

## Amaç ve neden
ArchRuler, mimarlık ofisinin **ofis içi ön kontrol** aracıdır. Bir parselin PAİY'e göre yapılaşma zarfını, TAKS/KAKS ve %30 emsal harici hesabını hızlıca görmek, TKGM'den indirilen parseli doğrudan yükleyip kenar rollerini kanvasta düzeltmek ve sonucu A4 ön kontrol föyü olarak yazdırmak için kullanılır. Rapor resmî başvuru belgesi değildir; müşteri/belediye sunumu hedeflenmez.

## Hedefler
1. Motora Yençok (bina yüksekliği) kontrolü.
2. Tarayıcıda, harici API olmadan çalışan TKGM GeoJSON / KML parsel içe aktarıcı.
3. Üç panelli, teknik pafta estetiğinde stüdyo arayüzü; her girdi değişikliğinde anında yeniden hesap.
4. Ölçekli, interaktif SVG parsel/çekme kanvası (kenar rolü ve kenara özel çekme kanvastan düzenlenir).
5. `@media print` ile temiz A4 ön kontrol föyü.

## Hedef dışı
Backend, kalıcı kayıt (localStorage dahil), harita altlığı, PDF/imar durumu OCR, konkav parsel zarf düzeltmesi, çoklu parsel, kullanıcı hesabı.

## Anti-hedefler (çalışsa bile başarısızlık sayılır)
- `src/engine/` veya `src/ingestion/` içine React/DOM/fetch girmesi.
- Mevcut 58 testten herhangi birinin bozulması veya beklentisinin değiştirilmesi.
- Jenerik SaaS görünümü: mor-mavi gradyan, yumuşak gölgeli kart, yuvarlak plastik buton.

## Kısıtlar
- Zod 4 (`.prefault` kuralı), TypeScript 7, Vitest 5, React 19, Vite 8, Tailwind 4 (`@tailwindcss/vite`).
- `CLAUDE.md` kuralları geçerli (saflık, sabitler `PAIY_DEFAULTS`/`overrides`'tan, round2 yalnızca çıktıda, her kural AuditStep üretir, TDD).
- Kurulacak paketler yalnızca: `vite`, `@vitejs/plugin-react`, `react`, `react-dom`, `@types/react`, `@types/react-dom`, `tailwindcss`, `@tailwindcss/vite`, `lucide-react`. Webfont indirilmez (çevrimdışı çalışır).
- Klasör git deposu değil; commit yok.

## Yaklaşımlar
- **A) Tek durum nesnesi + elle yazılmış SVG — SEÇİLDİ.** Parsel/imar/program tek `useReducer` durumunda; her değişiklikte `evaluateCompliance` `useMemo` içinde çalışır (motor ms mertebesinde). Kanvas saf SVG; yazdırmada vektör kalır. Yeni bağımlılık yok.
- B) react-hook-form + Zustand: iki ek bağımlılık, Zod şemalarının ikinci kez bağlanması; bu boyut için fazla.
- C) Konva vb. canvas kütüphanesi: yazdırmada bitmap, pafta estetiği zor; tek parsel için gereksiz.
Kullanıcı A'yı seçti.

## Tasarım

### 1. Motor eki — Yençok
- `BuildingProgramSchema`: `plannedHeightM: z.number().positive().optional()`.
- Yeni `src/engine/rules/height.ts`: `computeHeight({ zoning, program })` → `{ audit: AuditStep[] }`. `zoning.yencokM` ve `program.plannedHeightM` ikisi de varsa tek adım: ruleId `height.yencok`, clause `PAİY Yençok (imar planı)`, unit `m`, result = plannedHeightM, formula `"<planlanan> ≤|> <yencok>"`, `plannedHeightM > yencokM + comparisonEpsilon` → `fail`, değilse `pass`, overrideApplied false. Biri eksikse adım üretilmez (boş dizi).
- `evaluator.ts`: setbacks'ten hemen sonra height audit'i eklenir. Rapor şemasına opsiyonel alan eklenmez (sonuç auditTrail'de).
- Testler (önce yazılır): Yençok geçer, Yençok aşar (isCompliant false), biri eksikse adım yok.

### 2. Hazır senaryolar (arayüz ile testlerin ortak verisi)
- Test yardımcıları `rectParcel`, `zoningOf`, `programOf`, `STD_ROLES` → `src/engine/presets/builders.ts`'e taşınır; `src/engine/__tests__/fixtures.ts` bunları yeniden export eder (mevcut testler değişmeden çalışır).
- `src/engine/presets/scenarios.ts`: `SCENARIO_PRESETS: { id, label, description, input: EvaluateInput }[]`, `Standart 4 Kat`, `8 Katlı +2m Çekme`, `Köşe Parsel`, `Yola Terkli`, `Bitişik Nizam`, `Plan Notu %20 Override`. Değerler `evaluator.scenarios.test.ts`'teki ilgili senaryolardan alınır; arayüzde anlamlı görünmesi için birimler (units) ve %30 alanları dolu olur. İlk preset varsayılan açılış durumudur.
- Yeni test `presets.test.ts`: her preset parse edilir ve değerlendirilir; Standart 4 Kat uygun, diğerlerinin beklenen kilit değerleri (ör. 8 kat yan çekme 5.00, terkli net 850, override cap oranı 0.20) assert edilir.

### 3. Tip kontrolü ayrımı (saflığın mekanik güvencesi)
- `tsconfig.core.json`: `src/engine/**/*.ts`, `src/ingestion/**/*.ts`; lib `ES2022` (DOM YOK).
- `tsconfig.app.json`: `src/**/*.ts`, `src/**/*.tsx`, `vite.config.ts`, `vitest.config.ts`; lib `ES2022`, `DOM`, `DOM.Iterable`; `jsx: react-jsx`.
- `tsconfig.json` ortak `compilerOptions` taban dosyası olur (diğerleri `extends`).
- `typecheck`: `tsc -p tsconfig.core.json && tsc -p tsconfig.app.json`.
- `vitest.config.ts` include `src/**/__tests__/**/*.test.ts` aynen kalır; içe aktarıcı testi `src/ingestion/__tests__/parcel-importer.test.ts` olur.

### 4. TKGM içe aktarıcı — `src/ingestion/parcel-importer.ts`
- Saf, DOM'suz (KML için `DOMParser` KULLANILMAZ; metin tabanlı küçük ayrıştırıcı). Motoru import edebilir (`toLocalMetric`, `polygonArea`, `ParcelSchema`).
- API: `importParcelFile(fileName: string, text: string): ParcelImportResult` → `{ parcel: Parcel, format: 'geojson' | 'kml', areaSource: 'properties' | 'computed', warnings: string[] }`. Hatalar `ParcelImportError` (Türkçe mesaj) fırlatır.
- Format tespiti: uzantı `.kml` veya içerik `<kml`/`<?xml` ile başlıyorsa KML; aksi halde JSON.
- GeoJSON: `FeatureCollection` (geometrisi Polygon/MultiPolygon olan ilk feature), `Feature` veya çıplak geometri. Polygon → dış halka `coordinates[0]`; MultiPolygon → `coordinates[0][0]`. Z değeri atılır. Ardışık tekrar noktalar temizlenir; kapanış noktası şema normalize eder.
- KML: ilk `<Polygon>` içindeki `<outerBoundaryIs>…<coordinates>` metni; `lng,lat[,alt]` boşlukla ayrılmış. Özellikler: `<ExtendedData>` içindeki `<Data name="…"><value>…</value></Data>` ve `<SimpleData name="…">…</SimpleData>`; CDATA ve temel XML entity'leri (`&amp; &lt; &gt; &quot; &apos;`) çözülür.
- Özellik eşleme (anahtarlar küçük harfe, Türkçe karakterler ASCII'ye indirgenip karşılaştırılır): il ← `il`, `ilad`, `il_adi`; ilce ← `ilce`, `ilcead`, `ilce_adi`; mahalle ← `mahalle`, `mahallead`, `mahalle_adi`; ada ← `ada`, `adano`, `ada_no`; parsel ← `parsel`, `parselno`, `parsel_no`; alan ← `alan`, `yuzolcum`, `tapualani`, `tapu_alani`. (TKGM'nin gerçek anahtar adları örnek dosyayla doğrulanmadı; eşleme bilerek geniş tutuldu.)
- Sayı ayrıştırma: number aynen; string içinde virgül varsa noktalar binlik sayılıp silinir, virgül ondalığa çevrilir (`"1.234,56"` → 1234.56). Virgül yoksa ve metin `^\d{1,3}(\.\d{3})+$` kalıbına uyuyorsa (ör. `"1.234"`) iki okuma da adaydır (1.234 ve 1234): poligondan hesaplanan alana oransal olarak daha yakın olan seçilir ve uyarı eklenir. Diğer durumlarda `Number()`. Geçersizse alan yok sayılır + uyarı. (Kurucu kararı.)
- Koordinat sistemi: tüm noktalar |lng| ≤ 180 ve |lat| ≤ 90 ise `wgs84_lnglat`; değilse `metric_xy` + uyarı ("koordinatlar metrik varsayıldı").
- Alan: özelliklerde geçerli alan varsa `grossAreaM2` = o ve `areaSource: 'properties'`; yoksa `polygonArea(toLocalMetric(...))` ve `'computed'`. İkisi de varsa ve %2'den fazla farklıysa uyarı.
- Tapu alanı (properties) her zaman önceliklidir (yasal alan); hesaplanan alandan %2'den fazla saparsa uyarı, %50'den fazla saparsa daha belirgin uyarı ("alan bilgisi şüpheli, kontrol edin"). Sessiz düzeltme yapılmaz. (Kurucu kararı.)
- Konkavlık: dış halka konkavsa (ardışık kenar çapraz çarpım işaretleri karışık) `warnings`'e "Parsel konkav: yapılaşma zarfı olması gerekenden dar hesaplanabilir" eklenir; sonuçta ayrıca `isConcave: boolean` döner. Arayüz, parsel konkavsa kanvasın alt ortasında amber renkli küçük not gösterir. Motor tarafında da `geometry.ts`'e saf `isConvexPolygon` yardımcı fonksiyonu eklenip testlenir; içe aktarıcı onu kullanır. (Kurucu kararı — ofis içi güven için.)
- Koordinat sistemi notu: GeoJSON'da `crs` üyesi varsa ve EPSG:4326/CRS84 değilse `metric_xy` kabul edilir. Küçük değerli metrik koordinatların WGS84 sanılması kabul edilen bir sınırdır (gerçek TKGM dosyaları WGS84'tür). (Kurucu kararı.)
- Kenarlar: kenar 0 `front_road`, diğerleri `side_neighbor`. Eksik künye alanları boş string yerine şemanın kabul ettiği bir yer tutucu ile doldurulur (şema boş string kabul ediyorsa `''`). `id` = `ada-parsel` ya da `imported`. Sonuç `ParcelSchema.parse` edilir.
- Testler: TKGM benzeri GeoJSON FeatureCollection (özellikli, `"alan": "1.234,56"`), Feature + MultiPolygon, özelliksiz GeoJSON (alan hesaplanır, ~beklenen m² `toBeCloseTo`), KML (ExtendedData + CDATA), metrik koordinatlı dosya uyarısı, poligonsuz dosya → `ParcelImportError`, bozuk JSON → `ParcelImportError`. Ek: `"1.234"` belirsiz alan → hesaplanan alana yakın okuma seçilir; konkav L-parsel → `isConcave: true` + uyarı; `crs` metrik → `metric_xy`. Ayrıca elle test için `samples/ornek-tkgm.geojson` ve `samples/ornek-tkgm.kml` (Ankara civarı, ~20×30 m dörtgen) eklenir.

### 5. Arayüz altyapısı
- `index.html` (lang="tr", başlık "ArchRuler — PAİY Kontrol"), `vite.config.ts` (react + tailwindcss eklentileri), `src/main.tsx`, `src/index.css` (`@import "tailwindcss";` + `@theme` token'ları + print stilleri). Scriptler: `dev: vite`, `build: vite build` (build öncesi typecheck ZORUNLU değil; ayrı komut).

### 6. Görsel dil
- Token'lar: kâğıt `#FAFAFA`, mürekkep `#111111`, ikincil çizgi `#8A8A8A`, hairline `#D4D4D4`; PASS `#1B5E20`, WARNING `#B26A00`, FAIL `#C62828`; ön yol vurgusu turuncu `#E8590C` + kalın siyah çizgi.
- Köşe yarıçapı 0 (en fazla 2px), gölge yok, gradyan yok. Kenarlıklar 1px.
- Fontlar: sistem fontları; sayılar `ui-monospace, "JetBrains Mono", "Cascadia Mono", Consolas, monospace` + `tabular-nums`. Bölüm başlıkları küçük, büyük harf, harf aralıklı (pafta antet dili). Butonlar dikdörtgen, hairline kenarlı, hover'da ters renk (siyah zemin beyaz yazı).
- Durum renkleri yalnızca anlam için kullanılır.

### 7. Stüdyo yerleşimi (`h-screen`, grid: üst bar + 3 sütun)
```
┌ ARCHRULER // PAİY KONTROL MOTORU  [Senaryo ▾]        [TKGM GeoJSON/KML Yükle] [Ön Kontrol Föyü Yazdır (A4)] ┐
├──────────── GİRDİ (≈340px, scroll) ─┬──────────── KANVAS (esnek) ───────────┬─ KONTROL (≈380px, scroll) ─┤
│ PARSEL / İMAR / ▸PLAN NOTU / PROGRAM │ parsel + taramalı zarf + ölçüler       │ DAMGA · 3 metrik · AUDIT  │
└──────────────────────────────────────┴───────────────────────────────────────┴───────────────────────────┘
```
- Parsel içe aktarma aksiyonu: yalnızca `parcel` değiştirilir (`abandonmentAreaM2` = 0), `zoning` ve `program` korunur, `presetId` = null, `selectedEdge` = null, zoom sıfırlanır; uyarılar `importNotice`'te gösterilir. (Kurucu kararı.)
- Durum: `src/ui/state/studio-reducer.ts` — `{ parcel: ParcelInput, zoning: ZoningRulesInput, program: BuildingProgramInput, selectedEdge: number | null, presetId: string | null, importNotice: { kind: 'ok' | 'error', text: string } | null }` ve aksiyonlar (preset yükle, alan güncelle, kenar rolü/çekme değiştir, birim ekle/sil, parsel içe aktar, kenar seç). Herhangi bir manuel değişiklik `presetId`'yi `null` yapar (dropdown "— Özel —" gösterir).
- Hesap: `useMemo` içinde `evaluateCompliance` try/catch; hata varsa Zod mesajları sağ panelde kırmızı kutu, son geçerli rapor soluk (opacity) gösterilir; kanvas son geçerli zarfı çizer.
- Üst bar: senaryo dropdown'ı (`SCENARIO_PRESETS`), yükle butonu (gizli `<input type=file accept=".geojson,.json,.kml">`) + tüm pencereye sürükle-bırak (sürüklerken tam ekran hairline çerçeveli "DOSYAYI BIRAKIN" katmanı), yazdır butonu (`window.print()`). İçe aktarma sonucu/hatası üst barın altında ince şerit bildirim (uyarılar dahil), kapatılabilir.
- Sol panel bölümleri: **Parsel** (il/ilçe/mahalle/ada/parsel metin; tapu alanı, terk; anlık `NET PARSEL` = tapu − terk, ≤0 ise kırmızı), **İmar Durumu** (nizam segment kontrolü Ayrık/Bitişik/Blok/İkiz, TAKS — boş bırakılabilir=null, KAKS, maks. kat, Yençok — boş=null, özel ön/yan/arka çekme — boş=null), **Plan Notu Override** (açılır/kapanır; `%30 Emsal Harici Oranı` 0–0.30 slider+input, `Açık Balkon Oranı` 0–0.30, `4 Kat Üstü Artış` m; ek olarak varsayılan ön/yan/arka çekme ve sosyal tesis oran/alan; değer `PAIY_DEFAULTS`'tan farklıysa yanında `OVERRIDE` etiketi ve tek tıkla varsayılana dön), **Bina Programı** (kat sayısı, `plannedHeightM`, `plannedFootprintM2`; bağımsız bölüm tablosu: birim kodu, kat, net, emsal brüt, açık balkon, gömme balkon, sil; "+ Bölüm Ekle"; `%30 Havuz` 4 alan; `%30 Dışı Zorunlu` 4 alan). Sayı girişleri `NumberField` bileşeni (mono, sağa hizalı, birim soneki, boş değer desteği).

### 8. Kanvas (`src/ui/canvas/ParcelCanvas.tsx`)
- Koordinatlar: `toLocalMetric(parcel.polygonCoordinates, parcel.coordinateSystem)` (motor export'u). Ekran dönüşümü: `X = x − minX`, `Y = maxY − y` (kuzey yukarı); viewBox = bbox + %18 pay; `preserveAspectRatio="xMidYMid meet"` → her zaman ortalı ve oran korunur. Zarf `report.buildableEnvelopePolygon` aynı dönüşümle çizilir (motorun yerel metrik koordinatları = aynı orijin; doğrulanmalı).
- Etiket boyutu viewBox birimiyle bbox köşegenine orantılı → zoomdan bağımsız okunur.
- Parsel: 1.5px mürekkep çizgi; `front_road` kenarı kalın siyah + dış tarafında turuncu şerit; `adjacent_wall` kesikli kalın; diğerleri ince.
- Zarf: hairline kenar + `<pattern>` 45° çapraz tarama (ince mürekkep çizgiler); zarf ile parsel arası çekme bandı boş kalır.
- Her kenar ortasında, kenarın dış normali yönünde ötelenmiş ve kenara paralel döndürülmüş (okunur yönde) ölçü etiketi: `12.40 m` ve altında `Ç 5.00 m` (adjacent için `Ç 0.00 m`). Rol kısaltması küçük harfle (`ÖN`, `YAN`, `ARKA`, `BİT`).
- Kenar seçimi: her kenarın üzerinde görünmez kalın (vektörel geniş) tıklama çizgisi; hover'da vurgu; seçili kenar turuncu kesikli. Seçimde kanvasın üst ortasında araç çubuğu: `KENAR n · uzunluk`, rol butonları (Ön Yol / Yan Komşu / Arka Komşu / Bitişik Duvar), "Özel çekme" sayı girişi + "Varsayılan" (customSetbackM'i kaldırır), kapat (Esc da kapatır). Değişiklik anında yeniden hesap.
- Zarf alanı 0 ise kanvas ortasında kırmızı çerçeveli `YAPILAŞMA ZARFI OLUŞMADI`.
- Alt sol: ölçek çubuğu (görünür genişliğin ≈%20'sine en yakın 1/2/5 × 10ⁿ m; zoom ile güncellenir). Üst sağ: kuzey oku (metrik koordinatlarda +y kuzey varsayımı; WGS84'te gerçek kuzey). Alt sağ: `+`, `−`, `Sıfırla` (viewBox merkez etrafında ölçekleme; fare tekerleği zoom; sürükleyerek kaydırma — kenar tıklamasıyla çakışmayacak şekilde yalnızca boş alanda).
- Statik mod prop'u (`interactive={false}`): araç çubuğu/zoom kontrolleri olmadan yazdırma föyünde aynı çizim.

### 9. Sağ panel
- Damga: büyük, çift hairline çerçeveli, eğimsiz: `MEVZUATA UYGUN` (yeşil) / `AYKIRILIK TESPİT EDİLDİ` (kırmızı) + fail/warning sayıları.
- Metrik barları (düz dolgu, gradyan yok; sınırı aşan kısım kırmızı): **Taban Alanı** `planlanan / etkin maks.` + belirleyici etiketi (`TAKS SINIRI` veya `ÇEKME ZARFI`: `maxTaksAreaM2 !== null && maxTaksAreaM2 <= buildableEnvelopeAreaM2` ise TAKS); **Ana Emsal** `kullanılan / maks.` + `kalan m²` (negatifse kırmızı); **%30 Havuz** `kullanılan (havuz toplamı) / tavan`, taşan m² kırmızı.
- Audit listesi: her satırda clause (`PAİY m.23` biçimine kısaltılmış gösterim), açıklama, mono formül, sonuç + birim, durum rozeti `PASS/WARN/FAIL` (renkli dolu kare + metin), `OVERRIDE` rozeti (hairline). fail'ler en üstte değil, motor sırası korunur; üstte `Tümü / Sadece Aykırılık-Uyarı` filtresi.

### 10. A4 föy (`@media print`, `src/ui/print/PrintReport.tsx`)
- Ekranda gizli, baskıda görünür; baskıda üst bar, sol panel, interaktif kanvas ve sağ panel gizlenir.
- `@page { size: A4; margin: 12mm }`. İçerik: antet (ARCHRULER // PAİY ÖN KONTROL FÖYÜ, tarih, motor sürümü `report.paiyVersion`), künye tablosu (il/ilçe/mahalle/ada/parsel, nizam, TAKS, KAKS, maks. kat, Yençok), durum damgası, statik SVG pafta (ölçek çubuğu + kuzey oku dahil), özet metraj tablosu (net parsel, çekmeler, zarf alanı, maks. TAKS, etkin taban, maks. emsal, kullanılan emsal, kalan, %30 tavan/kullanılan/taşan, %30 dışı toplam), tam audit tablosu (sayfa kırılımında satır bölünmez, tablo başlığı tekrar eder), en altta: "Ofis içi ön kontrol çıktısıdır; resmî imar durumu ve ruhsat incelemesi yerine geçmez."

## Doğrulama
`npm run typecheck`, `npm test` (58 eski + yeni testler), `npm run build` hatasız. `npm run dev` + dahili tarayıcı: her preset yüklenir, kenar tıklanıp rol/çekme değiştirilir ve zarf güncellenir, `samples/` dosyaları yüklenir, çöken zarf uyarısı görülür, baskı önizlemesi (print media emülasyonu) kontrol edilir, konsolda hata yok.

## Kurucuya bırakılanlar
Bileşenlerin dosya bölümlemesi, Tailwind sınıf detayları, ikon seçimi (lucide), etiket çakışma önleme ayrıntıları, preset'lerdeki örnek birim sayıları.

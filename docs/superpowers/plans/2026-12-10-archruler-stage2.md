# ArchRuler Aşama 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Motora Yençok kontrolü, saf TKGM GeoJSON/KML içe aktarıcı ve teknik pafta estetiğinde 3 panelli React stüdyo arayüzü (interaktif SVG kanvas + A4 föy) eklemek.

**Architecture:** Saf çekirdek (`src/engine`, `src/ingestion`) DOM'suz tsconfig ile derlenir; arayüz (`src/ui`) tek `useReducer` durumu tutar ve her değişiklikte `evaluateCompliance`'ı `useMemo` içinde çalıştırır. Kanvas elle yazılmış SVG'dir; saf geometri yardımcıları ayrı dosyada test edilir.

**Tech Stack:** TypeScript 7, Zod 4, Vitest 5, React 19, Vite 8, Tailwind 4 (`@tailwindcss/vite`), lucide-react.

**Spec:** `docs/superpowers/specs/2026-12-10-archruler-stage2-design.md` — her görevde önce bu belgenin ilgili bölümünü oku.

## Global Constraints
- `CLAUDE.md` kuralları: `src/engine/` ve `src/ingestion/` içinde React/DOM/fetch/harici API yok; mevzuat sabitleri yalnızca `PAIY_DEFAULTS`/`zoning.overrides`'tan; round2 yalnızca çıktıda; her kural AuditStep üretir; TDD.
- Zod 4: iç default'lu nesneler için `.prefault({})`.
- Mevcut 58 testin hiçbiri değiştirilmez/silinmez; hepsi geçmeye devam eder.
- Kurulacak paketler yalnızca: `vite`, `@vitejs/plugin-react`, `react`, `react-dom`, `@types/react`, `@types/react-dom`, `tailwindcss`, `@tailwindcss/vite`, `lucide-react`. Webfont yok.
- Renkler: kâğıt `#FAFAFA`, mürekkep `#111111`, ikincil `#8A8A8A`, hairline `#D4D4D4`, PASS `#1B5E20`, WARNING `#B26A00`, FAIL `#C62828`, ön yol turuncu `#E8590C`. Köşe yarıçapı 0 (max 2px), gölge ve gradyan yok, 1px kenarlık. Sayılar mono + `tabular-nums`.
- Klasör git deposu değil: commit adımı yok, git komutu çalıştırma.
- `any` yok. Her görevin sonunda `npm run typecheck` ve `npm test` yeşil.

## Review Focus
1. Kullanıcı bir sayı alanını boşaltır (ör. KAKS) → çökme yok; sağ panelde hata kutusu, son geçerli rapor soluk gösterilir. (Task 4 testi: `evaluateSafely` boş/NaN alan.)
2. Terk ≥ tapu alanı → `computeTaksKaks` düz `Error` fırlatır (ZodError değil) → yakalanıp Türkçe mesajla gösterilir. (Task 4 testi.)
3. 12+ köşeli, kısa kenarlı içe aktarılmış parsel → viewBox doğru, ölçek çubuğu uzunluğu makul, her kenar için etiket konumu üretilir. (Task 5 testi.)
4. Tüm bağımsız bölümler silinir → değerlendirme çalışır, emsal 0. (Task 4 testi.)
5. Farklı köşe sayılı parsel içe aktarılırken eski `selectedEdge` ve terk değeri kalır → içe aktarma ikisini sıfırlar. (Task 4 testi.)

---

### Task 1: Motor — Yençok, konvekslik yardımcı fonksiyonu, hazır senaryolar (sonnet)

**Files:**
- Create: `src/engine/rules/height.ts`, `src/engine/presets/builders.ts`, `src/engine/presets/scenarios.ts`
- Modify: `src/engine/schemas/program.ts`, `src/engine/rules/geometry.ts`, `src/engine/rules/evaluator.ts`, `src/engine/index.ts`, `src/engine/__tests__/fixtures.ts` (yalnızca builders'tan re-export'a dönüşür)
- Test: `src/engine/__tests__/height.test.ts`, `src/engine/__tests__/presets.test.ts`, `src/engine/__tests__/geometry.test.ts` (ekleme)

**Interfaces:**
- Produces: `computeHeight(input: { zoning: ZoningRulesInput; program: BuildingProgramInput }): { audit: AuditStep[] }`; `isConvexPolygon(poly: readonly Point[]): boolean` (ardışık çapraz çarpımların hepsi aynı işaretli veya ~0 ise true; işaret yönden bağımsız); `interface ScenarioPreset { id: string; label: string; description: string; input: EvaluateInput }`; `SCENARIO_PRESETS: readonly ScenarioPreset[]` id'ler sırasıyla `standard-4` "Standart 4 Kat", `eight-floor` "8 Katlı +2m Çekme", `corner` "Köşe Parsel", `abandonment` "Yola Terkli", `attached` "Bitişik Nizam", `plan-note-20` "Plan Notu %20 Override"; `rectParcel`, `zoningOf`, `programOf`, `STD_ROLES`, `Roles` artık `src/engine/presets/builders.ts`'ten. Hepsi `src/engine/index.ts`'ten export.

- [ ] **Step 1: Failing testler** — `height.test.ts`: `it('yençok geçer')` yencokM 15.5, plannedHeightM 15.0 → `height.yencok` pass, rapor isCompliant true; `it('yençok aşar')` yencokM 12.5, plannedHeightM 14.0 → `fail`, isCompliant false, formula `"14 > 12.5"`; `it('biri eksikse adım yok')` → auditTrail'de `height.yencok` yok. `geometry.test.ts`: kare CCW ve CW → true; L-şekli `[[0,0],[20,0],[20,10],[10,10],[10,20],[0,20]]` → false; ara noktası doğrusal kare → true. `presets.test.ts`: 6 preset id/label birebir; `standard-4` isCompliant true; `eight-floor` side/rear `edgeSetbacksM` 5; `abandonment` netParcelAreaM2 850; `plan-note-20` `exemption30.cap` overrideApplied true ve cap = maxEmsal × 0.2; `attached` adjacent kenarlar 0; `corner` effectiveMaxFootprintM2 === buildableEnvelopeAreaM2.
- [ ] **Step 2:** `npm test` → yeni testler FAIL.
- [ ] **Step 3: Uygula.** `program.ts`: `plannedHeightM: z.number().positive().optional()`. `height.ts`: spec §1 (ruleId `height.yencok`, clause `PAİY Yençok (imar planı)`, unit `m`, eps `PAIY_DEFAULTS.comparisonEpsilon`). `evaluator.ts`: setbacks audit'inden hemen sonra height audit. Builders'ı taşı, `fixtures.ts` `export * from '../presets/builders'`. Preset değerleri `evaluator.scenarios.test.ts`'teki senaryolardan; her preset'te ≥2 bağımsız bölüm ve dolu %30 alanları olsun (standard-4 yine uygun kalmalı).
- [ ] **Step 4:** `npm run typecheck && npm test` → hepsi PASS (58 eski + yeni).

### Task 2: Arayüz altyapısı ve tsconfig ayrımı (haiku)

**Files:**
- Create: `tsconfig.core.json`, `tsconfig.app.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/index.css`, `src/ui/App.tsx` (geçici: başlık metni)
- Modify: `tsconfig.json`, `package.json`

**Interfaces:**
- Produces: `npm run dev|build|typecheck`; `src/index.css` içinde Tailwind 4 `@theme` token'ları: `--color-paper #FAFAFA`, `--color-ink #111111`, `--color-ink-2 #8A8A8A`, `--color-hair #D4D4D4`, `--color-pass #1B5E20`, `--color-warn #B26A00`, `--color-fail #C62828`, `--color-road #E8590C`, `--font-mono ui-monospace, "JetBrains Mono", "Cascadia Mono", Consolas, monospace`, `--font-sans ui-sans-serif, system-ui, "Segoe UI", sans-serif`, `--radius-*: 0`. `App` default export `src/ui/App.tsx`.

- [ ] **Step 1:** `npm install react react-dom lucide-react` ve `npm install -D vite @vitejs/plugin-react @types/react @types/react-dom tailwindcss @tailwindcss/vite`.
- [ ] **Step 2:** `tsconfig.json` = ortak compilerOptions tabanı (mevcut ayarlar, `include: []`). `tsconfig.core.json` extends, include `src/engine/**/*.ts`, `src/ingestion/**/*.ts`, lib `["ES2022"]`, types `["node"]`. `tsconfig.app.json` extends, include `src/**/*.ts`, `src/**/*.tsx`, `vite.config.ts`, `vitest.config.ts`, lib `["ES2022","DOM","DOM.Iterable"]`, `jsx: "react-jsx"`, types `["node"]`. Scriptler: `"dev": "vite"`, `"build": "vite build"`, `"typecheck": "tsc -p tsconfig.core.json && tsc -p tsconfig.app.json"`.
- [ ] **Step 3:** `vite.config.ts` (react() + tailwindcss()), `index.html` (`lang="tr"`, title `ArchRuler — PAİY Kontrol`, `<div id="root">`, `/src/main.tsx`), `src/main.tsx` (StrictMode + App + `./index.css`), `src/index.css` (`@import "tailwindcss";` + `@theme` + `body { background: var(--color-paper); color: var(--color-ink) }`).
- [ ] **Step 4:** `npm run typecheck && npm test && npm run build` → hepsi geçer. Ayrıca `src/engine/rules/round.ts` dosyasına geçici olarak `document.title;` yazınca `tsc -p tsconfig.core.json` hata vermeli — dene, hatayı gör, satırı geri sil.

### Task 3: TKGM içe aktarıcı (sonnet) — Task 1'den sonra

**Files:**
- Create: `src/ingestion/parcel-importer.ts`, `src/ingestion/__tests__/parcel-importer.test.ts`, `samples/ornek-tkgm.geojson`, `samples/ornek-tkgm.kml`

**Interfaces:**
- Consumes: `toLocalMetric`, `polygonArea`, `isConvexPolygon`, `ParcelSchema`, `Parcel` (engine index).
- Produces: `importParcelFile(fileName: string, text: string): ParcelImportResult`; `interface ParcelImportResult { parcel: Parcel; format: 'geojson' | 'kml'; areaSource: 'properties' | 'computed'; isConcave: boolean; warnings: string[] }`; `class ParcelImportError extends Error`.

- [ ] **Step 1: Failing testler** (spec §4 listesinin tamamı): FeatureCollection `{ilAd:"Ankara", ilceAd:"Çankaya", mahalleAd:"Kızılay", adaNo:"1234", parselNo:"5", alan:"1.234,56"}` → künye eşleşir, grossAreaM2 1234.56, areaSource 'properties', format 'geojson', `wgs84_lnglat`, kenar0 `front_road` diğerleri `side_neighbor`; Feature+MultiPolygon → ilk dış halka; özelliksiz ~20×30 m dörtgen → areaSource 'computed', `toBeCloseTo(600, -1)`; `"1.234"` ve hesaplanan ~1200 → 1234 + uyarı; KML ExtendedData + CDATA mahalle → künye + koordinatlar; L-parsel → isConcave true + konkav uyarısı; `crs: EPSG:5254` ve 6 haneli koordinatlar → `metric_xy`; poligonsuz → `ParcelImportError`; bozuk JSON → `ParcelImportError`; kapalı halka (son=ilk) → köşe sayısı 4.
- [ ] **Step 2:** `npm test -- parcel-importer` → FAIL.
- [ ] **Step 3:** Uygula (spec §4 + "Kurucu kararı" maddeleri birebir). KML metin tabanlı (regex), `DOMParser` yok. `samples/` dosyaları Ankara civarı ~20×30 m dörtgen, TKGM benzeri özelliklerle.
- [ ] **Step 4:** `npm run typecheck && npm test` → PASS; `samples/` dosyalarını bir test içinde `fs.readFileSync` ile içe aktarıp hatasız olduğunu doğrula.

### Task 4: Stüdyo durumu, üst bar, sol panel (sonnet) — Task 1, 2, 3'ten sonra

**Files:**
- Create: `src/ui/state/studio-reducer.ts`, `src/ui/state/evaluate-safely.ts`, `src/ui/components/NumberField.tsx`, `src/ui/components/Section.tsx`, `src/ui/layout/TopBar.tsx`, `src/ui/panels/InputPanel.tsx` (+ gerekiyorsa `src/ui/panels/input/*.tsx`), `src/ui/canvas/ParcelCanvas.tsx` (yer tutucu: "KANVAS"), `src/ui/panels/CompliancePanel.tsx` (yer tutucu), `src/ui/print/PrintReport.tsx` (yer tutucu)
- Modify: `src/ui/App.tsx`
- Test: `src/ui/__tests__/studio-reducer.test.ts`, `src/ui/__tests__/evaluate-safely.test.ts`

**Interfaces:**
- Produces:
  - `interface StudioState { parcel: ParcelInput; zoning: ZoningRulesInput; program: BuildingProgramInput; selectedEdge: number | null; presetId: string | null; importNotice: { kind: 'ok' | 'error'; text: string } | null; viewResetToken: number }`
  - `type StudioAction` = `{type:'loadPreset'; id: string}` | `{type:'setParcel'; patch: Partial<ParcelInput>}` | `{type:'setZoning'; patch: Partial<ZoningRulesInput>}` | `{type:'setOverride'; key: keyof RegulationOverrides; value: number | boolean | undefined}` | `{type:'setSpecifiedSetback'; key: 'front'|'side'|'rear'; value: number | null}` | `{type:'setProgram'; patch: Partial<BuildingProgramInput>}` | `{type:'setAreaGroup'; group: 'pool' | 'nonPool'; key: string; value: number}` | `{type:'addUnit'}` | `{type:'updateUnit'; index: number; patch: Partial<UnitProgramInput>}` | `{type:'removeUnit'; index: number}` | `{type:'setEdgeRole'; edgeIndex: number; role: EdgeRole}` | `{type:'setEdgeCustomSetback'; edgeIndex: number; value: number | undefined}` | `{type:'selectEdge'; edgeIndex: number | null}` | `{type:'importParcel'; result: ParcelImportResult}` | `{type:'setImportNotice'; notice: StudioState['importNotice']}`
  - `studioReducer(state: StudioState, action: StudioAction): StudioState` (saf, React import etmez); `initialStudioState(): StudioState` (`standard-4` preset).
  - `evaluateSafely(input: EvaluateInput): { report: ComplianceReport | null; error: string | null }` (ZodError → alan yolu + mesaj satırları; düz Error → mesajı; React import etmez). `App` son geçerli raporu `useRef` ile tutar; `stale = error !== null`.
  - Bileşen prop'ları (Task 5/6 bunları doldurur, imzalar sabit): `ParcelCanvas(props: { parcel: ParcelInput; report: ComplianceReport | null; selectedEdge: number | null; interactive: boolean; resetToken?: number; dispatch?: Dispatch<StudioAction> })`, `CompliancePanel(props: { report: ComplianceReport | null; error: string | null; stale: boolean })`, `PrintReport(props: { state: StudioState; report: ComplianceReport | null })`.

- [ ] **Step 1: Failing testler** — reducer: `loadPreset` presetId set eder; herhangi `set*` presetId'yi null yapar; `setEdgeRole` doğru kenarı değiştirir; `setEdgeCustomSetback(undefined)` alanı kaldırır; `importParcel` → parcel değişir, `abandonmentAreaM2` 0, zoning/program korunur, selectedEdge null, presetId null, viewResetToken artar, importNotice uyarıları içerir; `removeUnit` ile tüm birimler silinip `evaluateSafely` rapor üretir (emsal toplamı 0). evaluateSafely: kaks `NaN` → report null, error dolu; terk ≥ tapu → error içinde "net" geçen Türkçe mesaj; geçerli preset → report dolu, error null.
- [ ] **Step 2:** `npm test -- src/ui` → FAIL.
- [ ] **Step 3:** Reducer + evaluateSafely'yi uygula.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** UI: `App` = `h-screen` grid (üst bar + 3 sütun: sol ≈340px, orta esnek, sağ ≈380px; `print:hidden` ekran düzeni, `PrintReport` `hidden print:block`). TopBar ve InputPanel spec §7'ye birebir (senaryo dropdown "— Özel —" seçeneğiyle; gizli file input + pencere sürükle-bırak katmanı "DOSYAYI BIRAKIN"; `importParcelFile` hatası → `importNotice` error; yazdır `window.print()` etiketi `Ön Kontrol Föyü Yazdır (A4)`; Plan Notu override satırlarında `PAIY_DEFAULTS`'tan farklıysa `OVERRIDE` etiketi + varsayılana dön; NET PARSEL anlık). `NumberField`: boş metin → `undefined`/`null` (prop ile seçilir), mono, sağa hizalı, birim soneki. Görsel dil Global Constraints'e uygun.
- [ ] **Step 6:** `npm run typecheck && npm test && npm run build` → PASS.

### Task 5: SVG parsel/çekme kanvası (sonnet) — Task 4'ten sonra, Task 6 ile paralel

**Files:**
- Create: `src/ui/canvas/canvas-geometry.ts`, `src/ui/canvas/EdgeToolbar.tsx`, `src/ui/canvas/ScaleBar.tsx`, `src/ui/canvas/NorthArrow.tsx`
- Modify: `src/ui/canvas/ParcelCanvas.tsx` (yalnızca bu ve yukarıdakiler)
- Test: `src/ui/__tests__/canvas-geometry.test.ts`

**Interfaces:**
- Consumes: Task 4 `ParcelCanvas` prop imzası, `StudioAction` (`setEdgeRole`, `setEdgeCustomSetback`, `selectEdge`), engine `toLocalMetric`, `isConvexPolygon`, `ParcelSchema`.
- Produces (saf, React'siz): `toScreen(points: readonly Point[], bbox: BBox): Point[]` (X = x − minX, Y = maxY − y); `computeBBox(points: readonly Point[]): BBox`; `fitViewBox(bbox: BBox, padRatio: number): { x: number; y: number; w: number; h: number }`; `niceScaleLength(visibleWidthM: number): number` (≈%20'ye en yakın 1/2/5×10ⁿ); `edgeLabels(screenPoly: readonly Point[], ccwInLocal: boolean): { edgeIndex: number; mid: Point; angleDeg: number; lengthM: number; outward: Point }[]` (angleDeg okunur yönde, −90..90).

- [ ] **Step 1: Failing testler** — `niceScaleLength(100)` → 20, `(37)` → 5 ya da 10 (≈7.4'e en yakın: 5), `(4)` → 1; `fitViewBox` pad 0.18 ile 20×30 bbox → w = 20×1.36 vb.; `toScreen` y'yi ters çevirir; 12 köşeli düzensiz parselde `edgeLabels` 12 kayıt, tüm açılar −90..90, `outward` parsel dışını gösterir (orta nokta + outward parsel poligonunun dışında); dikdörtgende kenar uzunlukları doğru.
- [ ] **Step 2:** `npm test -- canvas-geometry` → FAIL. **Step 3:** uygula. **Step 4:** PASS.
- [ ] **Step 5:** `ParcelCanvas`'ı spec §8'e birebir uygula: `preserveAspectRatio="xMidYMid meet"`, viewBox bbox + 0.18 pay; zarf `<pattern>` 45° tarama; rol stilleri (ön yol kalın siyah + dış tarafta turuncu şerit, bitişik kesikli kalın, diğer ince); etiket `12.40 m` / `Ç 5.00 m` + rol kısaltması `ÖN|YAN|ARKA|BİT`, font boyutu bbox köşegeni × ~0.022; görünmez geniş tıklama çizgisi, hover/seçim vurgusu; `EdgeToolbar` kanvas üst ortasında (rol butonları, özel çekme NumberField, "Varsayılan", kapat, Esc); zarf alanı 0 → kırmızı çerçeveli `YAPILAŞMA ZARFI OLUŞMADI`; konkav parselde alt ortada amber not; ScaleBar alt sol, NorthArrow üst sağ; `+`/`−`/`Sıfırla` alt sağ + tekerlek zoom + boş alanda sürükle-kaydır; `resetToken` değişince zoom sıfırlanır; `interactive={false}` → araç çubuğu/zoom/hover yok. Parsel parse edilemiyorsa kanvas son çizimi değil "PARSEL GEOMETRİSİ GEÇERSİZ" yazar.
- [ ] **Step 6:** `npm run typecheck && npm test && npm run build` → PASS.

### Task 6: Sağ panel ve A4 föy (sonnet) — Task 4'ten sonra, Task 5 ile paralel

**Files:**
- Create: `src/ui/panels/compliance/StatusStamp.tsx`, `src/ui/panels/compliance/MetricBar.tsx`, `src/ui/panels/compliance/AuditTrail.tsx`, `src/ui/panels/compliance/format.ts`
- Modify: `src/ui/panels/CompliancePanel.tsx`, `src/ui/print/PrintReport.tsx`, `src/index.css` (yalnızca `@media print` / `@page` bloğu)
- Test: `src/ui/__tests__/compliance-format.test.ts`

**Interfaces:**
- Consumes: Task 4 prop imzaları; `ParcelCanvas` (statik mod, `interactive={false}`) — Task 5 bitmeden yer tutucu render eder, sorun değil.
- Produces (saf): `shortClause(clause: string): string` (`"PAİY Md. 23"` → `"PAİY m.23"`, `"PAİY Md. 5/8"` → `"PAİY m.5/8"`, diğerleri aynen); `footprintLimiter(report: ComplianceReport): 'TAKS SINIRI' | 'ÇEKME ZARFI'` (`maxTaksAreaM2 !== null && maxTaksAreaM2 <= buildableEnvelopeAreaM2` → TAKS); `fmtM2(n: number): string` (`"1.234,56 m²"` tr-TR, 2 ondalık); `fmtM(n: number): string` (`"5,00 m"`); `statusLabel(s): 'PASS' | 'WARN' | 'FAIL'`.

- [ ] **Step 1: Failing testler** — yukarıdaki beş fonksiyon için birebir örnekler; `footprintLimiter` köşe preset'inde `'ÇEKME ZARFI'`, standart preset'te `'TAKS SINIRI'`.
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS.
- [ ] **Step 5:** `CompliancePanel` spec §9'a birebir (damga `MEVZUATA UYGUN`/`AYKIRILIK TESPİT EDİLDİ` + fail/warn sayıları; üç MetricBar: Taban Alanı + limiter etiketi, Ana Emsal + kalan m² (negatif kırmızı), %30 Havuz kullanılan (`poolTotalM2`)/tavan + taşan kırmızı; AuditTrail motor sırasıyla, filtre `Tümü / Aykırılık-Uyarı`; `error` varsa kırmızı hairline kutuda satır satır, rapor `stale` iken opacity 0.45). `PrintReport` spec §10'a birebir; `@page { size: A4; margin: 12mm }`, tablo `thead` tekrar, `tr { break-inside: avoid }`, alt not metni birebir: "Ofis içi ön kontrol çıktısıdır; resmî imar durumu ve ruhsat incelemesi yerine geçmez."
- [ ] **Step 6:** `npm run typecheck && npm test && npm run build` → PASS.

### Task 7: Uçtan uca doğrulama (orkestratör + haiku)

- [ ] **Step 1:** `npm run typecheck`, `npm test`, `npm run build` → hepsi PASS; test sayısı ≥ 58 + yeni.
- [ ] **Step 2:** `.claude/launch.json` (`npm run dev`, port 5173) ile dev sunucusu; dahili tarayıcıda: 6 preset sırayla; kenar tıkla → rol `Bitişik Duvar` → zarf değişir; özel çekme 8 → zarf daralır; KAKS alanını boşalt → hata kutusu; `samples/ornek-tkgm.geojson` ve `.kml` yükle; dar parsel → `YAPILAŞMA ZARFI OLUŞMADI`; print media emülasyonu ile föy; konsolda hata yok; ekran görüntüleriyle görsel dil kontrolü (gradyan/gölge/yuvarlak köşe yok).
- [ ] **Step 3:** Bulunan sorunlar ilgili görevin ajanına düzeltme planı olarak gider (en fazla 3 tur).

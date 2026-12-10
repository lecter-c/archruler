# ArchRuler — Proje Kuralları

ArchRuler, Türkiye Planlı Alanlar İmar Yönetmeliği'ne (PAİY) göre deterministik mimari uygunluk hesabı yapan motordur. Motor `src/engine/` altındadır.

## Komutlar
- `npm test` — Vitest testlerini çalıştırır.
- `npm run typecheck` — TypeScript tip kontrolü (strict).

## Motor kuralları (`src/engine/`)
1. **Saflık:** `src/engine/` altındaki hiçbir dosya React, DOM, `fetch` veya harici API import edemez. Tüm fonksiyonlar saf (pure) ve deterministiktir; aynı girdi her zaman aynı çıktıyı verir. Rastgelelik, saat/tarih, global durum yok.
2. **Sabitler:** Tüm mevzuat sabitleri (0.30, 0.15, 5.0, 3.0, 0.50 vb.) fonksiyon içine hardcode edilemez; mutlaka `zoning.overrides` veya `src/engine/rules/paiy-defaults.ts` üzerinden okunur.
3. **Hassasiyet:** Ara hesaplarda tam floating-point hassasiyeti korunur; yalnızca rapor çıktılarında 2 ondalık basamağa (`round2`) yuvarlanır.
4. **Denetim izi:** Her kural fonksiyonu hem hesap sonucunu hem de okunabilir `AuditStep` kaydını (madde no, formül, sonuç, override bilgisi) döndürür.
5. **Doğrulama:** Tüm dış girdiler Zod şemalarıyla (`src/engine/schemas/`) çalışma zamanında `.parse()` edilir.
6. **TDD:** Yeni mevzuat kuralı veya değişiklik eklenirken önce `src/engine/__tests__/` altında Vitest testi yazılır, sonra kod.
7. **Bağımlılık:** Native (`node-gyp`) paket kullanılmaz; geometri saf TypeScript ile yazılır.
